import cors from "@fastify/cors";
import {
  sourceKindLabels,
  supportedSourceKinds,
  type SourceConfig
} from "@ai-daily/shared";
import Fastify from "fastify";
import type { FastifyRequest } from "fastify";
import { spawn } from "node:child_process";
import { z } from "zod";
import { openDatabase } from "./db.js";
import { loadEnv } from "./env.js";
import { articleRowToArticle, configRowToOption, sourceRowToSource } from "./rows.js";
import {
  articleQuerySchema,
  configOptionPatchSchema,
  configOptionPayloadSchema,
  sourcePatchSchema,
  sourcePayloadSchema
} from "./schemas.js";

loadEnv();
const app = Fastify({ logger: true });
const db = openDatabase();
let collectProcessRunning = false;

app.removeContentTypeParser("application/json");
app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, done) => {
  const rawBody = body.toString();
  if (rawBody === "") {
    done(null, undefined);
    return;
  }

  try {
    done(null, JSON.parse(rawBody));
  } catch (error) {
    done(error as Error, undefined);
  }
});

const defaultCorsOrigins = [
  "http://localhost:10086",
  "http://127.0.0.1:10086",
  "http://localhost:10087",
  "http://127.0.0.1:10087"
];

function parseCsv(value = "") {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const corsOrigins = new Set(parseCsv(process.env.API_CORS_ORIGINS).concat(defaultCorsOrigins));

await app.register(cors, {
  origin(origin, callback) {
    if (!origin || corsOrigins.has(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error("Origin is not allowed"), false);
  }
});

function loadCategories(includeDisabled = false) {
  const where = includeDisabled ? "" : "where enabled = 1";
  return (db
    .prepare(`select * from categories ${where} order by display_order asc, id asc`)
    .all() as Record<string, unknown>[]).map(configRowToOption);
}

function categoryLabelMap(includeDisabled = false) {
  return Object.fromEntries([
    ["all", "全部"],
    ...loadCategories(includeDisabled).map((category) => [category.id, category.label])
  ]);
}

function categoryExists(id: string) {
  return Boolean(db.prepare("select 1 from categories where id = ?").get(id));
}

function requireAdmin(request: FastifyRequest) {
  const configuredToken = process.env.COLLECT_ADMIN_TOKEN;
  const providedToken = request.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (configuredToken) {
    return providedToken === configuredToken;
  }

  return process.env.ALLOW_UNAUTHENTICATED_ADMIN === "true" && process.env.NODE_ENV !== "production";
}

app.get("/api/health", async () => ({
  ok: true,
  service: "ai-daily-api"
}));

app.get("/api/sources", async () => ({
  items: (db
    .prepare("select * from sources order by enabled desc, category asc, name asc")
    .all() as Record<string, unknown>[]).map(sourceRowToSource)
}));

app.get("/api/config", async () => ({
  categories: loadCategories(),
  sourceKinds: supportedSourceKinds.map((id) => ({
    id,
    label: sourceKindLabels[id],
    enabled: true,
    displayOrder: 0
  })),
  categoryLabels: categoryLabelMap(),
  sourceKindLabels
}));

app.get("/api/articles", async (request) => {
  const query = articleQuerySchema.parse(request.query);
  const where: string[] = [];
  const params: Record<string, string | number> = {};

  if (query.category && query.category !== "all") {
    where.push("category = @category");
    params.category = query.category;
  }

  if (query.sourceId) {
    where.push("source_id = @sourceId");
    params.sourceId = query.sourceId;
  }

  if (query.q) {
    where.push("(title like @keyword or summary like @keyword or source_name like @keyword)");
    params.keyword = `%${query.q}%`;
  }

  const whereSql = where.length ? `where ${where.join(" and ")}` : "";
  const offset = (query.page - 1) * query.pageSize;
  const rows = db
    .prepare(
      `select * from articles ${whereSql} order by datetime(published_at) desc, score desc limit @limit offset @offset`
    )
    .all({ ...params, limit: query.pageSize, offset }) as Record<string, unknown>[];
  const total = db
    .prepare(`select count(*) as total from articles ${whereSql}`)
    .get(params) as { total: number };

  return {
    items: rows.map(articleRowToArticle),
    page: query.page,
    pageSize: query.pageSize,
    total: total.total,
    categories: categoryLabelMap()
  };
});

app.get("/api/articles/:id", async (request, reply) => {
  const params = z.object({ id: z.string() }).parse(request.params);
  const row = db.prepare("select * from articles where id = ?").get(params.id) as
    | Record<string, unknown>
    | undefined;

  if (!row) {
    return reply.code(404).send({ message: "Article not found" });
  }

  return articleRowToArticle(row);
});

app.get("/api/admin/sources", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const rows = db
    .prepare(
      `
        select
          s.*,
          count(a.id) as article_count,
          (
            select fr.status
            from fetch_runs fr
            where fr.source_id = s.id
            order by datetime(fr.created_at) desc
            limit 1
          ) as last_status,
          (
            select fr.created_at
            from fetch_runs fr
            where fr.source_id = s.id
            order by datetime(fr.created_at) desc
            limit 1
          ) as last_fetched_at
        from sources s
        left join articles a on a.source_id = s.id
        group by s.id
        order by s.enabled desc, s.category asc, s.name asc
      `
    )
    .all() as Record<string, unknown>[];

  return {
    items: rows.map((row) => ({
      ...sourceRowToSource(row),
      articleCount: Number(row.article_count || 0),
      lastStatus: row.last_status ? String(row.last_status) : null,
      lastFetchedAt: row.last_fetched_at ? String(row.last_fetched_at) : null
    })),
    categories: categoryLabelMap(true),
    kinds: sourceKindLabels
  };
});

app.get("/api/admin/config", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  return {
    categories: loadCategories(true),
    sourceKinds: supportedSourceKinds.map((id) => ({
      id,
      label: sourceKindLabels[id],
      enabled: true,
      displayOrder: 0
    }))
  };
});

