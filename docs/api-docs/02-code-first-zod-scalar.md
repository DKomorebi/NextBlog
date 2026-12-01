# 方法二（代码即文档）：Express + Zod 自动生成 OpenAPI 与 Scalar 现代文档页

用过方法一的同学往往很快会遇到一个现实问题：**需求每周都在变，每次在 `server/app.ts` 里给注册表单加一个字段或调整长度限制，都要再打开 `openapi.yaml` 同步改一遍**，一旦忙起来忘记改，文档就变成误导同事的“过时说明书”。

**代码即文档（Code-First）** 的核心思想就是消灭这种重复劳动：**让后端代码（特别是运行时校验 Schema）成为唯一的事实来源，OpenAPI 规范由代码自动生成。**

- 本篇在线演示页：[打开 Scalar 现代三栏文档页](../../public/api-docs/way2-code-first-scalar.html)
- 上一篇回顾：[方法一（契约优先）：手写 OpenAPI YAML 与双视图页面](./01-design-first-openapi.md)

## 1. Code-First 的两条路线：JSDoc 注释 vs Schema 驱动

在 Node.js / Express 生态里，代码生成接口文档主要有两种实现方式：

### 路线 A：在路由上方写 `@openapi` 注释（`swagger-jsdoc`）

做法是把 YAML 片段放进 Express 路由上方的块注释里，运行工具扫描 `.ts/.js` 文件拼出完整规范：

```ts
/**
 * @openapi
 * /articles:
 *   get:
 *     summary: 分页查询文章摘要列表
 *     tags: [文章]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *     responses:
 *       200:
 *         description: 返回分页摘要
 */
app.get("/api/articles", async (req, res) => {
  // 真实 Zod 校验仍然写在函数内部
});
```

**优点**：接入几乎零侵入，老项目随时能加。
**致命短板**：注释本质上还是“贴在代码旁边的手写 YAML”。如果你把函数里的 `z.string().max(100)` 改成 `max(200)` 却没改注释，TypeScript 编译器**不会报错**，文档照样会漂移。

### 路线 B：Zod Schema 驱动（`@asteasolutions/zod-to-openapi`，强烈推荐）

回头看 NextBlog 的真实后端代码 `server/app.ts`，你会发现我们早就用 **Zod** 写好了全部运行时校验规则（如 `credentials`、`articleInput`、`uuid`）。

用 Schema 驱动之后，**同一份 Zod 对象同时承担三份职责**：

1. **运行时校验**：Express 路由中调用 `.parse(req.body)` 拦截非法输入；
2. **编译期类型**：通过 `z.infer<typeof ArticleInputSchema>` 自动推导 TypeScript 类型；
3. **接口文档源**：自动转换为标准 OpenAPI 3.0.3 JSON！改一次字段校验，类型检查和文档立刻同步更新。

## 2. 实战：基于 NextBlog 真实 Zod 规则生成 OpenAPI

先在开发依赖中安装注册器包（不影响生产业务代码结构）：

```powershell
pnpm add -D @asteasolutions/zod-to-openapi
```

新建 `server/openapi-registry.ts`，把 `server/app.ts` 中已有的 Zod 校验规则注册为 OpenAPI Schema 与 Path：

