# AI Daily Agent Guidelines

本文件约束 AI 在本仓库内生成、修改和验证代码的方式。除非用户明确要求，否则优先遵守这里的项目规范。

## 项目结构

- 使用 `pnpm` workspaces + Turborepo 管理 monorepo。
- `apps/web`：Taro + React 的 H5 页面，并保留小程序构建目标。
- `apps/admin`：Vite + React 管理后台。
- `apps/api`：Fastify API，使用 Node 内置 `node:sqlite`。
- `apps/collector`：资讯采集器和定时 worker。
- `packages/shared`：共享类型、默认分类、默认订阅源和固定来源类型。

## 基本原则

- 改动要小而集中，避免顺手重构无关代码。
- 不要回滚用户已有改动；发现无关变更时保持原样。
- 文案优先用中文。
- 重新运行项目时如果端口已被占用，杀掉端口后重启，不要启动新端口。如果项目是热更新，则无需重启。

## 代码规范

- 编写代码时要有必要的注释，已有注释不能随意删改，除非代码已删除。
- 单文件不能过长，适当拆分组件。
- 前端样式优先使用变量，方便后续更换主题。主题支持各项目共享。

