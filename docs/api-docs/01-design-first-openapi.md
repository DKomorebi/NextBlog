# 方法一（契约优先）：手写 OpenAPI YAML 与自定义 Redoc / Swagger UI 页面

**契约优先（Design-First）** 是中大型团队与对外开放平台最经典的接口文档写法：在动笔写路由和前端表单之前，先由前后端一起把一份与语言无关的 **OpenAPI 规范文件** 定下来并完成评审，随后：

- 前端根据这份契约直接生成 TypeScript 类型和 Mock 数据，不等后端写完即可开发页面；
- 后端按契约实现路由、校验和状态码；
- 文档页面、Postman/Apifox 集合、自动化校验脚本全都消费同一份规范文件。

在上一篇 [Swagger/OpenAPI 接入教程](https://dimo.qwq6.xyz/2026/11/30/nextblog-swagger-openapi/) 里，我们展示了完整的 `openapi.json`。在真实人工手写与 Git Code Review 场景中，团队更偏好 **YAML 格式**——因为 YAML 支持注释、多行文本、没有满屏引号与逗号，diff 可读性远高于 JSON，且能无损转为 JSON。

- 本篇在线演示页：[打开 Swagger UI / Redoc 双视图页面](../../public/api-docs/way1-openapi-ui.html)
- 本篇 YAML 源文件：[下载 nextblog-sample-openapi.yaml](./openapi.yaml)

## 1. 契约优先的写作结构：把重复项抽到 `components`

手写 OpenAPI YAML 最容易犯的错，是把同一个错误结构（例如 `{ message, details }`）在 15 个接口里复制粘贴几十遍。正确写法是遵循四个核心分区：

1. **`info` + `servers` + `tags`**：交代鉴权前提（例如 NextBlog 用 `fieldnotes.sid` Cookie + `X-CSRF-Token`，而非 JWT）、基础前缀 `/api` 和业务分组。
2. **`paths`**：逐条定义方法、路径参数、查询参数、请求体和状态码分支。
3. **`components.schemas`**：定义可复用的数据模型（如 `PublicUser`、`ArticleSummary`、`Article`、`RegisterInput`），用 `$ref` 引用。
4. **`components.responses` + `components.securitySchemes`**：统一抽象 400 / 401 / 403 / 409 / 429 / 503 错误响应与安全方案。

下面截取 NextBlog 核心闭环（初始化会话、发送验证码、验证码注册、文章列表、乐观锁更新）的完整教学 YAML：

```yaml
openapi: 3.0.3
info:
  title: NextBlog API（契约优先 YAML 教学版）
  version: 2026-12-01
  description: |
    基于 NextBlog Express + TypeORM 后端的核心业务契约示例。
    - 认证方式：HttpOnly Session Cookie（fieldnotes.sid），不使用 Bearer JWT。
    - 写请求保护：所有非 GET/HEAD/OPTIONS 请求必须同源，并携带 X-CSRF-Token。

servers:
  - url: http://localhost:3000/api
    description: 本地开发环境（经由 Next.js 同源代理转发至 Express）

tags:
  - name: 认证
    description: 会话初始化、邮箱验证码发送与注册登录
  - name: 文章
    description: 文章检索、详情阅读与管理员乐观锁更新

paths:
  /auth/session:
    get:
      operationId: getSession
      summary: 查询当前身份并初始化 CSRF 令牌
      tags: [认证]
      security: []
      responses:
        '200':
          description: 返回会话状态与 CSRF 令牌
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/SessionResponse'

  /auth/register:
    post:
      operationId: registerUser
      summary: 使用邮箱验证码完成注册并自动登录
      description: |
        校验确认密码一致与 6 位数字验证码有效后创建普通用户，并轮换 Session 与 CSRF 令牌。
        前端收到 201 后必须使用响应中的新 csrf 覆盖旧令牌。
      tags: [认证]
      security:
        - sessionCookie: []
          csrf: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/RegisterInput'
      responses:
        '201':
          description: 注册成功并建立新登录会话
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/SessionResponse'
        '400':
          $ref: '#/components/responses/ValidationError'
        '403':
          $ref: '#/components/responses/ForbiddenError'
        '409':
          $ref: '#/components/responses/ConflictError'
        '429':
          $ref: '#/components/responses/RateLimitError'

  /articles/{articleKey}:
    put:
      operationId: updateArticle
      summary: 管理员更新文章（乐观锁版本控制）
      tags: [文章]
      security:
        - sessionCookie: []
          csrf: []
      parameters:
        - name: articleKey
          in: path
          required: true
          description: 文章 UUID
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/ArticleUpdateInput'
      responses:
        '200':
          description: 更新成功，返回递增版本号后的完整文章
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Article'
        '401':
          $ref: '#/components/responses/UnauthorizedError'
        '403':
          $ref: '#/components/responses/ForbiddenError'
        '409':
          $ref: '#/components/responses/ConflictError'

components:
  securitySchemes:
    sessionCookie:
      type: apiKey
      in: cookie
      name: fieldnotes.sid
    csrf:
      type: apiKey
      in: header
      name: X-CSRF-Token

  schemas:
    ArticleSummary:
      type: object
      required: [id, slug, title, excerpt, category, createdAt, updatedAt, version]
      properties:
        id: { type: string, format: uuid }
        slug: { type: string, example: learning-typeorm }
        title: { type: string, example: TypeORM 实体与事务实践 }
        excerpt: { type: string }
        category: { type: string }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        version: { type: integer, minimum: 1 }

    Article:
      allOf:
        - $ref: '#/components/schemas/ArticleSummary'
        - type: object
          required: [content]
          properties:
            content:
              type: string
              description: Markdown 格式文章正文
```

这里有两个值得注意的 OpenAPI 建模技巧：

- **用 `allOf` 组合模型**：`Article` 在 `ArticleSummary` 的基础上只追加 `content` 字段，避免两处模型字段不同步，同时也明确告知前端“列表没有 `content`，详情才有”。
- **把 `additionalProperties: false` 写出来**：对应后端 `server/app.ts` 里的 `z.object(...).strict()`，让调用方知道多传未知字段会直接触发 `400`。

## 2. 文档展示页面代码：Swagger UI 与 Redoc 双视图单页

有了 OpenAPI 文件之后，怎么把它变成可读、可分享、甚至可本地调试的网页？

业界最常用的两款经典渲染器各有侧重：

- **Swagger UI**：带 `Try it out` 调试表单，适合开发阶段同源发请求验证接口；
- **Redoc**：经典三栏布局（左目录、中字段树、右 JSON 示例），阅读嵌套 Schema 与错误码体验远优于 Swagger UI，适合对外发布与团队评审。

下面是一份**完整的单页 HTML 页面代码**（即博客中真实运行的 [`way1-openapi-ui.html`](../../public/api-docs/way1-openapi-ui.html)）。它把 Swagger UI 和 Redoc 集成在一个页面里，支持点击顶栏按钮或通过 URL 参数 `?view=redoc` 懒加载切换，同时内置了针对 NextBlog 同源写请求的 CSRF 拦截器与离线降级提示：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>方法一演示：OpenAPI 契约优先（Swagger UI / Redoc 双视图）</title>
  <link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css"
  />
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 100;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 20px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 15px;
    }
    .badge {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      background: var(--accent-soft);
      color: var(--accent);
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      padding: 6px 12px;
      border-radius: 8px;
      font-size: 13px;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.15s ease;
    }
    .btn:hover { border-color: var(--accent); color: var(--accent); }
    .btn.active {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }
    .notice {
      padding: 10px 20px;
      background: #fffbeb;
      border-bottom: 1px solid #fde68a;
      color: #92400e;
      font-size: 13px;
      line-height: 1.6;
    }
    .panel { display: none; min-height: calc(100vh - 110px); }
    .panel.active { display: block; }
    #swagger-panel { padding: 12px 20px 48px; }
    #redoc-panel { background: #ffffff; }
    .error-box {
      max-width: 760px;
      margin: 40px auto;
      padding: 20px 24px;
      border: 1px solid #fecaca;
      background: #fef2f2;
      color: #991b1b;
      border-radius: 10px;
      line-height: 1.7;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span>NextBlog API 文档</span>
      <span class="badge">方法一 · Design-First OpenAPI 3.0.3</span>
    </div>
    <div class="controls">
      <button id="btn-swagger" class="btn active" type="button">Swagger UI 视图</button>
      <button id="btn-redoc" class="btn" type="button">Redoc 三栏视图</button>
      <a class="btn" href="./openapi.json" target="_blank" rel="noopener">完整 JSON</a>
      <a class="btn" href="./nextblog-sample-openapi.yaml" target="_blank" rel="noopener">教学 YAML</a>
    </div>
  </header>

  <div class="notice">
    静态预览说明：当前页面直接加载站点中的 <code>openapi.json</code>（15 个接口）。在静态博客中仅作文档浏览；若放到本地 NextBlog 同源目录 <code>public/api-docs/</code> 下，内建的同源 CSRF 拦截器会自动为写请求附带 <code>X-CSRF-Token</code> 进行真实联调。
  </div>

  <main>
    <section id="swagger-panel" class="panel active">
      <div id="swagger-ui"></div>
    </section>
    <section id="redoc-panel" class="panel">
      <div id="redoc-container"></div>
    </section>
  </main>

  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/redoc@2.1.5/bundles/redoc.standalone.js"></script>
  <script>
    (function () {
      const SPEC_URL = './openapi.json';
      let swaggerMounted = false;
      let redocMounted = false;

      const btnSwagger = document.getElementById('btn-swagger');
      const btnRedoc = document.getElementById('btn-redoc');
      const swaggerPanel = document.getElementById('swagger-panel');
      const redocPanel = document.getElementById('redoc-panel');

      function showFallback(containerId, title) {
        const el = document.getElementById(containerId);
        if (!el) return;
        el.innerHTML =
          '<div class="error-box"><strong>' + title + '</strong><br />' +
          '可能原因：当前处于离线环境无法加载外部 CDN 脚本，或以 <code>file://</code> 协议直接打开导致浏览器拦截了跨域/本地 fetch。' +
          '请在本地启动静态服务器（如 <code>npx serve</code>）或改用本地安装的 <code>swagger-ui-dist</code> 静态资源。</div>';
      }

      function mountSwagger() {
        if (swaggerMounted) return;
        if (typeof window.SwaggerUIBundle !== 'function') {
          showFallback('swagger-ui', '未能加载 Swagger UI 脚本');
          return;
        }
        window.SwaggerUIBundle({
          url: SPEC_URL,
          dom_id: '#swagger-ui',
          deepLinking: true,
          displayRequestDuration: true,
          withCredentials: true,
          requestInterceptor: async function (request) {
            try {
              const target = new URL(request.url, window.location.origin);
              // 仅对同源 /api/ 写请求自动刷新 CSRF，避免向外部地址泄露令牌
              if (target.origin !== window.location.origin || !target.pathname.startsWith('/api/')) {
                return request;
              }
              request.credentials = 'same-origin';
              const method = (request.method || 'GET').toUpperCase();
              if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
                const res = await fetch('/api/auth/session', {
                  credentials: 'same-origin',
                  cache: 'no-store'
                });
                if (res.ok) {
                  const session = await res.json();
                  request.headers['X-CSRF-Token'] = session.csrf;
                }
              }
            } catch (err) {
              console.warn('CSRF 拦截器跳过：', err);
            }
            return request;
          }
        });
        swaggerMounted = true;
      }

      function mountRedoc() {
        if (redocMounted) return;
        if (!window.Redoc || typeof window.Redoc.init !== 'function') {
          showFallback('redoc-container', '未能加载 Redoc 脚本');
          return;
        }
        window.Redoc.init(
          SPEC_URL,
          {
            expandResponses: '200,201',
            hideDownloadButton: false,
            pathInMiddlePanel: true,
            theme: {
              colors: { primary: { main: '#2563eb' } },
              typography: { fontSize: '14px' }
            }
          },
          document.getElementById('redoc-container')
        );
        redocMounted = true;
      }

      function switchView(view) {
        const isSwagger = view === 'swagger';
        btnSwagger.classList.toggle('active', isSwagger);
        btnRedoc.classList.toggle('active', !isSwagger);
        swaggerPanel.classList.toggle('active', isSwagger);
        redocPanel.classList.toggle('active', !isSwagger);
        if (isSwagger) {
          mountSwagger();
        } else {
          mountRedoc();
        }
      }

      btnSwagger.addEventListener('click', function () { switchView('swagger'); });
      btnRedoc.addEventListener('click', function () { switchView('redoc'); });

      const params = new URLSearchParams(window.location.search);
      switchView(params.get('view') === 'redoc' ? 'redoc' : 'swagger');
    })();
  </script>
