# 方法三（文档即代码）：结构化 Markdown 契约与零依赖交互式静态门户页

前两种方法都围绕 OpenAPI 规范展开。但你在真实项目里很快会发现：**仅靠 OpenAPI 还不够。**

新接手项目的同事打开 Swagger 或 Scalar，可以看到每个接口的参数类型，但还是会问三个问题：

1. “注册功能到底要先调哪几个接口？顺序错了为什么报 `403`？”
2. “修改文章遇到 `409` 时，前端到底是自动重试还是弹窗提示？”
3. “没有网络、没有 Node 环境、或者要在内网/静态博客里长期归档时，怎么发给别人一份双击就能打开的接口手册？”

这就是 **方法三：文档即代码（Docs-as-Code）** 不可替代的原因——把接口文档写成**面向人类阅读的结构化 Markdown**，与源码一起放进 Git 做版本控制与 Code Review，再通过轻量静态页面渲染成可搜索、可复制代码的交互式文档门户。

- 本篇在线演示页（零外部依赖，离线可用）：[打开静态接口文档门户](../../public/api-docs/way3-markdown-portal.html)
- 上一篇回顾：[方法二（代码即文档）：Express + Zod 自动生成 OpenAPI 与 Scalar 现代文档页](./02-code-first-zod-scalar.md)

## 1. 标准化 Markdown 接口文档模板

把 Markdown 写好最关键的一步，是**全团队统一结构模板**，避免每个人写法五花八门（有的缺状态码，有的忘写鉴权方式）。推荐以下 7 段固定骨架：

````markdown
## POST /api/auth/register — 验证码注册并自动登录

- **鉴权要求**：匿名 Session Cookie（`fieldnotes.sid`）+ 同源 `Origin` + `X-CSRF-Token`
- **限流策略**：15 分钟内每 IP 最多 30 次
- **业务前置**：需先调用 `GET /api/auth/session` 获取令牌，再调用 `POST /api/auth/register/code` 获取 6 位邮箱验证码

### 1. 请求体（application/json，严格校验不允许额外字段）

| 字段 | 类型 | 必填 | 约束与说明 |
| --- | --- | --- | --- |
| `email` | string | 是 | 邮箱格式，最长 255 字符，服务端自动 trim 并转小写 |
| `username` | string | 是 | 昵称，trim 后长度 2..40 |
| `password` | string | 是 | 长度 10..72 且 UTF-8 字节数 <= 72（bcrypt 截断上限） |
| `confirmPassword` | string | 是 | 必须与 `password` 完全一致 |
| `verificationCode` | string | 是 | 6 位数字字符串（保留前导零，例如 `"042819"`） |

### 2. 成功响应（201 Created）

```json
{
  "user": {
    "id": "b6d9f3a0-2f85-4c29-8a6c-1b03c92b01aa",
    "username": "读者",
    "email": "reader@example.com",
    "role": "user"
  },
  "csrf": "a7b4c9e1..."
}
```

> **关键行为**：注册成功后后端会轮换 Session ID 与 CSRF 令牌，前端必须使用本次返回的 `csrf` 覆盖旧缓存，否则后续发评论会触发 `403`。

### 3. 错误码与处理约定

| 状态码 | 触发场景 | 前端处理建议 |
| --- | --- | --- |
| `400` | 字段不合规、两次密码不一致、验证码错误或已过期 | 读取 `details` 提示具体输入框，不创建账号 |
| `403` | Origin 不匹配或 CSRF 令牌失效 | 重新调用 `GET /api/auth/session` 刷新令牌 |
| `409` | 邮箱已被其他账号占用 | 提示账号已存在并引导跳转登录页 |
| `429` | 触发认证接口频率限制 | 展示稍后重试倒计时 |

### 4. 调用示例（cURL）

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -b cookies.txt -c cookies.txt \
  -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -H 'X-CSRF-Token: <YOUR_CSRF>' \
  -d '{"email":"reader@example.com","username":"读者","password":"StrongPass-2026","confirmPassword":"StrongPass-2026","verificationCode":"042819"}'
