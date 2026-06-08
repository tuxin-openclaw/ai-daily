import { defaultCategories, sourceConfigs, type SourceConfig } from "@ai-daily/shared";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const defaultPath = "../../data/ai-daily.sqlite";

export function getDatabasePath() {
  return resolve(process.cwd(), process.env.DATABASE_PATH || defaultPath);
}

function parseJsonArray(value: unknown): string[] {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function legacySourceToGeneric(row: Record<string, unknown>): Pick<
  SourceConfig,
  "kind" | "url" | "config" | "mapping" | "pipeline" | "filters" | "tags"
> {
  const id = String(row.id);
  const defaultSource = sourceConfigs.find((source) => source.id === id);
  if (defaultSource) {
    return {
      kind: defaultSource.kind,
      url: defaultSource.url,
      config: defaultSource.config,
      mapping: defaultSource.mapping,
      pipeline: defaultSource.pipeline,
      filters: defaultSource.filters,
      tags: defaultSource.tags
    };
  }

  const kind = String(row.kind);
  const url = row.url ? String(row.url) : "";
  const keywords = parseJsonArray(row.keywords);

  if (kind === "hackernews") {
    return {
      kind: "json",
      url: "https://hacker-news.firebaseio.com/v0/topstories.json",
      config: { url: "https://hacker-news.firebaseio.com/v0/topstories.json" },
      pipeline: [
        { type: "take", count: 80 },
        { type: "fetchEach", urlTemplate: "https://hacker-news.firebaseio.com/v0/item/{{value}}.json" }
      ],
      mapping: {
        list: "$value",
        title: "title",
        url: "url",
        summary: "$template:HN {{score}} points, {{descendants}} comments",
        publishedAt: "$unix:time"
      },
      filters: { includeKeywords: keywords },
      tags: keywords
    };
  }

  if (kind === "arxiv") {
    const categories = keywords.length ? keywords : ["cs.AI", "cs.LG"];
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=${categories
      .map((category) => `cat:${category}`)
      .join("+OR+")}&sortBy=submittedDate&sortOrder=descending&max_results=20`;
    return {
      kind: "feed",
      url: arxivUrl,
      config: { url: arxivUrl },
      mapping: {
        list: "items",
        title: "title",
        url: "link",
        summary: "content",
        publishedAt: "isoDate"
      },
      tags: ["paper", "research"]
    };
  }

  return {
    kind: "feed",
    url,
    config: { url },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: kind === "arxiv" ? "content" : "contentSnippet",
      publishedAt: "isoDate"
    },
    tags: keywords
  };
}

function hasColumn(db: DatabaseSync, table: string, column: string) {
  const rows = db.prepare(`pragma table_info(${table})`).all() as { name: string }[];
  return rows.some((row) => row.name === column);
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  if (!hasColumn(db, table, column)) {
    db.exec(`alter table ${table} add column ${column} ${definition}`);
  }
}

export function openDatabase() {
  const databasePath = getDatabasePath();
  mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec("pragma journal_mode = WAL");
  db.exec("pragma foreign_keys = ON");
  db.exec(`
    create table if not exists articles (
      id text primary key,
      title text not null,
      summary text not null,
      url text not null,
      canonical_url text not null unique,
      source_id text not null,
      source_name text not null,
      category text not null,
      published_at text not null,
      score integer not null default 0,
      tags text not null default '[]',
      created_at text not null default current_timestamp,
      updated_at text not null default current_timestamp
    );

    create index if not exists idx_articles_published_at on articles(published_at desc);
    create index if not exists idx_articles_category on articles(category);
    create index if not exists idx_articles_source on articles(source_id);

    create table if not exists fetch_runs (
      id integer primary key autoincrement,
      source_id text not null,
      status text not null,
      message text,
      fetched_count integer not null default 0,
      created_at text not null default current_timestamp
    );

    create table if not exists sources (
      id text primary key,
      name text not null,
      kind text not null,
      url text,
      category text not null,
      enabled integer not null default 1,
      keywords text not null default '[]',
      config text not null default '{}',
      mapping text not null default '{}',
      pipeline text not null default '[]',
      filters text not null default '{}',
      scoring text not null default '{}',
      tags text not null default '[]',
      created_at text not null default current_timestamp,
      updated_at text not null default current_timestamp
    );

    create table if not exists categories (
      id text primary key,
      label text not null,
      enabled integer not null default 1,
      display_order integer not null default 0,
      created_at text not null default current_timestamp,
      updated_at text not null default current_timestamp
    );

  `);
  ensureColumn(db, "sources", "config", "text not null default '{}'");
  ensureColumn(db, "sources", "mapping", "text not null default '{}'");
  ensureColumn(db, "sources", "pipeline", "text not null default '[]'");
  ensureColumn(db, "sources", "filters", "text not null default '{}'");
  ensureColumn(db, "sources", "scoring", "text not null default '{}'");
  ensureColumn(db, "sources", "tags", "text not null default '[]'");

  const seedSource = db.prepare(`
    insert into sources (id, name, kind, url, category, enabled, keywords, config, mapping, pipeline, filters, scoring, tags)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    on conflict(id) do nothing
  `);

  for (const source of sourceConfigs) {
    seedSource.run(
      source.id,
      source.name,
      source.kind,
      source.url || null,
      source.category,
      source.enabled ? 1 : 0,
      JSON.stringify(source.keywords || []),
      JSON.stringify(source.config),
      JSON.stringify(source.mapping),
      JSON.stringify(source.pipeline || []),
      JSON.stringify(source.filters || {}),
      JSON.stringify(source.scoring || {}),
      JSON.stringify(source.tags || source.keywords || [])
    );
  }

  const updateSource = db.prepare(`
    update sources set
      kind = @kind,
      url = @url,
      config = @config,
      mapping = @mapping,
      pipeline = @pipeline,
      filters = @filters,
      tags = @tags,
      updated_at = current_timestamp
    where id = @id
  `);
  const rows = db.prepare("select * from sources").all() as Record<string, unknown>[];
  for (const row of rows) {
    const kind = String(row.kind);
    const mapping = String(row.mapping || "{}");
    if (!supportedGenericKinds.has(kind) || mapping === "{}") {
      const migrated = legacySourceToGeneric(row);
      updateSource.run({
        id: String(row.id),
        kind: migrated.kind,
        url: migrated.url || null,
        config: JSON.stringify(migrated.config),
        mapping: JSON.stringify(migrated.mapping),
        pipeline: JSON.stringify(migrated.pipeline || []),
        filters: JSON.stringify(migrated.filters || {}),
        tags: JSON.stringify(migrated.tags || parseJsonArray(row.keywords))
      });
    }
  }

  const seedCategory = db.prepare(`
    insert into categories (id, label, enabled, display_order)
    values (?, ?, ?, ?)
    on conflict(id) do nothing
  `);

  for (const category of defaultCategories) {
    seedCategory.run(
      category.id,
      category.label,
      category.enabled ? 1 : 0,
      category.displayOrder
    );
  }

  return db;
}

const supportedGenericKinds = new Set(["feed", "json", "html"]);
