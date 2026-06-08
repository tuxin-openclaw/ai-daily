import type { ConfigOption } from "@ai-daily/shared";
import type { AdminSource, SourceForm } from "./types";

export const manageCategoryOption = "__manage_categories__";

export const emptyForm: SourceForm = {
  id: "",
  name: "",
  kind: "feed",
  url: "",
  category: "industry",
  enabled: true,
  keywords: "",
  config: JSON.stringify({ url: "" }, null, 2),
  mapping: JSON.stringify(
    {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    null,
    2
  ),
  pipeline: JSON.stringify([], null, 2),
  filters: JSON.stringify({}, null, 2),
  scoring: JSON.stringify({}, null, 2),
  tags: ""
};

export const emptyCategoryForm: ConfigOption = {
  id: "",
  label: "",
  enabled: true,
  displayOrder: 100
};

export function toForm(source: AdminSource): SourceForm {
  return {
    id: source.id,
    name: source.name,
    kind: source.kind,
    url: source.url || "",
    category: source.category,
    enabled: source.enabled,
    keywords: (source.keywords || []).join(", "),
    config: JSON.stringify(source.config || { url: source.url || "" }, null, 2),
    mapping: JSON.stringify(source.mapping || {}, null, 2),
    pipeline: JSON.stringify(source.pipeline || [], null, 2),
    filters: JSON.stringify(source.filters || {}, null, 2),
    scoring: JSON.stringify(source.scoring || {}, null, 2),
    tags: (source.tags || []).join(", ")
  };
}

function parseJsonField<T>(value: string, fieldName: string): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    throw new Error(`${fieldName} 必须是合法 JSON`);
  }
}

function parseCsv(value = "") {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function toPayload(form: SourceForm) {
  const config = parseJsonField<Record<string, unknown>>(form.config, "抓取配置");
  const mapping = parseJsonField<Record<string, unknown>>(form.mapping, "字段映射");
  const pipeline = parseJsonField<unknown[]>(form.pipeline, "流水线");
  const filters = parseJsonField<Record<string, unknown>>(form.filters, "过滤规则");
  const scoring = parseJsonField<Record<string, unknown>>(form.scoring, "打分规则");
  const url = form.url.trim() || (typeof config.url === "string" ? config.url : "");

  return {
    id: form.id.trim(),
    name: form.name.trim(),
    kind: form.kind,
    url,
    category: form.category,
    enabled: form.enabled,
    keywords: parseCsv(form.keywords),
    config: {
      ...config,
      url
    },
    mapping,
    pipeline,
    filters,
    scoring,
    tags: parseCsv(form.tags)
  };
}
