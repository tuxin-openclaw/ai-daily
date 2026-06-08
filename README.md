# AI Daily

一个面向 AI 资讯聚合的 H5 MVP，包含本地友好的 API、采集器和订阅源管理后台。

## 技术栈

- Monorepo：pnpm workspaces + Turborepo
- H5：Taro + React + TypeScript
- 管理后台：Vite + React + TypeScript
- API：Fastify + Node 内置 SQLite
- 采集器：Node 定时采集 worker
- 存储：`data/ai-daily.sqlite`

## 应用结构

- `apps/web`：移动端优先的 H5，同时保留 Taro 微信小程序构建目标
- `apps/admin`：订阅源管理后台
- `apps/api`：文章查询 API 和手动采集触发接口
- `apps/collector`：RSS/API 采集器
- `packages/shared`：共享文章类型、分类和订阅源配置
- `packages/theme`：跨端共享主题变量

## 常用命令

```bash
pnpm install
pnpm collect
pnpm dev
```

本地地址：

- H5：http://localhost:10086
- 管理后台：http://localhost:10087
- API：http://localhost:8787

更多命令：

```bash
pnpm typecheck
pnpm build
pnpm --filter @ai-daily/web build:weapp
pnpm --filter @ai-daily/admin dev
pnpm --filter @ai-daily/api dev
pnpm --filter @ai-daily/web dev
pnpm --filter @ai-daily/collector dev
```

## API

- `GET /api/health`
- `GET /api/sources`
- `GET /api/config`
- `GET /api/articles?page=1&pageSize=20&category=all&q=agent`
- `GET /api/articles/:id`
- `GET /api/admin/config`
- `GET /api/admin/sources`
- `POST /api/admin/sources`
- `PATCH /api/admin/sources/:id`
- `DELETE /api/admin/sources/:id`
- `POST /api/admin/categories`
- `PATCH /api/admin/categories/:id`
- `DELETE /api/admin/categories/:id`
- `POST /api/admin/collect`

管理接口使用 `COLLECT_ADMIN_TOKEN` 鉴权。未配置 token 时默认不放行；如需本地无 token 调试，可设置 `ALLOW_UNAUTHENTICATED_ADMIN=true`，生产环境不要开启。

本地开发时，管理后台 dev server 会把 `/api` 代理到 `http://localhost:8787`，管理端 CRUD 请求可以保持同源。如果 API 运行在其他地址，可设置 `VITE_ADMIN_API_PROXY_TARGET`。

## 订阅源

默认免费订阅源和分类位于 `packages/shared/src/index.ts`，服务启动时会写入 SQLite。分类可在管理后台维护，订阅源类型由采集器适配器固定支持。

当前采集器支持：

- RSS/Atom feed
- arXiv API
- Hacker News API
- GitHub Release Atom feed

应用只保存标题、摘要、来源、发布时间、标签和原始链接。
