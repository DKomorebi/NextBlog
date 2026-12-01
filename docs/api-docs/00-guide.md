# 三种写接口文档的方法（总览）：契约优先、代码驱动与 Markdown 文档门户

> 本地运行提示：在项目根目录执行 `pnpm dev` 后，直接访问 `http://localhost:3000/api-docs/` 即可打开全部 3 套同源接口文档演示页；完整纯 Markdown 接口清单见 [NextBlog 接口文档手册](./markdown-api-handbook.md)。

上一阶段我们已经讨论过[为什么要写接口文档](https://dimo.qwq6.xyz/2026/11/30/nextblog-why-api-documentation/)，并用手工编写 `openapi.json` 的方式完成了 [NextBlog 的 Swagger/OpenAPI 接入](https://dimo.qwq6.xyz/2026/11/30/nextblog-swagger-openapi/)。但在真实工程里，“写接口文档”并不是只有手写 JSON 这一条路。

很多团队写文档踩坑，并不是因为懒得写，而是**选错了与当前研发阶段不匹配的写作范式**：比如个人快速原型硬维护几千行手写规范导致迅速过期，或者多人并行联调却只发一份口头微信截图导致字段频繁扯皮。

本系列用同一套业务场景——**NextBlog 真实的认证会话（Session + CSRF）、邮箱验证码注册、文章分页检索、管理员乐观锁更新（409 冲突）与评论删除接口**——完整演示业界最主流的 **3 种接口文档写法**，并把每种写法对应的**前端展示页面完整代码**直接放进博客中，既可阅读源码，也能在浏览器里直接打开体验。

## 1. 三种主流写法的本质区别

判断一种接口文档方案好不好，先看它的**单一事实来源（Single Source of Truth）**放在哪里：

| 维度 | 方法一：契约优先（Design-First） | 方法二：代码即文档（Code-First） | 方法三：文档即代码（Docs-as-Code） |
| --- | --- | --- | --- |
| **核心写法** | 先手写独立的 OpenAPI 3.0 YAML/JSON 规范 | 在后端源码中复用 Zod Schema 或 JSDoc 注释自动生成 OpenAPI | 用结构化 Markdown 撰写场景化契约并随 Git 归档 |
| **单一事实来源** | 独立契约文件（`openapi.yaml`） | 后端代码与校验 Schema（`server/app.ts`） | 仓库中的 Markdown 文档目录 |
| **典型展示页面** | **Swagger UI / Redoc 双视图 HTML 页** | **Scalar API Reference 现代三栏文档页** | **零依赖静态文档门户 HTML 页 / Docsify** |
| **最擅长解决什么** | 写代码前先对齐约定、前后端并行 Mock、跨语言工具链集成 | 防止“改了代码忘了改文档”、减少重复抄写字段类型 | 讲清多步业务流（发码→注册→刷新 CSRF）、错误排查与知识库沉淀 |
| **主要短板** | 后端改实现时若不改 YAML，文档会与实现漂移 | 需先写后端结构；跨接口业务时序较难靠注释表达 | 缺少机器可读的强 Schema，不能直接生成 SDK 或自动校验响应结构 |
| **推荐适用场景** | 跨团队联调、对外开放 API、强评审项目 | TypeScript / Java / Go 等强校验后端的日常敏捷迭代 | 实习/课程项目、内部知识库、需要长期离线归档的教学文档 |

## 2. 本系列文章导航（按顺序归档）

为了方便查阅和按需实践，整个教程拆分为 5 篇独立文章，归档在同一分类路径 `开发/实习项目/博客系统/三种接口文档写法` 下：

1. **本篇（总览）**：对比三种范式的适用边界与演示入口。
2. [方法一（契约优先）：手写 OpenAPI YAML 与自定义 Redoc / Swagger UI 页面](./01-design-first-openapi.md)
   - 讲解为什么设计评审更适合手写 YAML、如何用 `$ref` 复用公共 Schema 与错误响应，并附上支持 **Swagger UI / Redoc 一键切换**且内置同源 CSRF 拦截器的完整页面代码。
3. [方法二（代码即文档）：Express + Zod 自动生成 OpenAPI 与 Scalar 现代文档页](./02-code-first-zod-scalar.md)
   - 对比 `swagger-jsdoc` 注释流与 `@asteasolutions/zod-to-openapi` Schema 驱动流，展示如何复用 NextBlog 现有的 Zod 校验规则自动产出文档，并附上基于 **Scalar** 的现代三栏交互页面代码。
4. [方法三（文档即代码）：结构化 Markdown 契约与零依赖交互式静态门户页](./03-docs-as-code-markdown.md)
   - 提供一套可直接复制的标准化 Markdown 接口文档模板，并给出**完全零外部依赖（离线双击即可打开）**的静态交互式门户 HTML 页面代码，以及 30 行接入 Docsify 的轻量方案。
5. [接口文档实战选型与防过期工作流：把三种方法组合成工程闭环](./04-selection-and-workflow.md)
   - 总结不同规模团队的选型决策树、如何把 Code-First + Markdown + CI 校验 + Supertest 组合成“不漂移”的工作流，以及配套实操练习。

## 3. 在线演示页面与配套文件直达

本系列不仅在正文里逐行拆解页面代码，还把 3 套可直接打开体验的 HTML 页面和 1 份教学 YAML 放进了静态博客资源目录中，点击即可预览：

- **方法一演示页（Swagger UI / Redoc 双视图）**：[打开 way1-openapi-ui.html](../../public/api-docs/way1-openapi-ui.html)（也可以加参数 [直接进入 Redoc 视图](../../public/api-docs/way1-openapi-ui.html)）
- **方法一 YAML 契约示例**：[查看 nextblog-sample-openapi.yaml](./openapi.yaml)
- **方法二演示页（Scalar 现代三栏文档页）**：[打开 way2-code-first-scalar.html](../../public/api-docs/way2-code-first-scalar.html)
- **方法三演示页（零依赖纯 HTML/CSS/JS 静态门户）**：[打开 way3-markdown-portal.html](../../public/api-docs/way3-markdown-portal.html)
- **完整 15 接口真实规范**：[查看 openapi.json](./openapi.json)

> 说明：方法一和方法二的演示页直接加载仓库中的真实 `openapi.json`，在静态博客里仅用于在线阅读与体验界面交互，不连接真实后端数据库；方法三的门户页不依赖任何外部 CDN，保存为单个 `.html` 文件后离线也能直接打开。

## 4. 建议的学习顺序

- 如果你刚接触接口文档，建议按 **01 → 02 → 03 → 04** 顺序通读，先打开 3 个演示页直观感受三种界面的差异，再回看正文里的源码拆解。
- 如果你正在把文档接入自己的 Express + TypeScript 项目，可以直接从[方法二](./02-code-first-zod-scalar.md)入手，再参考[方法四（选型与防过期工作流）](./04-selection-and-workflow.md)补上测试验证。
- 配套测试验收可结合前序文章 [Jest 与 Supertest 接口测试实战](https://dimo.qwq6.xyz/2026/11/30/nextblog-jest-supertest/) 一起阅读。

