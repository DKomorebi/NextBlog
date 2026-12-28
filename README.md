# 滴墨 dimo · 全栈博客

Next.js + Express + TypeScript + Tailwind CSS + DaisyUI + PostgreSQL + TypeORM。样式参考 dink 的宣纸与墨青风格，业务参考 SSM_demo 的登录态和评论权限。

项目仓库：[DKomorebi/NextBlog](https://github.com/DKomorebi/NextBlog)。

## 已完成

- DaisyUI 文章卡片、Lucide 图标、可持久化的深浅主题与圆形展开过渡。
- Markdown 阅读器、代码高亮、表格、图片、Markdown 文件导入与编辑预览。
- 真实数据库文章增删改查、正文搜索、分类与分页。
- 注册时确认密码、邮箱验证码；登录、退出，PostgreSQL 持久化 Session。
- 只有管理员可以新增、修改、删除文章；普通用户注册无法选择管理员角色。
- 登录后评论，作者可删除自己的评论，管理员可删除任意评论。
- HttpOnly / SameSite Cookie、生产 Secure Cookie、CSRF 校验、密码哈希、请求限流与输入校验。
- 数据库迁移、示例导入、管理员授权、并发编辑版本检查。
- 宣纸墨青风格天气页 `/weather`：通过 Express 后端代理接入和风天气（QWeather v7），内置城市检索、实时指标、逐小时与 7 日温差预报、本地持久化历史查询记录、10 分钟缓存及未配 Key 时的离线演示模式。
- Tiptap v3 行内所见即所得 Markdown 编辑器、双主题 Mermaid 图表渲染器、全站 Tailwind CSS v4 平滑 `duration-300` 过渡与毛玻璃 Header / 文章卡片交互。

## 本机启动

本机独立数据库 fieldnotes 已创建，迁移已执行并导入六篇文章。连接配置在被 Git 忽略的 `.env` 中。

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

忘记密码入口位于登录页的 [忘记密码](http://localhost:3000/forgot-password)。重置验证码与注册验证码分开保存，验证通过后旧会话全部失效，请使用新密码登录。已有数据库也可直接执行 [server/password-reset.sql](server/password-reset.sql)（需已建 registration_codes）。

注册和重置邮件需要在 `.env` 配置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`，详见 [注册与邮箱验证](docs/07-注册与邮箱验证.md)。缺少配置时发送接口会明确报错，不会跳过邮箱验证。旧账号仍可正常登录。

访问 http://localhost:3000 。`pnpm dev` 强制使用开发模式，Next.js 将 /api 转发到本次启动的本机 Express。默认端口 4000，可用 API_PORT 指定。端口被占用时自动选择空闲端口，实际地址见启动日志。若要单独连接已有的 API_ORIGIN，请使用 `pnpm dev:web`。若 3000 已被之前的开发服务占用，先关闭自己启动的旧服务再运行。

首次在其他电脑配置时，先参考 `.env.example` 创建 `.env` 和数据库，再运行：

```powershell
pnpm db:migrate
pnpm db:seed
```

## 局域网登录排查

假设开发机地址是 `192.168.1.20`，将下面的示例 IP 换成实际地址。更新开发机的 `.env` 后重启 `pnpm dev`。

```dotenv
APP_ORIGIN=http://localhost:3000,http://192.168.1.20:3000
API_ORIGIN=http://127.0.0.1:4000
```

在项目目录另开终端，分别检查两个入口。

```powershell
pnpm check:session http://localhost:3000
pnpm check:session http://192.168.1.20:3000
```

自检只发送两次匿名会话请求。两次检查都通过但 Edge 仍登录失败时，在 Edge 的网络面板查看连续两次 `/api/auth/session` 请求。检查首次响应是否设置了 `dimo.sid`，下次请求是否带回它，以及浏览器给出的阻止原因。不要分享 Cookie 值、请求头截图或令牌。生产服务使用 HTTPS，检查代理是否正确传递协议。

## 成为管理员

先在网页注册自己的账号，然后在项目终端执行：

```powershell
pnpm admin 你的注册邮箱
```

刷新页面，进入“管理”。没有默认管理员账号或公开的管理员密码。

## 检查与生产构建

```powershell
pnpm typecheck
pnpm test:api
pnpm build
```

接口测试使用随机命名的独立测试数据库，运行账号需有创建数据库权限。生产构建目录为 `.next-fullstack`。生产启动用 `pnpm start`，需要 HTTPS 和正确的反向代理配置，详见下方文档。本地 HTTP 学习使用 `pnpm dev`。

## 文档

- **[培训成果与学习状态汇报 PPT（零代码领导汇报版）](docs/培训成果与学习状态汇报-领导汇报版.pptx)**：按“个人感受/总结 → 培训成果总览 → 问题/解决问题 → 必要能力学习情况（含日语） → 学习目标”五章节制作，内置项目实拍截图与每页口述备注。

- **[接口文档三种写法教程与契约归档](docs/api-docs/00-guide.md)**：包含 15 个接口完整 [OpenAPI JSON](docs/api-docs/openapi.json)、[教学版 YAML](docs/api-docs/openapi.yaml)、[Markdown 接口手册](docs/api-docs/markdown-api-handbook.md) 及 3 套本地可同源访问页面（启动 `pnpm dev` 后访问 `http://localhost:3000/api-docs/`）。

- **[和风天气接入与天气页面说明](docs/08-和风天气接入与页面说明.md)**：后端 BFF 代理、`.env` 专属 API Host / `X-QW-Api-Key` 配置、缓存与错误码映射及测试命令。

- **[从零到逐方法：22 篇详细教程](docs/from-zero/00-guide.md)**：搭建顺序、所有页面事件与方法、Express 语法、TypeORM、注册邮箱事务、DDD 边界和完整源码，以此作为最新主学习路线。

- [注册与邮箱验证](docs/07-注册与邮箱验证.md)：确认密码、React 事件、SMTP、验证码事务、配置与测试。

- [Express + TypeScript + DDD 教学与构建文档](docs/ddd/00-guide.md)：原模板、TypeORM 分层迁移及 node_modules 解释。

- [从零搭建的思路与具体步骤](docs/study-2026-11/2026-11-23-nextblog-build-roadmap.md)。

- [四组十二篇深入教学报告](docs/reports/00-guide.md)：React 与 Next.js、Express 与 TypeScript、TypeORM、数据库连接；含具体代码和练习答案。

- [全栈博客使用与教学](docs/05-全栈博客使用与教学.md)：文件说明、Cookie/Session、CSRF、权限矩阵、接口与部署。
- [浅色截图](docs/theme-light.png) / [深色截图](docs/theme-dark.png) / [手机截图](docs/theme-mobile-dark.png)。
- [完整系列教程与源码归档](https://github.com/DKomorebi/DKomorebi.github.io/tree/main/_posts)：全系列 15 篇均对应当前全栈版本，第十五篇提供项目结构与完整源码汇总。
- [全栈入门教学](docs/01-教学说明.md) / [后端业务](docs/02-后端接入路线.md) / [验收与排错](docs/03-验收与练习.md) / [项目结构与源码索引](docs/06-项目结构与源码索引.md)。

当前不包含密码找回、图片上传和嵌套回复。数据保存在 PostgreSQL 中，旧 out 目录不再是可部署的当前版本。