```ts
import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

// 为 Zod 实例注入 .openapi() 元数据方法
extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

// 1. 定义安全方案（与 Express Session + CSRF 中间件保持一致）
const sessionCookieAuth = registry.registerComponent("securitySchemes", "sessionCookie", {
  type: "apiKey",
  in: "cookie",
  name: "fieldnotes.sid",
});
const csrfHeaderAuth = registry.registerComponent("securitySchemes", "csrf", {
  type: "apiKey",
  in: "header",
  name: "X-CSRF-Token",
});

// 2. 复用业务校验 Schema（既是运行时校验器，也是文档模型）
export const ArticleInputSchema = z
  .object({
    title: z.string().trim().min(1).max(160).openapi({ example: "TypeORM 事务实战" }),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(120)
      .openapi({ example: "typeorm-transaction" }),
    excerpt: z.string().trim().max(500).openapi({ example: "拆解注册发码与乐观锁更新" }),
    category: z.string().trim().min(1).max(40).openapi({ example: "后端工程" }),
    content: z.string().trim().min(1).max(200000).openapi({ example: "# 正文内容" }),
  })
  .strict()
  .openapi("ArticleInput");

export const ArticleUpdateInputSchema = ArticleInputSchema.extend({
  version: z.number().int().positive().openapi({
    description: "进入编辑页时读到的文章版本号，用于乐观锁防覆盖",
    example: 1,
  }),
}).openapi("ArticleUpdateInput");

export const ErrorSchema = z
  .object({
    message: z.string().openapi({ example: "输入不符合要求" }),
    details: z.array(z.string()).optional(),
  })
  .openapi("ErrorResponse");

// 3. 注册路由契约
registry.registerPath({
  method: "put",
  path: "/articles/{id}",
  tags: ["文章"],
  summary: "管理员更新文章（乐观锁版本控制）",
  security: [{ [sessionCookieAuth.name]: [], [csrfHeaderAuth.name]: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "文章 UUID" }),
    }),
    body: {
      required: true,
      content: {
        "application/json": { schema: ArticleUpdateInputSchema },
      },
    },
  },
  responses: {
    200: {
      description: "更新成功，返回递增版本号后的文章实体",
    },
    401: {
      description: "未登录",
      content: { "application/json": { schema: ErrorSchema } },
    },
    403: {
      description: "非管理员或 CSRF 校验失败",
      content: { "application/json": { schema: ErrorSchema } },
    },
    409: {
      description: "文章版本已过期或文章已被删除",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

// 4. 导出生成函数，可供 Express 挂载或构建脚本输出为静态 JSON
export function buildOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: "3.0.3",
    info: {
      title: "NextBlog API（Zod Code-First 生成）",
      version: "2026-12-01",
    },
    servers: [{ url: "http://localhost:3000/api" }],
  });
}
```

在开发环境（`!options.production`）的 Express 中，只需要增加两条路由就能把自动生成的文档挂载出来：

```ts
if (!options.production) {
  app.get("/api-docs/openapi.json", (_req, res) => {
    res.json(buildOpenApiDocument());
  });
  app.get("/api-docs", (_req, res) => {
    res.sendFile(path.resolve(process.cwd(), "public/api-docs/scalar.html"));
  });
}
```

> 安全提醒：务必仅在开发/内网环境开放 `/api-docs`，或者在生产环境加管理员权限中间件保护，不要把内部管理接口结构无条件暴露给公网。

## 3. 文档展示页面代码：Scalar 现代交互式文档页

既然方法一已经演示了经典的 Swagger UI 和 Redoc，方法二我们引入近年来极受欢迎的新一代开源文档页面——**Scalar API Reference**。

相比传统 Swagger UI，Scalar 的体验提升非常明显：

- 默认现代三栏布局 + 深浅色主题切换；
- 内置 `Ctrl/Cmd + K` 全局接口模糊搜索；
- 右侧自动根据 OpenAPI 生成 **cURL、JavaScript Fetch、Axios、Python、Go** 等多语言请求代码；
- 声明式接入只需要一个 `<script id="api-reference">` 标签。

下面就是完整页面代码（对应博客中可直接打开体验的 [`way2-code-first-scalar.html`](../../public/api-docs/way2-code-first-scalar.html)）：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>方法二演示：代码即文档（Scalar 现代接口文档页）</title>
  <style>
    :root {
      --bar-bg: #0f172a;
      --bar-text: #f8fafc;
      --bar-border: #1e293b;
      --pill-bg: #1d4ed8;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    .demo-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 18px;
      background: var(--bar-bg);
      color: var(--bar-text);
      border-bottom: 1px solid var(--bar-border);
      font-size: 13px;
    }
    .demo-banner .left {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .demo-pill {
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--pill-bg);
      color: #ffffff;
      font-weight: 600;
      font-size: 12px;
    }
    .demo-banner a {
      color: #93c5fd;
      text-decoration: none;
    }
    .demo-banner a:hover { text-decoration: underline; }
    .fallback {
      max-width: 720px;
      margin: 48px auto;
      padding: 20px 24px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      line-height: 1.7;
      display: none;
    }
  </style>