```
````

这份模板放进 Git 仓库的 `docs/api/` 目录后，可以直接在 GitHub/GitLab 浏览，也可以无缝嵌入博客文章归档。

## 2. 页面呈现方案 A：30 行 HTML 接入 Docsify 文档站

如果你的 `docs/api/` 目录下已经有一堆拆分好的 `.md` 文件（例如 `auth.md`、`articles.md`、`comments.md`），想在 1 分钟内把它们变成带左侧目录、全文搜索和代码复制按钮的在线站点，只需在同目录下新建一个 `index.html`：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>NextBlog API 文档（Docsify）</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/docsify@4/lib/themes/vue.css" />
</head>
<body>
  <div id="app">正在加载接口文档...</div>
  <script>
    window.$docsify = {
      name: 'NextBlog API 手册',
      loadSidebar: true,
      subMaxLevel: 3,
      auto2top: true,
      search: {
        placeholder: '搜索接口路径、错误码...',
        noData: '未找到相关接口'
      }
    };
  </script>
  <script src="https://cdn.jsdelivr.net/npm/docsify@4/lib/docsify.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/docsify@4/lib/plugins/search.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/docsify-copy-code@2/dist/docsify-copy-code.min.js"></script>
</body>
</html>
```

再在同一目录加一个 `_sidebar.md` 列出文档目录，运行 `npx serve docs/api` 即可立即访问，完全不需要 Webpack 或 Vite 打包。

## 3. 页面呈现方案 B：完全零依赖交互式静态门户完整源码

Docsify 虽然轻量，但仍依赖浏览器加载外部 CDN 或本地静态服务器。如果你希望做一份**没有任何外部依赖、发给测试/客户/老师后离线双击 `.html` 文件就能直接搜索、按 HTTP 方法筛选、切换 cURL/Fetch 标签、一键复制代码并支持深浅色切换**的独立门户页，可以用纯原生 HTML + CSS + JavaScript 编写单页文档应用。

以下是完整页面代码（即博客中真实运行的 [`way3-markdown-portal.html`](../../public/api-docs/way3-markdown-portal.html)），你可以直接复制保存为 `.html` 文件离线打开：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>方法三演示：文档即代码（零依赖静态接口文档门户）</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-alt: #f1f5f9;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --accent: #0f766e;
      --accent-soft: #f0fdfa;
      --code-bg: #0f172a;
      --code-text: #e2e8f0;
      --get-bg: #dcfce7; --get-fg: #166534;
      --post-bg: #dbeafe; --post-fg: #1d4ed8;
      --put-bg: #fef3c7; --put-fg: #92400e;
      --del-bg: #fee2e2; --del-fg: #b91c1c;
    }
    [data-theme="dark"] {
      --bg: #0b1120;
      --surface: #111827;
      --surface-alt: #1e293b;
      --border: #263244;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #2dd4bf;
      --accent-soft: #134e4a;
      --code-bg: #020617;
      --code-text: #e2e8f0;
      --get-bg: #064e3b; --get-fg: #6ee7b7;
      --post-bg: #1e3a8a; --post-fg: #93c5fd;
      --put-bg: #78350f; --put-fg: #fcd34d;
      --del-bg: #7f1d1d; --del-fg: #fca5a5;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      line-height: 1.65;
    }
    .layout {
      display: grid;
      grid-template-columns: 290px minmax(0, 1fr);
      min-height: 100vh;
    }
    .sidebar {
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 18px 16px 32px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .brand { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .brand h1 { margin: 0; font-size: 16px; }
    .theme-btn {
      border: 1px solid var(--border);
      background: var(--surface-alt);
      color: var(--text);
      border-radius: 8px;
      padding: 4px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    .search-box {
      width: 100%;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
      font-size: 13px;
    }
    .filters { display: flex; flex-wrap: wrap; gap: 6px; }
    .filter-chip {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--muted);
      border-radius: 999px;
      padding: 2px 9px;
      font-size: 12px;
      cursor: pointer;
    }
    .filter-chip.active {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }
    .nav-group-title {
      margin: 10px 0 6px;
      font-size: 12px;
      font-weight: 700;
      color: var(--muted);
    }
    .nav-item {
      width: 100%;
      text-align: left;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text);
      border-radius: 8px;
      padding: 8px 10px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      margin-bottom: 4px;
    }
    .nav-item:hover { background: var(--surface-alt); }
    .nav-item.active { background: var(--accent-soft); border-color: var(--accent); }
    .nav-item .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .method {
      display: inline-block;
      min-width: 48px;
      text-align: center;
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      flex-shrink: 0;
    }
    .method.GET { background: var(--get-bg); color: var(--get-fg); }
    .method.POST { background: var(--post-bg); color: var(--post-fg); }
    .method.PUT { background: var(--put-bg); color: var(--put-fg); }
    .method.DELETE { background: var(--del-bg); color: var(--del-fg); }
    .content { padding: 28px 36px 64px; max-width: 980px; width: 100%; margin: 0 auto; }
    .meta-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
    .path-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 15px;
      padding: 4px 10px;
      border-radius: 8px;
      background: var(--surface-alt);
      border: 1px solid var(--border);
    }
    .auth-pill {
      font-size: 12px;
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--muted);
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px 20px;
      margin: 16px 0;
    }
    .card h3 { margin: 0 0 12px; font-size: 15px; }
    .callout {
      padding: 12px 14px;
      border-left: 4px solid var(--accent);
      background: var(--accent-soft);
      border-radius: 0 8px 8px 0;
      font-size: 13.5px;
      margin: 14px 0;
    }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th, td { border-bottom: 1px solid var(--border); padding: 9px 10px; text-align: left; vertical-align: top; }
    th { color: var(--muted); font-weight: 600; background: var(--surface-alt); }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; }
    .tabs {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid var(--border);
      margin-bottom: 12px;
      gap: 8px;
    }
    .tab-list { display: flex; gap: 6px; }
    .tab-btn {
      border: none;
      background: transparent;
      color: var(--muted);
      padding: 8px 12px;
      cursor: pointer;
      font-size: 13px;
      border-bottom: 2px solid transparent;
    }
    .tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); font-weight: 600; }
    .copy-btn {
      border: 1px solid var(--border);
      background: var(--surface-alt);
      color: var(--text);
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    pre {
      margin: 0;
      padding: 14px 16px;
      border-radius: 10px;
      background: var(--code-bg);
      color: var(--code-text);
      overflow-x: auto;
      font-size: 13px;
      line-height: 1.55;
    }
    .empty { padding: 20px; text-align: center; color: var(--muted); font-size: 13px; }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { position: static; height: auto; border-right: none; border-bottom: 1px solid var(--border); }
      .content { padding: 20px 16px 48px; }
    }
  </style>
