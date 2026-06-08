import {
  scoreKeywords,
  type Article,
  type SourceConfig,
  type SourceFetchConfig,
  type SourceFilters,
  type SourceMapping,
  type SourcePipelineStep,
  type SourceScoring
} from "@ai-daily/shared";
import * as cheerio from "cheerio";
import { createHash } from "node:crypto";
import Parser from "rss-parser";
import { openDatabase } from "./db.js";
import { loadEnv } from "./env.js";

type RawArticle = Omit<Article, "id" | "score" | "tags">;
type HtmlElement = ReturnType<cheerio.CheerioAPI>[number];
type HtmlListItem = {
  kind: "htmlItem";
  $: cheerio.CheerioAPI;
  element: HtmlElement;
  baseUrl: string;
};

loadEnv();
const parser = new Parser({
  timeout: 15000,
  headers: {
    "user-agent": "ai-daily/0.1 (+generic collector)"
  }
});

const db = openDatabase();

function parseJsonArray<T = string>(value: unknown): T[] {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function parseJsonObject<T extends object>(value: unknown, fallback: T): T {
  try {
    const parsed = JSON.parse(String(value || "{}"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function sourceRowToSource(row: Record<string, unknown>): SourceConfig {
  return {
    id: String(row.id),
    name: String(row.name),
    kind: row.kind as SourceConfig["kind"],
    url: row.url ? String(row.url) : undefined,
    category: row.category as SourceConfig["category"],
    enabled: Boolean(Number(row.enabled)),
    keywords: parseJsonArray(row.keywords),
    config: parseJsonObject<SourceFetchConfig>(row.config, { url: row.url ? String(row.url) : "" }),
    mapping: parseJsonObject<SourceMapping>(row.mapping, {
      list: "items",
      title: "title",
      url: "link"
    }),
    pipeline: parseJsonArray<SourcePipelineStep>(row.pipeline),
    filters: parseJsonObject<SourceFilters>(row.filters, {}),
    scoring: parseJsonObject<SourceScoring>(row.scoring, {}),
    tags: parseJsonArray(row.tags)
  };
}

function loadSources() {
  return (db
    .prepare("select * from sources where enabled = 1 order by category asc, name asc")
    .all() as Record<string, unknown>[]).map(sourceRowToSource);
}

function stripHtml(value = "") {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUrl(url: string, baseUrl?: string) {
  try {
    const parsed = new URL(url, baseUrl);
    parsed.hash = "";
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return url.trim();
  }
}

function hashId(value: string) {
  return createHash("sha1").update(value).digest("hex");
}

function getByPath(value: unknown, path: string): unknown {
  if (path === "$value") return value;
  return path.split(".").reduce<unknown>((current, key) => {
    if (current && typeof current === "object" && key in current) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, value);
}

function renderTemplate(template: string, value: unknown) {
  return template.replace(/{{\s*([\w.]+|value)\s*}}/g, (_, key: string) => {
    const next = key === "value" ? value : getByPath(value, key);
    return next === undefined || next === null ? "" : String(next);
  });
}

async function fetchJson<T>(config: SourceFetchConfig): Promise<T> {
  const response = await fetch(config.url, {
    method: config.method || "GET",
    headers: config.headers,
    body: config.body,
    signal: AbortSignal.timeout(config.timeoutMs || 15000)
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${config.url}`);
  }
  return (await response.json()) as T;
}

async function fetchRaw(source: SourceConfig): Promise<unknown> {
  if (!source.config.url) {
    throw new Error("Source config.url is required");
  }

  if (source.kind === "feed") {
    return parser.parseURL(source.config.url);
  }

  if (source.kind === "json") {
    return fetchJson(source.config);
  }

  if (source.kind === "html") {
    const response = await fetch(source.config.url, {
      method: source.config.method || "GET",
      headers: source.config.headers,
      body: source.config.body,
      signal: AbortSignal.timeout(source.config.timeoutMs || 15000)
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${source.config.url}`);
    }
    return {
      kind: "htmlDocument",
      $: cheerio.load(await response.text()),
      baseUrl: source.config.url
    };
  }

  throw new Error(`Unsupported source kind: ${source.kind}`);
}

async function applyPipeline(raw: unknown, pipeline: SourcePipelineStep[] = []) {
  let current = raw;
  for (const step of pipeline) {
    if (step.type === "take") {
      current = Array.isArray(current) ? current.slice(0, step.count) : [];
      continue;
    }

    if (step.type === "fetchEach") {
      const values = Array.isArray(current) ? current : [];
      const results = await Promise.allSettled(
        values.map(async (value) => {
          const url = renderTemplate(step.urlTemplate, value);
          const response = await fetch(url, {
            signal: AbortSignal.timeout(step.timeoutMs || 10000)
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status} for ${url}`);
          }
          return response.json();
        })
      );
      current = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    }
  }
  return current;
}

function pickList(raw: unknown, mapping: SourceMapping): unknown[] {
  if (
    raw &&
    typeof raw === "object" &&
    "kind" in raw &&
    (raw as { kind: string }).kind === "htmlDocument"
  ) {
    const html = raw as unknown as { $: cheerio.CheerioAPI; baseUrl: string };
    return html.$(mapping.list)
      .toArray()
      .map((element): HtmlListItem => ({
        kind: "htmlItem",
        $: html.$,
        element,
        baseUrl: html.baseUrl
      }));
  }

  if (mapping.list === "$value") {
    return Array.isArray(raw) ? raw : [];
  }

  const list = getByPath(raw, mapping.list);
  return Array.isArray(list) ? list : [];
}

function isHtmlListItem(value: unknown): value is HtmlListItem {
  return Boolean(
    value &&
      typeof value === "object" &&
      "kind" in value &&
      (value as { kind: string }).kind === "htmlItem"
  );
}

function pickHtml(item: HtmlListItem, rule: string) {
  const [selectorPart, accessorPart] = rule.includes(" ")
    ? [rule.slice(0, rule.lastIndexOf(" ")), rule.slice(rule.lastIndexOf(" ") + 1)]
    : ["$root", rule];
  const target = selectorPart === "$root" ? item.$(item.element) : item.$(item.element).find(selectorPart);
  const accessor = accessorPart || "text";

  if (accessor === "text") return target.first().text();
  if (accessor === "html") return target.first().html() || "";
  if (accessor.startsWith("@")) return target.first().attr(accessor.slice(1)) || "";
  return target.first().attr(accessor) || "";
}

function pickValue(item: unknown, rule: string | undefined): unknown {
  if (!rule) return "";
  if (rule.startsWith("$template:")) {
    return renderTemplate(rule.slice("$template:".length), item);
  }
  if (rule.startsWith("$unix:")) {
    const raw = getByPath(item, rule.slice("$unix:".length));
    return typeof raw === "number" ? new Date(raw * 1000).toISOString() : raw;
  }
  if (isHtmlListItem(item)) {
    return pickHtml(item, rule);
  }
  return getByPath(item, rule);
}

function toArticle(item: unknown, source: SourceConfig): RawArticle {
  const title = stripHtml(String(pickValue(item, source.mapping.title) || "Untitled"));
  const rawUrl = String(pickValue(item, source.mapping.url) || "");
  const canonicalRaw = String(pickValue(item, source.mapping.canonicalUrl) || rawUrl);
  const baseUrl = isHtmlListItem(item) ? item.baseUrl : source.config.url;
  const publishedAtRaw = pickValue(item, source.mapping.publishedAt);
  const summary = stripHtml(String(pickValue(item, source.mapping.summary) || "")).slice(0, 320);
  const publishedAt = publishedAtRaw
    ? new Date(String(publishedAtRaw)).toISOString()
    : new Date().toISOString();

  return {
    title,
    summary,
    url: normalizeUrl(rawUrl, baseUrl),
    canonicalUrl: normalizeUrl(canonicalRaw, baseUrl),
    sourceId: source.id,
    sourceName: source.name,
    category: source.category,
    publishedAt
  };
}

function containsAny(text: string, keywords: string[]) {
  const lower = text.toLowerCase();
  return keywords.some((keyword) => lower.includes(keyword.toLowerCase()));
}

function shouldKeepArticle(article: RawArticle, filters: SourceFilters = {}) {
  if (!article.title || !article.url) return false;
  const text = `${article.title} ${article.summary} ${article.url}`;
  if (filters.includeKeywords?.length && !containsAny(text, filters.includeKeywords)) {
    return false;
  }
  if (filters.excludeKeywords?.length && containsAny(text, filters.excludeKeywords)) {
    return false;
  }
  return true;
}

function inferTags(article: RawArticle, source: SourceConfig) {
  const haystack = `${article.title} ${article.summary}`.toLowerCase();
  const tags = new Set<string>();
  for (const tag of source.tags || []) {
    if (!source.filters?.includeKeywords?.length || haystack.includes(tag.toLowerCase())) {
      tags.add(tag);
    }
  }
  for (const keyword of [...(source.keywords || []), ...scoreKeywords]) {
    if (haystack.includes(keyword.toLowerCase())) {
      tags.add(keyword);
    }
  }
  return Array.from(tags).slice(0, 6);
}

function scoreArticle(article: RawArticle, tags: string[], source: SourceConfig) {
  const ageHours =
    (Date.now() - new Date(article.publishedAt).getTime()) / (1000 * 60 * 60);
  const recencyScore = Math.max(0, 30 - Math.floor(ageHours / 4));
  const keywordScore = tags.length * 8;
  const configuredBoost = source.scoring?.sourceBoost || 0;
  const keywordBoost = Object.entries(source.scoring?.keywordBoosts || {}).reduce((sum, [keyword, boost]) => {
    const text = `${article.title} ${article.summary}`.toLowerCase();
    return text.includes(keyword.toLowerCase()) ? sum + boost : sum;
  }, 0);
  const titleBoost = /launch|release|announce|open source|paper|model/i.test(article.title)
    ? 15
    : 0;
  return recencyScore + keywordScore + titleBoost + configuredBoost + keywordBoost;
}

function saveArticle(article: RawArticle, source: SourceConfig) {
  const tags = inferTags(article, source);
  const score = scoreArticle(article, tags, source);
  const id = hashId(article.canonicalUrl);

  db.prepare(`
    insert into articles (
      id, title, summary, url, canonical_url, source_id, source_name,
      category, published_at, score, tags, updated_at
    ) values (
      @id, @title, @summary, @url, @canonicalUrl, @sourceId, @sourceName,
      @category, @publishedAt, @score, @tags, current_timestamp
    )
    on conflict(canonical_url) do update set
      title = excluded.title,
      summary = excluded.summary,
      url = excluded.url,
      source_id = excluded.source_id,
      source_name = excluded.source_name,
      category = excluded.category,
      published_at = excluded.published_at,
      score = excluded.score,
      tags = excluded.tags,
      updated_at = current_timestamp
  `).run({
    id,
    title: article.title,
    summary: article.summary,
    url: article.url,
    canonicalUrl: article.canonicalUrl,
    sourceId: article.sourceId,
    sourceName: article.sourceName,
    category: article.category,
    publishedAt: article.publishedAt,
    score,
    tags: JSON.stringify(tags)
  });
}

function recordRun(sourceId: string, status: "success" | "failed", fetchedCount: number, message = "") {
  db.prepare(
    "insert into fetch_runs (source_id, status, fetched_count, message) values (?, ?, ?, ?)"
  ).run(sourceId, status, fetchedCount, message.slice(0, 500));
}

async function collectSource(source: SourceConfig) {
  if (!source.enabled) return 0;
  const raw = await fetchRaw(source);
  const piped = await applyPipeline(raw, source.pipeline);
  const articles = pickList(piped, source.mapping)
    .map((item) => toArticle(item, source))
    .filter((article) => shouldKeepArticle(article, source.filters))
    .slice(0, 25);

  for (const article of articles) {
    saveArticle(article, source);
  }
  return articles.length;
}

export async function collectAll() {
  let total = 0;
  for (const source of loadSources()) {
    try {
      const count = await collectSource(source);
      total += count;
      recordRun(source.id, "success", count);
      console.log(`[collect] ${source.name}: ${count}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      recordRun(source.id, "failed", 0, message);
      console.error(`[collect] ${source.name} failed: ${message}`);
    }
  }
  console.log(`[collect] done, ${total} fetched`);
}

await collectAll();
