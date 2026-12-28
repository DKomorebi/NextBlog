import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { Pool } from "pg";
import { randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { DataSource } from "typeorm";
import { appOrigins } from "./origins";
import { createRegistration, RegistrationError } from "./registration";
import type { RegistrationMailer } from "./mail";
import {
  createWeatherService,
  WeatherError,
  type WeatherService,
} from "./weather";
import {
  UserEntity,
  ArticleEntity,
  CommentEntity,
  type User,
} from "./entities";
declare module "express-session" {
  interface SessionData {
    userId?: string;
    sessionVersion?: number;
    csrf?: string;
  }
}
declare global {
  namespace Express {
    interface Request {
      account?: User;
    }
  }
}
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z
    .string()
    .min(10)
    .max(72)
    .refine((s) => Buffer.byteLength(s, "utf8") <= 72, "密码不能超过 72 字节"),
});
const articleInput = z
  .object({
    title: z.string().trim().min(1).max(160),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(120),
    excerpt: z.string().trim().max(500),
    category: z.string().trim().min(1).max(40),
    content: z.string().trim().min(1).max(200000),
  })
  .strict();
const uuid = z.string().uuid();
const publicUser = (u: User) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  role: u.role,
});
export function createApp(
  db: DataSource,
  options: {
    secret: string;
    origin: string;
    production?: boolean;
    pool?: Pool;
    mailer?: RegistrationMailer;
    weather?: WeatherService;
    now?: () => Date;
  },
) {
  if (options.secret.length < 32)
    throw new Error("SESSION_SECRET 至少需要 32 个字符");
  const allowedOrigins = new Set(appOrigins(options.origin));
  const app = express();
  const registration = createRegistration(db, options.secret, options.mailer, options.now);
  const weather = options.weather ?? createWeatherService({ now: options.now });
  const pool =
    options.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });
  const Store = connectPgSimple(session);
  const store = new Store({
    pool,
    tableName: "sessions",
    createTableIfMissing: false,
  });
  app.disable("x-powered-by");
  // 生产入口应仅允许受控的同源代理访问，并由它重写转发头。
  if (options.production) app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json({ limit: "256kb" }));
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(
    session({
      name: "dimo.sid",
      secret: options.secret,
      store,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: !!options.production,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: "/",
      },
    }),
  );
  app.use("/api", async (req, res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (!allowedOrigins.has(req.get("origin") ?? "")) {
        res.status(403).json({ message: "请求来源不被允许" });
        return;
      }
      const token = req.get("x-csrf-token") ?? "",
        expected = req.session.csrf ?? "";
      if (
        !expected ||
        Buffer.byteLength(token) !== Buffer.byteLength(expected) ||
        !timingSafeEqual(Buffer.from(token), Buffer.from(expected))
      ) {
        res.status(403).json({ message: "页面验证已过期，请刷新后重试" });
        return;
      }
    }
    if (req.session.userId) {
      const account = await db.getRepository(UserEntity).findOneBy({ id: req.session.userId });
      // 升级前的会话视作版本 0，第一次重置密码后即失效。
      if (account && account.sessionVersion === (req.session.sessionVersion ?? 0))
        req.account = account;
    }
    next();
  });
  const requireUser = (req: Request, res: Response, next: NextFunction) => {
    if (!req.account) {
      res.status(401).json({ message: "请先登录" });
      return;
    }
    next();
  };
  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!req.account) {
      res.status(401).json({ message: "请先登录" });
      return;
    }
    if (req.account.role !== "admin") {
      res.status(403).json({ message: "仅管理员可管理文章" });
      return;
    }
    next();
  };
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "尝试过于频繁，请稍后重试" },
  });
  app.get("/api/health", async (_req, res) => {
    await db.query("SELECT 1");
    res.json({ ok: true });
  });
  const weatherLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "天气查询过于频繁，请稍后重试" },
  });
  app.get("/api/weather/status", (_req, res) => {
    res.json(weather.getStatus());
  });
  app.get("/api/weather/cities", weatherLimit, async (req, res) => {
    const { q } = z
      .object({
        q: z.string().trim().min(1, "请输入城市关键词").max(60),
      })
      .parse(req.query);
    res.json(await weather.searchCities(q));
  });
  app.get("/api/weather", weatherLimit, async (req, res) => {
    const query = z
      .object({
        city: z.string().trim().max(60).optional(),
        locationId: z
          .string()
          .trim()
          .regex(
            /^(?:\d{6,12}|-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)$/,
            "locationId 需为和风城市 ID 或 经度,纬度 坐标",
          )
          .optional(),
        refresh: z.enum(["0", "1"]).optional(),
      })
      .parse(req.query);
    res.json(
      await weather.getWeather({
        city: query.city,
        locationId: query.locationId,
        refresh: query.refresh === "1",
      }),
    );
  });
  app.get("/api/auth/session", (req, res) => {
    // 必须在生成令牌之前判断是否恢复了旧会话。只返回状态，不暴露会话 ID。
    const receivedCookie = req.headers.cookie?.split(";").some(
      (part) => part.trimStart().startsWith("dimo.sid="),
    );
    const sessionState = options.production && !req.secure ? "https-required"
      : req.session.csrf ? "resumed"
      : receivedCookie ? "unrecognized" : "new";
    req.session.csrf ??= randomBytes(32).toString("hex");
    res.json({
      sessionState,
      user: req.account ? publicUser(req.account) : null,
      csrf: req.session.csrf,
    });
  });
  async function loginSession(req: Request, user: User) {
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((e) => (e ? reject(e) : resolve())),
    );
    req.session.userId = user.id;
    req.session.sessionVersion = user.sessionVersion;
    req.session.csrf = randomBytes(32).toString("hex");
    await new Promise<void>((resolve, reject) =>
      req.session.save((e) => (e ? reject(e) : resolve())),
    );
  }
  const mailLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "验证码发送过于频繁，请稍后重试" },
  });
  app.post("/api/auth/register/code", mailLimit, async (req, res) => {
    const { email } = credentials.pick({ email: true }).strict().parse(req.body);
    await registration.sendCode(email);
    res.json({ message: "若邮箱尚未注册，验证码将发送到该邮箱，5 分钟内有效；已有账号请直接登录。", retryAfter: 60 });
  });
  app.post("/api/auth/reset-password/code", mailLimit, async (req, res) => {
    const { email } = credentials.pick({ email: true }).strict().parse(req.body);
    await registration.sendResetCode(email);
    res.json({ message: "若邮箱已注册，重置验证码将发送至该邮箱，5 分钟内有效。", retryAfter: 60 });
  });

  const verifiedCredentials = credentials.extend({
    confirmPassword: z.string().min(10).max(72),
    verificationCode: z.string().regex(/^\d{6}$/, "请输入 6 位邮箱验证码"),
  }).strict();
  const matchPasswords = (v: {password: string; confirmPassword: string}) => v.password === v.confirmPassword;
  const mismatch = { message: "两次输入的密码不一致", path: ["confirmPassword"] };
  app.post("/api/auth/reset-password", authLimit, async (req, res) => {
    const input = verifiedCredentials.refine(matchPasswords, mismatch).parse(req.body);
    await registration.resetPassword(input);
    res.status(204).end();
  });
  app.post("/api/auth/register", authLimit, async (req, res) => {
    const input = verifiedCredentials.extend({ username: z.string().trim().min(2).max(40) })
      .refine(matchPasswords, mismatch).parse(req.body);
    const user = await registration.register(input);
    await loginSession(req, user);
    res.status(201).json({ user: publicUser(user), csrf: req.session.csrf });
  });
  app.post("/api/auth/login", authLimit, async (req, res) => {
    const input = credentials.strict().parse(req.body);
    const user = await db
      .getRepository(UserEntity)
      .findOneBy({ email: input.email });
    const valid = await bcrypt.compare(
      input.password,
      user?.passwordHash ??
        "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxlS2MWV.y1WHJt9HmPj7G3ON1e",
    );
    if (!user || !valid) {
      res.status(401).json({ message: "邮箱或密码错误" });
      return;
    }
    await loginSession(req, user);
    res.json({ user: publicUser(user), csrf: req.session.csrf });
  });
  app.post("/api/auth/logout", (req, res, next) => {
    req.session.destroy((e) => {
      if (e) return next(e);
      res.clearCookie("dimo.sid", {
        httpOnly: true,
        sameSite: "lax",
        secure: !!options.production,
        path: "/",
      });
      res.status(204).end();
    });
  });
  // 公开请求照旧放行。只有请求个人范围时才需要管理员身份。
  function checkMine(req: Request, res: Response, next: NextFunction) {
    if (req.query.mine === undefined) return next();
    if (req.query.mine !== "1") {
      res.status(400).json({ message: "mine 只能传 1 或省略" });
      return;
    }
    // 复用已有的 401、403 判断。通过后 req.account 一定存在。
    return requireAdmin(req, res, next);
  }

  // 列表和分类共用同一条作者限制，避免两个地方漏改一个。
  function articleQuery(req: Request) {
    const qb = db.getRepository(ArticleEntity).createQueryBuilder("a");
    if (req.query.mine === "1") {
      qb.andWhere("a.authorId = :authorId", { authorId: req.account!.id });
    }
    return qb;
  }

  app.get("/api/articles", checkMine, async (req, res) => {
    const input = z
      .object({
        q: z.string().max(100).default(""),
        category: z.string().max(40).default(""),
        page: z.coerce.number().int().min(1).default(1),
      })
      .parse(req.query);
    // 先限定作者，再沿用下面的关键词、分类和分页。
    const qb = articleQuery(req);
    if (input.q)
      qb.andWhere(
        "(a.title ILIKE :q OR a.excerpt ILIKE :q OR a.content ILIKE :q)",
        { q: `%${input.q.replace(/[\\%_]/g, "\\$&")}%` },
      );
    if (input.category)
      qb.andWhere("a.category = :category", { category: input.category });
    qb.select([
      "a.id",
      "a.slug",
      "a.title",
      "a.excerpt",
      "a.category",
      "a.createdAt",
      "a.updatedAt",
      "a.version",
    ]);
    const [items, total] = await qb
      .orderBy("a.createdAt", "DESC")
      .addOrderBy("a.id", "ASC")
      .skip((input.page - 1) * 10)
      .take(10)
      .getManyAndCount();
    res.json({ items, total, page: input.page, pageSize: 10 });
  });
  app.get("/api/categories", checkMine, async (req, res) => {
    // 先限定范围再分组，管理页才不会显示别人的分类和篇数。
    res.json(
      await articleQuery(req)
        .select("a.category", "name")
        .addSelect("COUNT(*)::int", "count")
        .groupBy("a.category")
        .orderBy("a.category")
        .getRawMany(),
    );
  });
  app.get("/api/articles/:slug", checkMine, async (req, res) => {
    // 公开阅读只匹配 slug。编辑时还要求文章属于当前账号。
    const article = await articleQuery(req)
      .andWhere("a.slug = :slug", { slug: String(req.params.slug) })
      .getOne();
    if (!article) {
      res.status(404).json({ message: "文章不存在" });
      return;
    }
    res.json(article);
  });
  app.post("/api/articles", requireAdmin, async (req, res) => {
    const input = articleInput.parse(req.body);
    // 表单只提供内容，作者只能从服务端会话取得。
    const saved = await db.getRepository(ArticleEntity).save({
      ...input,
      authorId: req.account!.id,
    });
    // save 返回的对象仍可能带有写入的字段，主动移除。
    const { authorId: _authorId, ...article } = saved;
    res.status(201).json(article);
  });
  app.put("/api/articles/:id", requireAdmin, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { version, ...input } = articleInput
      .extend({ version: z.number().int().positive() })
      .parse(req.body);
    const result = await db
      .getRepository(ArticleEntity)
      .createQueryBuilder()
      .update()
      .set({ ...input, version: () => "version + 1" })
      .where("id = :id AND version = :version", { id, version })
      // 追加条件，保留前一行的文章 ID 和版本判断。
      .andWhere('"authorId" = :authorId', { authorId: req.account!.id })
      .returning("*")
      .execute();
    if (!result.affected) {
      // 只在更新失败时多查一次，用于区分无权编辑和版本过期。
      const mine = await db.getRepository(ArticleEntity)
        .existsBy({ id, authorId: req.account!.id });
      if (!mine) {
        res.status(404).json({ message: "文章不存在或无权编辑" });
        return;
      }
      res.status(409).json({ message: "版本已过期，请保留草稿并重新加载" });
      return;
    }
    // RETURNING * 是原始数据库结果，不受 select: false 限制。
    const { authorId: _authorId, ...article } = result.raw[0];
    res.json(article);
  });
  app.delete("/api/articles/:id", requireAdmin, async (req, res) => {
    const result = await db
      .getRepository(ArticleEntity)
      .delete({
        id: uuid.parse(req.params.id),
        authorId: req.account!.id, // 两项同时匹配才删除
      });
    if (!result.affected) {
      res.status(404).json({ message: "文章不存在" });
      return;
    }
    res.status(204).end();
  });
  app.get("/api/articles/:id/comments", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .default(1)
      .parse(req.query.page);
    const [items, total] = await db
      .getRepository(CommentEntity)
      .createQueryBuilder("c")
      .where("c.articleId = :id", { id })
      .orderBy("c.createdAt", "DESC")
      .skip((page - 1) * 30)
      .take(30)
      .getManyAndCount();
    const comments = await Promise.all(
      items.map(async (c) => ({
        ...c,
        username:
          (await db.getRepository(UserEntity).findOneBy({ id: c.userId }))
            ?.username ?? "已注销用户",
      })),
    );
    res.json({ items: comments, total, page, pageSize: 30 });
  });
  app.post(
    "/api/articles/:id/comments",
    requireUser,
    rateLimit({
      windowMs: 60000,
      limit: 10,
      message: { message: "评论过于频繁，请稍后重试" },
    }),
    async (req, res) => {
      const articleId = uuid.parse(req.params.id);
      const { content } = z
        .object({ content: z.string().trim().min(1).max(2000) })
        .strict()
        .parse(req.body);
      if (
        !(await db.getRepository(ArticleEntity).existsBy({ id: articleId }))
      ) {
        res.status(404).json({ message: "文章不存在" });
        return;
      }
      res
        .status(201)
        .json(
          await db
            .getRepository(CommentEntity)
            .save({ articleId, userId: req.account!.id, content }),
        );
    },
  );
  app.delete("/api/comments/:id", requireUser, async (req, res) => {
    const repo = db.getRepository(CommentEntity);
    const comment = await repo.findOneBy({ id: uuid.parse(req.params.id) });
    if (!comment) {
      res.status(404).json({ message: "评论不存在" });
      return;
    }
    if (req.account!.role !== "admin" && comment.userId !== req.account!.id) {
      res.status(403).json({ message: "只能删除自己的评论" });
      return;
    }
    await repo.delete(comment.id);
    res.status(204).end();
  });
  app.use((_req, res) => res.status(404).json({ message: "接口不存在" }));
  app.use(
    (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      if (error instanceof RegistrationError) {
        res.status(error.status).json({ message: error.message });
        return;
      }
      if (error instanceof WeatherError) {
        res.status(error.status).json({ message: error.message });
        return;
      }
      if (error instanceof z.ZodError) {
        res
          .status(400)
          .json({
            message: "输入不符合要求",
            details: error.issues.map(
              (i) => `${i.path.join(".")}: ${i.message}`,
            ),
          });
        return;
      }
      const e = error as { code?: string; status?: number };
      if (e.code === "23505") {
        res.status(409).json({ message: "邮箱或文章标识已存在" });
        return;
      }
      if (e.status === 400 || e.status === 413) {
        res.status(e.status).json({ message: "请求格式错误或内容过大" });
        return;
      }
      console.error("API request failed", e.code ?? "internal");
      res.status(500).json({ message: "服务暂时不可用，请稍后重试" });
    },
  );
  return {
    app,
    close: async () => {
      store.close();
      await pool.end();
    },
  };
}
