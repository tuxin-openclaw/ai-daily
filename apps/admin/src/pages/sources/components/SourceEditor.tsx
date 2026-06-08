import { sourceKindLabels, type ConfigOption, type SourceKind } from "@ai-daily/shared";
import { manageCategoryOption } from "../forms";
import type { SourceForm } from "../types";

type SourceEditorProps = {
  categories: ConfigOption[];
  editingId: string | null;
  form: SourceForm;
  onCategorySelect: (value: string) => void;
  onClear: () => void;
  onSave: () => void;
  setForm: (form: SourceForm) => void;
};

export function SourceEditor({
  categories,
  editingId,
  form,
  onCategorySelect,
  onClear,
  onSave,
  setForm
}: SourceEditorProps) {
  return (
    <form className="editor" onSubmit={(event) => event.preventDefault()}>
      <h2>{editingId ? "编辑订阅源" : "新增订阅源"}</h2>
      <label>
        ID
        <input
          value={form.id}
          disabled={Boolean(editingId)}
          placeholder="my-source"
          onChange={(event) => setForm({ ...form, id: event.target.value })}
        />
      </label>
      <label>
        名称
        <input
          value={form.name}
          placeholder="来源名称"
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </label>
      <div className="gridTwo">
        <label>
          类型
          <select
            value={form.kind}
            onChange={(event) => setForm({ ...form, kind: event.target.value as SourceKind })}
          >
            {Object.entries(sourceKindLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          分类
          <select value={form.category} onChange={(event) => onCategorySelect(event.target.value)}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.enabled ? category.label : `${category.label}（停用）`}
              </option>
            ))}
            <option value={manageCategoryOption}>管理分类…</option>
          </select>
        </label>
      </div>
      <label>
        URL
        <input
          value={form.url}
          placeholder="抓取入口 URL，会同步写入抓取配置 config.url"
          onChange={(event) => {
            const nextUrl = event.target.value;
            let nextConfig = form.config;
            try {
              nextConfig = JSON.stringify({ ...JSON.parse(form.config), url: nextUrl }, null, 2);
            } catch {
              nextConfig = form.config;
            }
            setForm({ ...form, url: nextUrl, config: nextConfig });
          }}
        />
      </label>
      <label>
        标签
        <textarea
          value={form.tags}
          placeholder="用英文逗号分隔，例如 llm, agent, inference"
          onChange={(event) => setForm({ ...form, tags: event.target.value })}
        />
      </label>
      <label>
        抓取配置 JSON
        <textarea
          className="codeInput"
          value={form.config}
          placeholder='例如 {"url":"https://example.com/feed.xml"}'
          onChange={(event) => setForm({ ...form, config: event.target.value })}
        />
      </label>
      <label>
        字段映射 JSON
        <textarea
          className="codeInput"
          value={form.mapping}
          placeholder='例如 {"list":"items","title":"title","url":"link"}'
          onChange={(event) => setForm({ ...form, mapping: event.target.value })}
        />
      </label>
      <label>
        流水线 JSON
        <textarea
          className="codeInput"
          value={form.pipeline}
          placeholder='例如 [{"type":"take","count":80}]'
          onChange={(event) => setForm({ ...form, pipeline: event.target.value })}
        />
      </label>
      <label>
        过滤规则 JSON
        <textarea
          className="codeInput"
          value={form.filters}
          placeholder='例如 {"includeKeywords":["ai"],"excludeKeywords":["招聘"]}'
          onChange={(event) => setForm({ ...form, filters: event.target.value })}
        />
      </label>
      <label>
        打分规则 JSON
        <textarea
          className="codeInput"
          value={form.scoring}
          placeholder='例如 {"sourceBoost":10,"keywordBoosts":{"GPT":8}}'
          onChange={(event) => setForm({ ...form, scoring: event.target.value })}
        />
      </label>
      <label>
        兼容关键词
        <textarea
          value={form.keywords}
          placeholder="旧字段兼容；通常可与标签一致"
          onChange={(event) => setForm({ ...form, keywords: event.target.value })}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
        />
        启用采集
      </label>
      <div className="formActions">
        <button className="primary" onClick={onSave}>
          {editingId ? "保存修改" : "新增来源"}
        </button>
        <button type="button" onClick={onClear}>
          清空
        </button>
      </div>
    </form>
  );
}
