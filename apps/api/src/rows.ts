import type {
  Article,
  ConfigOption,
  SourceConfig,
  SourceFetchConfig,
  SourceFilters,
  SourceMapping,
  SourcePipelineStep,
  SourceScoring
} from "@ai-daily/shared";

export function parseJsonArray(value: unknown): string[] {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.map(String) : [];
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

export const articleRowToArticle = (row: Record<string, unknown>): Article => ({
  id: String(row.id),
  title: String(row.title),
  summary: String(row.summary),
  url: String(row.url),
  canonicalUrl: String(row.canonical_url),
  sourceId: String(row.source_id),
  sourceName: String(row.source_name),
  category: row.category as Article["category"],
  publishedAt: String(row.published_at),
  score: Number(row.score),
  tags: parseJsonArray(row.tags)
});

export const sourceRowToSource = (row: Record<string, unknown>): SourceConfig => ({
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
  pipeline: parseJsonArrayOrObject<SourcePipelineStep>(row.pipeline),
  filters: parseJsonObject<SourceFilters>(row.filters, {}),
  scoring: parseJsonObject<SourceScoring>(row.scoring, {}),
  tags: parseJsonArray(row.tags)
});

function parseJsonArrayOrObject<T>(value: unknown): T[] {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const configRowToOption = (row: Record<string, unknown>): ConfigOption => ({
  id: String(row.id),
  label: String(row.label),
  enabled: Boolean(Number(row.enabled)),
  displayOrder: Number(row.display_order || 0)
});
