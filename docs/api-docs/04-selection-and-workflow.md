# 接口文档实战选型与防过期工作流：把三种方法组合成工程闭环

学完三种写接口文档的方法之后，最容易产生的疑问不是“怎么写”，而是：**“我的项目到底该选哪一种？”**

结论其实很简单：**不要把三种方法当成非此即彼的对立选项。** 成熟工程里真正好用的接口文档体系，往往是按团队阶段选一个主力方案，再用另一种方案补齐短板。

## 1. 按项目场景快速选型

| 你的项目阶段 / 团队形态 | 推荐主力方案 | 辅助补充 | 原因 |
| --- | --- | --- | --- |
| **个人全栈 / 实习项目 / 毕业设计** | **方法二（Zod → OpenAPI + Scalar）** | 方法三（Markdown 写业务流程） | 一人兼顾前后端，减少手工维护两份字段的痛苦，同时用少量 Markdown 留存答辩与交接手册 |
| **前后端分工并行开发的小团队** | **方法一（Design-First YAML + Swagger/Redoc）** | 前端 Mock + 契约评审 | 先定接口再写代码，避免联调前一周才发现字段名和状态码对不上 |
| **对外开放 API / 交付给客户或测试归档** | **方法一（OpenAPI 3.0）+ 方法三（离线门户 / Docsify）** | Redoc 编译离线 HTML | 既给机器消费（生成 SDK、导入 Postman），又给人类提供带业务场景和错误排查的手册 |
| **历史老项目补文档（无 Zod / 无类型）** | **方法三（结构化 Markdown 模板）** | 逐步抽关键接口补 OpenAPI | 零侵入，先让团队有统一可查的契约，避免一上来大改源码造成阻力 |

## 2. 防止接口文档过期的 4 道工程防线

文档写得再漂亮，只要改代码时没人同步更新，三个月后就会变成“历史遗迹”。建议在仓库里建立 4 条轻量但硬核的防线：

1. **单一事实来源（减少手抄）**
   像 NextBlog 这样已经使用 TypeScript + Zod 的项目，把请求校验 Schema 抽到共享模块，同时喂给 Express 路由和 OpenAPI 生成器；能自动推导的字段和正则绝不手抄第二遍。
2. **契约静态校验进入 CI**
   在 GitHub Actions 或提交前钩子中校验 OpenAPI 文件语法和 `$ref` 完整性，防止合并无效规范：

```powershell
npx @apidevtools/swagger-parser validate public/openapi.json
```

3. **接口集成测试验证真实行为**
   静态校验器只管“文档长得合不合规”，不管“后端是不是真的按文档返回”。像我们在 [Jest 与 Supertest 实战教程](https://dimo.qwq6.xyz/2026/11/30/nextblog-jest-supertest/) 里做的那样，对关键契约（注册 `201` + 轮换 CSRF、普通用户建文 `403`、编辑旧版本 `409`、重复发码 `429`）写自动化断言，行为一旦偏离契约，测试立刻标红。
4. **Pull Request 勾选“文档同步项”**
   凡是修改路由路径、请求字段、状态码或权限规则的提交，在同一笔 commit / PR 中同步更新 OpenAPI 与业务流程 Markdown，做到代码与文档同生共死。

## 3. “组合拳”推荐落地目录结构

以 NextBlog 为例，把三种方法融合成清晰易维护的目录结构只需要这样摆放：

```text
project-root/
├── server/
│   ├── app.ts                  # Express 路由（消费 Zod Schema）
│   └── openapi-registry.ts     # 方法二：从 Zod 自动注册并导出 OpenAPI JSON
├── docs/
│   └── api/
│       ├── openapi.yaml        # 方法一：设计评审阶段的契约或导出快照
│       ├── workflows.md        # 方法三：登录注册时序、CSRF 轮换、409 冲突处理说明
│       └── portal.html         # 方法三：离线可打开的静态门户页
└── public/
    └── api-docs/               # 仅开发环境挂载的 Swagger UI / Redoc / Scalar 页面
```

这套结构既满足了**机器可读（OpenAPI JSON/YAML）**，又保留了**人类易读（Markdown 业务指南 + 离线门户页）**，任何新成员克隆仓库后 5 分钟就能看懂接口全貌并跑通联调。

## 4. 本系列归档索引与在线演示汇总

### 系列文章目录

- [总览：三种写接口文档的方法对比与导航](./00-guide.md)
- [方法一（契约优先）：手写 OpenAPI YAML 与自定义 Redoc / Swagger UI 页面](./01-design-first-openapi.md)
- [方法二（代码即文档）：Express + Zod 自动生成 OpenAPI 与 Scalar 现代文档页](./02-code-first-zod-scalar.md)
- [方法三（文档即代码）：结构化 Markdown 契约与零依赖交互式静态门户页](./03-docs-as-code-markdown.md)
- **本篇**：选型决策树与防过期工程闭环

### 配套演示页面与示例文件

- **演示页 1（Swagger UI / Redoc 双视图）**：[`../../public/api-docs/way1-openapi-ui.html`](../../public/api-docs/way1-openapi-ui.html)
- **演示页 2（Scalar 现代三栏文档页）**：[`../../public/api-docs/way2-code-first-scalar.html`](../../public/api-docs/way2-code-first-scalar.html)
- **演示页 3（零依赖静态文档门户）**：[`../../public/api-docs/way3-markdown-portal.html`](../../public/api-docs/way3-markdown-portal.html)
- **教学 YAML 契约**：[`./openapi.yaml`](./openapi.yaml)
- **完整 15 接口 JSON**：[`./openapi.json`](./openapi.json)

## 5. 给自己的 3 个动手检验题

读完不如亲手改一遍，推荐按顺序完成下面三个小任务来巩固掌握：

1. **练方法一**：把 `nextblog-sample-openapi.yaml` 下载到本地，照着 `PUT /articles/{articleKey}` 的格式，自己补全 `POST /articles/{id}/comments`（发表评论）和 `DELETE /comments/{id}`（返回 `204` 无响应体），然后运行 `npx @redocly/cli lint` 直到零报错。
2. **练方法二**：在自己的 Express + Zod 项目里挑 2 个接口接入 `@asteasolutions/zod-to-openapi`，刻意把某个字段的 `max(40)` 改成 `max(60)`，观察重启后 Scalar 页面里该字段的限制是否自动同步变化。
3. **练方法三**：下载 `way3-markdown-portal.html`，往 `API_DOCS` 数组里新增一条你正在开发的业务接口，断网后双击该 HTML 文件，确认搜索、方法筛选和一键复制 cURL 都能正常工作。

