# NextBlog 接口文档手册（Markdown 契约版）

> 对应源码：`server/app.ts`、`server/registration.ts`、`server/entities.ts`、`next.config.ts`
> 配套机器可读契约：[openapi.json](./openapi.json) · [openapi.yaml](./openapi.yaml)
> 本地可交互页面：启动 `pnpm dev` 后访问 `http://localhost:3000/api-docs/`

## 1. 全局约定

- **基础前缀**：本地开发环境经由 Next.js 同源代理访问 `http://localhost:3000/api`（后端 Express 仅监听 `127.0.0.1:4000`）。
- **认证方式**：PostgreSQL 持久化 Session Cookie（`fieldnotes.sid`，`HttpOnly`、`SameSite=Lax`），**不使用 Bearer JWT**。
- **写请求安全要求**：所有 `POST`、`PUT`、`DELETE` 请求必须满足：
  1. 浏览器发送同源 `Origin` 请求头（与 `APP_ORIGIN` 完全一致）；
  2. 携带 `fieldnotes.sid` Cookie；
  3. 携带 `X-CSRF-Token` 请求头（来自 `GET /api/auth/session` 或登录/注册响应）。
- **令牌轮换规则**：`POST /api/auth/login` 与 `POST /api/auth/register` 成功后会重新生成 Session 与 `csrf`，前端必须用响应中的新 `csrf` 覆盖旧值。
- **严格输入校验**：写接口使用 Zod `.strict()`，多传未定义字段将返回 `400`。
- **错误响应格式**：统一为 `{ "message": "说明文案" }`；仅 `400` Zod 校验失败时附带 `details: string[]`。

## 2. 全部 15 个接口总览

| 分组 | 方法与路径 | 身份要求 | 成功状态码 | 核心说明 |
| --- | --- | --- | --- | --- |
| 运行状态 | `GET /api/health` | 公开 | `200` | 执行 `SELECT 1` 检查数据库连通性 |
| 认证 | `GET /api/auth/session` | 公开 | `200` | 返回 `{ user, csrf }`，匿名时也初始化 Session 与 CSRF |
| 认证 | `POST /api/auth/register/code` | 匿名 Session + CSRF | `200` | 发送 6 位邮箱验证码（5 分钟有效），返回 `retryAfter: 60` |
| 认证 | `POST /api/auth/register` | 匿名 Session + CSRF | `201` | 校验确认密码与验证码后创建普通用户并自动登录 |
| 认证 | `POST /api/auth/login` | 匿名 Session + CSRF | `200` | 邮箱密码登录并轮换 Session 与 CSRF |
| 认证 | `POST /api/auth/logout` | Origin + CSRF | `204` | 销毁当前 Session 并清理 `fieldnotes.sid` Cookie |
| 文章 | `GET /api/articles` | 公开 | `200` | 分页检索文章摘要（每页 10 条，不含 `content`） |
| 文章 | `GET /api/categories` | 公开 | `200` | 按分类统计文章数量，返回 `{ name, count }[]` |
| 文章 | `GET /api/articles/:slug` | 公开 | `200` | 按 `slug` 获取完整文章详情（含 `content`） |
| 文章 | `POST /api/articles` | 管理员 + CSRF | `201` | 创建新文章 |
| 文章 | `PUT /api/articles/:id` | 管理员 + CSRF | `200` | 按 UUID 乐观锁更新文章，需携带旧 `version`，冲突返回 `409` |
| 文章 | `DELETE /api/articles/:id` | 管理员 + CSRF | `204` | 按 UUID 删除文章 |
| 评论 | `GET /api/articles/:id/comments` | 公开 | `200` | 按文章 UUID 分页获取评论（每页 30 条，附带 `username`） |
| 评论 | `POST /api/articles/:id/comments` | 已登录用户 + CSRF | `201` | 发表评论（每分钟最多 10 次），返回不含 `username` 的评论实体 |
| 评论 | `DELETE /api/comments/:id` | 作者或管理员 + CSRF | `204` | 删除评论 |
| 天气（和风代理） | `GET /api/weather/status` | 公开 | `200` | 查询和风天气接入状态（不返回 API Key） |
| 天气（和风代理） | `GET /api/weather/cities` | 公开（60次/分限流） | `200` | 按关键词检索城市与 `locationId` |
| 天气（和风代理） | `GET /api/weather` | 公开（60次/分限流） | `200` | 聚合实时天气、逐小时与 7 日预报（支持 10 分钟缓存与 `refresh=1`） |