</body>
</html>
```

## 3. 页面代码关键点拆解

1. **按需懒挂载（`swaggerMounted` / `redocMounted`）**：用户打开页面时只初始化当前视图，切换到 Redoc 时才调用 `Redoc.init()`，避免两个重型渲染器同时解析 OpenAPI 树造成卡顿。
2. **安全边界检查**：`requestInterceptor` 先用 `new URL(request.url, window.location.origin)` 核对同源且路径以 `/api/` 开头，才去获取并附加 `X-CSRF-Token`。如果有人把 `servers` 配错成了外部域名，令牌绝不会被外泄。
3. **YAML 与 JSON 的统一**：无论是 Swagger UI 还是 Redoc，`SPEC_URL` 都原生支持 `.yaml` 和 `.json`。如果要在本地 NextBlog 项目中离线运行，只需把两个 CDN `<script>` 替换成本地拷贝自 `node_modules/swagger-ui-dist` 的静态文件即可。

## 4. 本地校验与常用命令

手写 YAML 最怕缩进错误或 `$ref` 路径拼错。提交代码前建议用 `@redocly/cli` 或 `@apidevtools/swagger-parser` 做自动校验：

```powershell
# 1. 校验 YAML / JSON 规范语法与所有 $ref 引用
npx @redocly/cli lint nextblog-sample-openapi.yaml

# 2. 把多个拆分后的 YAML 打包成单个 JSON（便于交付或导入工具）
npx @redocly/cli bundle nextblog-sample-openapi.yaml -o openapi.json

# 3. 直接把 OpenAPI 编译成一个独立可离线打开的 Redoc 单页 HTML
npx @redocly/cli build-docs nextblog-sample-openapi.yaml -o api-docs.html
```

## 5. 小结：契约优先的优点与局限

- **优点**：前后端可在写代码前先拍板接口；生态工具最全（Mock、代码生成、Swagger UI、Redoc、Apifox 全兼容）。
- **局限**：契约与后端路由物理分离，若缺乏代码评审或自动化测试约束，久而久之容易出现“文档写 `required`，代码早就改成可选”的漂移现象。

下一篇我们来看如何用**方法二（代码即文档）**直接复用后端 Zod 校验规则自动生成 OpenAPI，并用更现代的 **Scalar** 渲染文档页：[方法二（代码即文档）：Express + Zod 自动生成 OpenAPI 与 Scalar 现代文档页](./02-code-first-zod-scalar.md)。