app.post("/api/admin/categories", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const payload = configOptionPayloadSchema.parse(request.body);
  db.prepare(
    `
      insert into categories (id, label, enabled, display_order)
      values (@id, @label, @enabled, @displayOrder)
    `
  ).run({
    ...payload,
    enabled: payload.enabled ? 1 : 0
  });

  return reply.code(201).send({ ok: true });
});

app.patch("/api/admin/categories/:id", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const params = z.object({ id: z.string() }).parse(request.params);
  const payload = configOptionPatchSchema.parse(request.body);
  const existing = db.prepare("select * from categories where id = ?").get(params.id);

  if (!existing) {
    return reply.code(404).send({ message: "Category not found" });
  }

  const current = configRowToOption(existing as Record<string, unknown>);
  const next = { ...current, ...payload };
  db.prepare(
    `
      update categories set
        label = @label,
        enabled = @enabled,
        display_order = @displayOrder,
        updated_at = current_timestamp
      where id = @id
    `
  ).run({
    id: params.id,
    label: next.label,
    enabled: next.enabled ? 1 : 0,
    displayOrder: next.displayOrder
  });

  return { ok: true };
});

app.delete("/api/admin/categories/:id", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const params = z.object({ id: z.string() }).parse(request.params);
  const used = db
    .prepare("select count(*) as total from sources where category = ?")
    .get(params.id) as { total: number };

  if (used.total > 0) {
    return reply.code(409).send({ message: "Category is used by sources" });
  }

  db.prepare("delete from categories where id = ?").run(params.id);
  return { ok: true };
});