</head>
<body>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">
        <h1>NextBlog Markdown 门户</h1>
        <button id="theme-toggle" class="theme-btn" type="button">深色</button>
      </div>
      <input id="search-input" class="search-box" type="search" placeholder="搜索路径、标题、状态码..." />
      <div class="filters" id="method-filters">
        <button class="filter-chip active" data-method="ALL" type="button">全部</button>
        <button class="filter-chip" data-method="GET" type="button">GET</button>
        <button class="filter-chip" data-method="POST" type="button">POST</button>
        <button class="filter-chip" data-method="PUT" type="button">PUT</button>
        <button class="filter-chip" data-method="DELETE" type="button">DELETE</button>
      </div>
      <nav id="nav-list" aria-label="接口目录"></nav>
    </aside>
    <main class="content" id="doc-viewer"></main>
  </div>

  <script>
    (function () {
      // 完整 6 组 NextBlog 核心接口数据见静态文件 ../../public/api-docs/way3-markdown-portal.html
      const API_DOCS = [
        {
          id: 'get-session',
          group: '认证与会话',
          method: 'GET',
          path: '/api/auth/session',
          title: '查询当前身份并初始化 CSRF',
          auth: '公开（匿名也会建立 Session）',
          summary: '前端进入页面后首先调用此接口。未登录时 user 为 null，但仍会返回随机 csrf 令牌并通过 Set-Cookie 建立匿名会话。',
          workflowNote: '所有 POST / PUT / DELETE 写请求都依赖这一步建立的 Session Cookie 与 csrf 令牌。',
          params: [],
          responseFields: [
            { name: 'user', type: 'PublicUser | null', required: '是', desc: '当前已登录用户信息，未登录时为 null' },
            { name: 'csrf', type: 'string', required: '是', desc: '64 位十六进制随机字符串，后续写请求放在 X-CSRF-Token 头中' }
          ],
          errors: [
            { code: '500', reason: 'Session 存储不可用', action: '检查 PostgreSQL 连接与 sessions 表' }
          ],
          examples: {
            curl: 'curl -i -c cookies.txt http://localhost:3000/api/auth/session',
            fetch: "const res = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });\nconst { user, csrf } = await res.json();",
            response: '{\n  "user": null,\n  "csrf": "9f1c2e7b4a0d8f3c..."\n}'
          }
        },
        {
          id: 'update-article',
          group: '文章管理',
          method: 'PUT',
          path: '/api/articles/{id}',
          title: '管理员更新文章（乐观锁）',
          auth: '管理员 Session + Origin + X-CSRF-Token',
          summary: '根据文章 UUID 更新文章内容，通过 version 乐观锁防止多人同时编辑互相覆盖。',
          workflowNote: '收到 409 冲突时切勿自动覆盖，应保留用户草稿并提示重新加载比对。',
          params: [
            { in: 'path', name: 'id', type: 'string (uuid)', required: '是', desc: '文章 UUID' },
            { in: 'body', name: 'version', type: 'integer (>=1)', required: '是', desc: '编辑前读取到的旧版本号' }
          ],
          responseFields: [
            { name: 'Article', type: 'object', required: '是', desc: '更新后的完整文章实体，version 已加 1' }
          ],
          errors: [
            { code: '401', reason: '未登录', action: '跳转登录页' },
            { code: '403', reason: '非管理员或 CSRF 失败', action: '区分权限提示与令牌刷新' },
            { code: '409', reason: 'version 过期或文章已删除', action: '保留草稿，提示刷新后合并' }
          ],
          examples: {
            curl: "curl -X PUT http://localhost:3000/api/articles/<UUID> -b cookies.txt -H 'X-CSRF-Token: <CSRF>' -d '{...}'",
            fetch: "const res = await fetch(`/api/articles/${id}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(payload) });",
            response: '{\n  "id": "4e6f2c10-...",\n  "version": 3\n}'
          }
        }
      ];

      const state = { keyword: '', method: 'ALL', activeId: API_DOCS[0].id, activeTab: 'curl' };
      const navList = document.getElementById('nav-list');
      const viewer = document.getElementById('doc-viewer');
      const searchInput = document.getElementById('search-input');
      const filterBar = document.getElementById('method-filters');
      const themeBtn = document.getElementById('theme-toggle');

      function escapeHtml(str) {
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function getFilteredDocs() {
        const kw = state.keyword.trim().toLowerCase();
        return API_DOCS.filter(function (doc) {
          if (state.method !== 'ALL' && doc.method !== state.method) return false;
          if (!kw) return true;
          return (doc.group + ' ' + doc.method + ' ' + doc.path + ' ' + doc.title + ' ' + doc.summary).toLowerCase().indexOf(kw) !== -1;
        });
      }

      function renderNav() {
        const docs = getFilteredDocs();
        if (!docs.length) {
          navList.innerHTML = '<div class="empty">没有匹配的接口</div>';
          return;
        }
        if (!docs.some(function (d) { return d.id === state.activeId; })) state.activeId = docs[0].id;
        const groups = {};
        docs.forEach(function (d) { (groups[d.group] = groups[d.group] || []).push(d); });
        navList.innerHTML = Object.keys(groups).map(function (g) {
          return '<div class="nav-group-title">' + escapeHtml(g) + '</div>' +
            groups[g].map(function (d) {
              return '<button class="nav-item' + (d.id === state.activeId ? ' active' : '') + '" data-id="' + d.id + '" type="button">' +
                '<span class="method ' + d.method + '">' + d.method + '</span>' +
                '<span class="title">' + escapeHtml(d.title) + '</span></button>';
            }).join('');
        }).join('');
      }

      function renderViewer() {
        const doc = API_DOCS.find(function (d) { return d.id === state.activeId; });
        if (!doc) return;
        const paramsHtml = doc.params.length
          ? '<table><thead><tr><th>位置</th><th>字段</th><th>类型</th><th>必填</th><th>说明</th></tr></thead><tbody>' +
            doc.params.map(function (p) {
              return '<tr><td><code>' + escapeHtml(p.in) + '</code></td><td><code>' + escapeHtml(p.name) + '</code></td><td><code>' + escapeHtml(p.type) + '</code></td><td>' + escapeHtml(p.required) + '</td><td>' + escapeHtml(p.desc) + '</td></tr>';
            }).join('') + '</tbody></table>'
          : '<p style="margin:0;color:var(--muted);font-size:13.5px;">该接口无需请求参数或请求体。</p>';

        const respHtml = '<table><thead><tr><th>字段</th><th>类型</th><th>必返</th><th>说明</th></tr></thead><tbody>' +
          doc.responseFields.map(function (r) {
            return '<tr><td><code>' + escapeHtml(r.name) + '</code></td><td><code>' + escapeHtml(r.type) + '</code></td><td>' + escapeHtml(r.required) + '</td><td>' + escapeHtml(r.desc) + '</td></tr>';
          }).join('') + '</tbody></table>';

        const errHtml = '<table><thead><tr><th>状态码</th><th>触发场景</th><th>前端处理建议</th></tr></thead><tbody>' +
          doc.errors.map(function (e) {
            return '<tr><td><code>' + escapeHtml(e.code) + '</code></td><td>' + escapeHtml(e.reason) + '</td><td>' + escapeHtml(e.action) + '</td></tr>';
          }).join('') + '</tbody></table>';

        viewer.innerHTML =
          '<div class="meta-bar"><span class="method ' + doc.method + '">' + doc.method + '</span><code class="path-code">' + escapeHtml(doc.path) + '</code><span class="auth-pill">鉴权：' + escapeHtml(doc.auth) + '</span></div>' +
          '<h2 style="margin:6px 0 8px;">' + escapeHtml(doc.title) + '</h2>' +
          '<p style="margin:0 0 12px;color:var(--muted);">' + escapeHtml(doc.summary) + '</p>' +
          '<div class="callout"><strong>业务联调提示：</strong>' + escapeHtml(doc.workflowNote) + '</div>' +
          '<section class="card"><h3>1. 请求参数</h3>' + paramsHtml + '</section>' +
          '<section class="card"><h3>2. 成功响应字段</h3>' + respHtml + '</section>' +
          '<section class="card"><h3>3. 错误码与处理约定</h3>' + errHtml + '</section>' +
          '<section class="card"><div class="tabs"><div class="tab-list">' +
            '<button class="tab-btn' + (state.activeTab === 'curl' ? ' active' : '') + '" data-tab="curl" type="button">cURL</button>' +
            '<button class="tab-btn' + (state.activeTab === 'fetch' ? ' active' : '') + '" data-tab="fetch" type="button">Fetch (JS)</button>' +
            '<button class="tab-btn' + (state.activeTab === 'response' ? ' active' : '') + '" data-tab="response" type="button">响应示例</button>' +
          '</div><button class="copy-btn" id="copy-code" type="button">复制代码</button></div>' +
          '<pre><code id="code-output">' + escapeHtml(doc.examples[state.activeTab] || '') + '</code></pre></section>';
      }

      navList.addEventListener('click', function (e) {
        const btn = e.target.closest('.nav-item');
        if (!btn) return;
        state.activeId = btn.getAttribute('data-id');
        renderNav(); renderViewer();
      });
      viewer.addEventListener('click', function (e) {
        const tabBtn = e.target.closest('.tab-btn');
        if (tabBtn) { state.activeTab = tabBtn.getAttribute('data-tab'); renderViewer(); return; }
        if (e.target && e.target.id === 'copy-code' && navigator.clipboard) {
          navigator.clipboard.writeText(document.getElementById('code-output').textContent).then(function () {
            e.target.textContent = '已复制';
            setTimeout(function () { e.target.textContent = '复制代码'; }, 1400);
          });
        }
      });
      searchInput.addEventListener('input', function (e) { state.keyword = e.target.value; renderNav(); renderViewer(); });
      filterBar.addEventListener('click', function (e) {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;
        state.method = chip.getAttribute('data-method');
        filterBar.querySelectorAll('.filter-chip').forEach(function (el) { el.classList.toggle('active', el === chip); });
        renderNav(); renderViewer();
      });
      themeBtn.addEventListener('click', function () {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
        themeBtn.textContent = isDark ? '深色' : '浅色';
      });
      renderNav(); renderViewer();
    })();
  </script>
</body>
</html>
```

> 完整包含 6 组接口（会话初始化、发验证码、注册、文章分页、乐观锁更新、评论删除）的静态页已部署在 [`../../public/api-docs/way3-markdown-portal.html`](../../public/api-docs/way3-markdown-portal.html)，可直接打开试用搜索、方法筛选和主题切换。

## 4. 页面代码关键设计拆解

1. **安全输出（`escapeHtml`）**：即便文档内容来自内部仓库，拼接 `innerHTML` 前仍对所有文本做 HTML 实体转义，防止示例代码中的尖括号（如 `<YOUR_CSRF>`、`<UUID>`）被浏览器误解析成标签。
2. **CSS 变量双主题**：只需切换根节点 `data-theme="dark"`，侧边栏、表格、HTTP 方法徽章和代码块配色同步生效，没有任何框架包袱。
3. **单一状态驱动渲染**：所有交互（搜索词、方法过滤、当前选中接口、代码示例 Tab）集中在 `state` 对象中，每次交互调用 `renderNav()` 与 `renderViewer()`，代码清晰且易于扩展——后续你甚至可以写一段 20 行的 Node 脚本，把仓库里的 Markdown 文件或 `openapi.json` 自动编译进 `API_DOCS` 数组，实现“写 Markdown → 自动产出一份可离线分享的单页 HTML”。

下一篇也是本系列的收官篇，我们总结三种方法的选型决策树，以及如何组合成不会过期的工程闭环：[接口文档实战选型与防过期工作流：把三种方法组合成工程闭环](./04-selection-and-workflow.md)。

