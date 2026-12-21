import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import type { DataSource, EntityManager } from "typeorm";
import { UserEntity } from "./entities";
import type { RegistrationMailer } from "./mail";

export class RegistrationError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function createRegistration(
  db: DataSource,
  secret: string,
  mailer?: RegistrationMailer,
  now = () => new Date(),
) {
  type Purpose = "registration" | "reset";
  type Input = { email: string; password: string; verificationCode: string };
  // 表名只能来自这两个常量，不接受客户端传入的 SQL 标识符。
  const tableFor = (purpose: Purpose) =>
    purpose === "reset" ? "password_reset_codes" : "registration_codes";
  const digest = (purpose: Purpose, email: string, nonce: string, code: string) =>
    createHmac("sha256", secret)
      .update(JSON.stringify([purpose, email, nonce, code]))
      .digest("hex");

  async function issue(email: string, purpose: Purpose) {
    const table = tableFor(purpose);
    if (!mailer)
      throw new RegistrationError(503, "邮件服务尚未配置，请联系站点管理员");
    const at = now();
    const nonce = randomUUID();
    // 一条 SQL 原子预留发送名额：同邮箱并发请求也不能绕过冷却和小时上限。
    await db.query(`DELETE FROM ${table} WHERE sent_at < $1`, [
      new Date(at.getTime() - 24 * 60 * 60 * 1000),
    ]);
    const rows = await db.query(
      `INSERT INTO ${table}(email, nonce, sent_at, window_at)
       VALUES ($1, $2, $3, $3)
       ON CONFLICT(email) DO UPDATE SET
         nonce = $2, digest = NULL, expires_at = NULL, attempts = 0, sent_at = $3,
         window_at = CASE WHEN ${table}.window_at <= $3::timestamptz - interval '1 hour'
           THEN $3 ELSE ${table}.window_at END,
         sends = CASE WHEN ${table}.window_at <= $3::timestamptz - interval '1 hour'
           THEN 1 ELSE ${table}.sends + 1 END
       WHERE ${table}.sent_at <= $3::timestamptz - interval '60 seconds'
         AND (${table}.sends < 5 OR ${table}.window_at <= $3::timestamptz - interval '1 hour')
       RETURNING email`,
      [email, nonce, at],
    );
    if (!rows.length)
      throw new RegistrationError(429, "请勿频繁发送：间隔至少 60 秒，每个邮箱每小时最多 5 次");

    async function deliver() {
      const exists = await db.getRepository(UserEntity).existsBy({ email });
      if (exists !== (purpose === "reset")) return;
      const code = randomInt(0, 1000000).toString().padStart(6, "0");
      try {
        await mailer!(email, code, purpose);
      } catch {
        // 保留发送配额，失败时无有效验证码。不要把 SMTP 异常（可能含凭据）返回前端。
        throw new RegistrationError(503, "邮件发送失败，请稍后重试或联系站点管理员");
      }
      await db.query(
        `UPDATE ${table} SET digest = $3, expires_at = $4
         WHERE email = $1 AND nonce = $2`,
        [email, nonce, digest(purpose, email, nonce, code), new Date(now().getTime() + 5 * 60 * 1000)],
      );
    }
    // 重置请求不等待 SMTP，避免根据响应耗时或投递错误判断邮箱是否注册。
    if (purpose === "reset") {
      void deliver().catch(() => console.error("Password reset delivery failed"));
      return;
    }
    await deliver();
  }

  async function consume<T>(
    purpose: Purpose, input: Input, apply: (manager: EntityManager) => Promise<T>,
  ) {
    const table = tableFor(purpose);
    // 同一验证码串行处理。错误次数也要提交，所以在事务外抛出校验错误。
    const result = await db.transaction(async (manager) => {
      const [record] = await manager.query(
        `SELECT * FROM ${table} WHERE email = $1 FOR UPDATE`,
        [input.email],
      );
      if (!record?.digest || record.attempts >= 5 || !record.expires_at ||
        new Date(record.expires_at).getTime() <= now().getTime()) return null;
      const expected = Buffer.from(record.digest, "hex");
      const actual = Buffer.from(digest(purpose, input.email, record.nonce, input.verificationCode), "hex");
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        await manager.query(`UPDATE ${table} SET attempts = attempts + 1 WHERE email = $1`, [input.email]);
        return null;
      }
      const value = await apply(manager);
      await manager.query(`UPDATE ${table} SET digest = NULL, expires_at = NULL WHERE email = $1`, [input.email]);
      return value;
    });
    if (!result) throw new RegistrationError(400, "验证码错误、已过期或已失效，请检查邮箱或重新获取");
    return result;
  }

  return {
    sendCode: (email: string) => issue(email, "registration"),
    sendResetCode: (email: string) => issue(email, "reset"),

    register(input: Input & { username: string }) {
      return consume("registration", input, async (manager) => {
        const repo = manager.getRepository(UserEntity);
        return repo.save(repo.create({
          email: input.email, username: input.username,
          passwordHash: await bcrypt.hash(input.password, 12), role: "user",
        }));
      });
    },

    resetPassword(input: Input) {
      return consume("reset", input, async (manager) => {
        const repo = manager.getRepository(UserEntity);
        const user = await repo.findOneBy({ email: input.email });
        if (!user) return false;
        // 与消费验证码一起提交。版本号也能拦住刚好在重置时写回的旧会话。
        await repo.update(user.id, {
          passwordHash: await bcrypt.hash(input.password, 12),
          sessionVersion: () => '"sessionVersion" + 1',
        });
        await manager.query("DELETE FROM sessions WHERE sess->>'userId' = $1", [user.id]);
        return true;
      });
    },
  };
}