## 3. 核心业务流程与关键接口细节

### 3.1 邮箱验证码注册三步流

1. 进入页面调用 `GET /api/auth/session`，拿到初始 `csrf` 与匿名 Session Cookie。
2. 点击发送验证码调用 `POST /api/auth/register/code`（请求体仅 `{ "email": "..." }`），限流为单 IP 每小时 10 次、同邮箱间隔 60 秒且每小时最多 5 次；已注册邮箱也返回相同脱敏文案以防枚举。
3. 提交注册表单调用 `POST /api/auth/register`，请求体包含 `email`、`username`（2..40）、`password`（10..72 且 UTF-8 ≤ 72 字节）、`confirmPassword`、`verificationCode`（6 位数字字符串，保留前导零）。成功后返回 `201` 与 `{ user, csrf }`，前端立即更新新 `csrf`。

### 3.2 文章列表与详情的数据边界

- `GET /api/articles?q=&category=&page=1` 返回 `{ items, total, page, pageSize: 10 }`，`items` 元素为 `ArticleSummary`，刻意省略 `content` 减小首页传输体积。
- `GET /api/articles/:slug` 返回完整 `Article`（含 Markdown 正文 `content` 与当前 `version`）。

### 3.3 管理员编辑乐观锁（409 冲突约定）

- `PUT /api/articles/:id` 路径参数使用文章 **UUID**（区别于详情接口的 `slug`），请求体除文章表单外必须附带读取时的 `version`。
- 后端以原子条件 `WHERE id = :id AND version = :version` 执行更新并将 `version + 1`。
- 若返回 `409`，说明期间已有其他人修改或删除该文章；前端必须保留管理员当前编辑框里的草稿内容并提示重新加载比对，**不可自动重试覆盖**。

### 3.4 评论列表与发表响应差异

- `GET /api/articles/:id/comments?page=1` 每页固定 30 条，会关联查询作者昵称（已注销用户回退为 `"已注销用户"`）。
- `POST /api/articles/:id/comments` 保存成功后直接返回 `CommentEntity`（不含 `username`），前端发表成功后建议重新拉取评论列表。
- `DELETE /api/comments/:id` 仅允许评论作者本人或管理员执行，成功后返回 `204 No Content`（无响应体，请勿调用 `res.json()`）。

## 4. 常见错误码排查指南

| 状态码 | 常见原因 | 排查与处理建议 |
| --- | --- | --- |
| `400` | Zod 参数/请求体校验失败、验证码错误或过期、两次密码不一致 | 读取响应体中的 `message` 与 `details` 数组提示对应字段 |
| `401` | 未登录或邮箱密码错误 | 跳转登录界面或提示凭据有误 |
| `403` | `Origin` 不匹配、`X-CSRF-Token` 过期/缺失、或普通用户访问管理接口/删除他人评论 | 结合 `message` 区分刷新 Session 令牌还是权限不足 |
| `404` | 文章/评论/路由不存在 | 提示资源已删除或核对路径参数（slug vs UUID） |
| `409` | 邮箱或文章 `slug` 唯一键冲突，或 `PUT` 更新 `version` 过期 | 注册引导登录；编辑文章保留草稿并提示重新加载 |
| `429` | 触发认证、发码或评论限流 | 展示倒计时并降低请求频率 |
| `503` | SMTP 邮件服务未配置或投递异常 | 检查 `.env` 中 SMTP 配置与后端日志 |