</head>
<body>
  <div class="demo-banner">
    <div class="left">
      <span class="demo-pill">方法二 · Code-First + Scalar</span>
      <span>现代三栏交互式接口文档页（支持 Ctrl/Cmd+K 搜索、多语言请求片段生成、深浅色切换）</span>
    </div>
    <div>
      <a href="./openapi.json" target="_blank" rel="noopener">查看 OpenAPI JSON</a>
      &nbsp;·&nbsp;
      <a href="./way1-openapi-ui.html">对比方法一</a>
      &nbsp;·&nbsp;
      <a href="./way3-markdown-portal.html">对比方法三</a>
    </div>
  </div>

  <!--
    Scalar 声明式接入入口：
    实际在 Express 中接入时，只需把 data-url 指向后端由 Zod 自动生成的 /api-docs/openapi.json。
    此处为静态博客演示，直接指向仓库中的真实 NextBlog openapi.json。
  -->
  <script
    id="api-reference"
    data-url="./openapi.json"
    data-configuration='{"theme":"kepler","layout":"modern","darkMode":false,"hideModels":false,"defaultHttpClient":{"targetKey":"js","clientKey":"fetch"}}'
  ></script>

  <div id="scalar-fallback" class="fallback">
    <strong>Scalar 脚本尚未加载</strong>
    <p>如果当前处于离线环境或 CDN 受限，可以在 Express 项目中安装 <code>@scalar/express-api-reference</code>，或下载 <code>@scalar/api-reference</code> 的本地静态 bundle 提供离线访问。</p>
  </div>

  <script
    src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.25.80"
    onerror="document.getElementById('scalar-fallback').style.display='block'"
  ></script>
</body>
</html>
```

## 4. 页面代码关键点拆解

1. **`data-url` 解耦页面与后端**：页面代码本身不包含任何接口硬编码，只负责拉取 `/api-docs/openapi.json`。当后端修改 Zod Schema 并重启后，刷新浏览器即可看到最新字段和约束。
2. **`data-configuration` 定制体验**：
   - `theme: "kepler"` 与 `layout: "modern"` 提供清晰的三栏阅读视觉；
   - `defaultHttpClient: { targetKey: "js", clientKey: "fetch" }` 让前端同学打开页面默认就看到与 NextBlog 一致的 `fetch` 调用示例；
   - `hideModels: false` 保留底部完整的数据模型词典，方便核对 `ArticleSummary` 与 `Article` 的字段差异。
3. **Express 中间件极简替代**：如果你在后端项目中连单独的 HTML 文件都不想维护，也可以直接安装 `@scalar/express-api-reference`，一行 `app.use('/api-docs', apiReference({ spec: { url: '/api-docs/openapi.json' } }))` 即可完成挂载。

## 5. 小结：代码即文档的优点与局限

- **优点**：字段类型、正则、长度限制与后端运行逻辑完全同源，彻底解决“改了校验规则忘了改文档”的老大难问题。
- **局限**：它非常擅长描述**单个接口的输入输出**，但并不擅长用自然语言娓娓道来“为什么必须先调 `/auth/session` 再发码、收到 `409` 时编辑框草稿该如何保留”这类跨接口业务上下文。

下一篇我们来看如何用**方法三（文档即代码）**补齐人类可读性与离线归档能力：[方法三（文档即代码）：结构化 Markdown 契约与零依赖交互式静态门户页](./03-docs-as-code-markdown.md)。

