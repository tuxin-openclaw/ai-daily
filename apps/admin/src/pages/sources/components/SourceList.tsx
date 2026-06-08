import { sourceKindLabels } from "@ai-daily/shared";
import type { AdminSource } from "../types";

type SourceListProps = {
  categoryLabels: Record<string, string>;
  onDelete: (id: string) => void;
  onEdit: (source: AdminSource) => void;
  onToggle: (source: AdminSource) => void;
  sources: AdminSource[];
};

export function SourceList({ categoryLabels, onDelete, onEdit, onToggle, sources }: SourceListProps) {
  return (
    <div className="sourceList">
      {sources.map((source) => (
        <article className={source.enabled ? "sourceCard" : "sourceCard disabled"} key={source.id}>
          <div className="sourceHead">
            <div>
              <span className="sourceType">{sourceKindLabels[source.kind]}</span>
              <h3>{source.name}</h3>
            </div>
            <button onClick={() => onToggle(source)}>{source.enabled ? "停用" : "启用"}</button>
          </div>
          <p className="sourceUrl">{source.url || "无固定 URL"}</p>
          <div className="sourceMeta">
            <span>{categoryLabels[source.category] || source.category}</span>
            <span>{source.articleCount} 篇</span>
            <span>{source.lastStatus || "未采集"}</span>
          </div>
          <div className="keywords">
            {(source.tags?.length ? source.tags : source.keywords || []).slice(0, 6).map((keyword) => (
              <span key={keyword}>{keyword}</span>
            ))}
          </div>
          <div className="cardActions">
            <button onClick={() => onEdit(source)}>编辑</button>
            <button className="danger" onClick={() => onDelete(source.id)}>
              删除
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