app.post("/api/admin/sources", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const payload = sourcePayloadSchema.parse(request.body);
  if (!categoryExists(payload.category)) {
    return reply.code(400).send({ message: "Category does not exist" });
  }

  db.prepare(
    `
      insert into sources (
        id, name, kind, url, category, enabled, keywords,
        config, mapping, pipeline, filters, scoring, tags
      )
      values (
        @id, @name, @kind, @url, @category, @enabled, @keywords,
        @config, @mapping, @pipeline, @filters, @scoring, @tags
      )
    `
  ).run({
    ...payload,
    url: payload.url || payload.config.url || null,
    enabled: payload.enabled ? 1 : 0,
    keywords: JSON.stringify(payload.keywords),
    config: JSON.stringify(payload.config),
    mapping: JSON.stringify(payload.mapping),
    pipeline: JSON.stringify(payload.pipeline),
    filters: JSON.stringify(payload.filters),
    scoring: JSON.stringify(payload.scoring),
    tags: JSON.stringify(payload.tags)
  });

  return reply.code(201).send({ ok: true });
});

app.patch("/api/admin/sources/:id", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const params = z.object({ id: z.string() }).parse(request.params);
  const payload = sourcePatchSchema.parse(request.body);
  const existing = db.prepare("select * from sources where id = ?").get(params.id);

  if (!existing) {
    return reply.code(404).send({ message: "Source not found" });
  }

  if (payload.category && !categoryExists(payload.category)) {
    return reply.code(400).send({ message: "Category does not exist" });
  }

  const current = sourceRowToSource(existing as Record<string, unknown>);
  const next: SourceConfig = {
    ...current,
    ...payload,
    url: payload.url === "" ? payload.config?.url : payload.url ?? payload.config?.url ?? current.url,
    keywords: payload.keywords ?? current.keywords,
    config: payload.config ?? current.config,
    mapping: payload.mapping ?? current.mapping,
    pipeline: payload.pipeline ?? current.pipeline,
    filters: payload.filters ?? current.filters,
    scoring: payload.scoring ?? current.scoring,
    tags: payload.tags ?? current.tags
  };

  db.prepare(
    `
      update sources set
        name = @name,
        kind = @kind,
        url = @url,
        category = @category,
        enabled = @enabled,
        keywords = @keywords,
        config = @config,
        mapping = @mapping,
        pipeline = @pipeline,
        filters = @filters,
        scoring = @scoring,
        tags = @tags,
        updated_at = current_timestamp
      where id = @id
    `
  ).run({
    id: params.id,
    name: next.name,
    kind: next.kind,
    url: next.url || null,
    category: next.category,
    enabled: next.enabled ? 1 : 0,
    keywords: JSON.stringify(next.keywords || []),
    config: JSON.stringify(next.config),
    mapping: JSON.stringify(next.mapping),
    pipeline: JSON.stringify(next.pipeline || []),
    filters: JSON.stringify(next.filters || {}),
    scoring: JSON.stringify(next.scoring || {}),
    tags: JSON.stringify(next.tags || [])
  });

  return { ok: true };
});

app.delete("/api/admin/sources/:id", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  const params = z.object({ id: z.string() }).parse(request.params);
  db.prepare("delete from sources where id = ?").run(params.id);
  return { ok: true };
});

app.post("/api/admin/collect", async (request, reply) => {
  if (!requireAdmin(request)) {
    return reply.code(401).send({ message: "Unauthorized" });
  }

  if (collectProcessRunning) {
    return reply.code(409).send({ message: "Collection is already running" });
  }

  collectProcessRunning = true;
  const child = spawn("pnpm", ["--filter", "@ai-daily/collector", "collect"], {
    cwd: new URL("../../..", import.meta.url),
    stdio: "ignore"
  });

  child.once("error", (error) => {
    collectProcessRunning = false;
    request.log.error({ error }, "failed to start collection");
  });
  child.once("exit", () => {
    collectProcessRunning = false;
  });

  return { ok: true, message: "Collection started" };
});

const port = Number(process.env.API_PORT || 8787);
await app.listen({ port, host: "0.0.0.0" });
