import type { ConfigOption } from "@ai-daily/shared";

type CategoryModalProps = {
  categories: ConfigOption[];
  categoryForm: ConfigOption;
  editingCategoryId: string | null;
  onClear: () => void;
  onClose: () => void;
  onDelete: (id: string) => void;
  onEdit: (category: ConfigOption) => void;
  onSave: () => void;
  onToggle: (category: ConfigOption) => void;
  setCategoryForm: (category: ConfigOption) => void;
};

export function CategoryModal({
  categories,
  categoryForm,
  editingCategoryId,
  onClear,
  onClose,
  onDelete,
  onEdit,
  onSave,
  onToggle,
  setCategoryForm
}: CategoryModalProps) {
  return (
    <div className="modalOverlay" role="presentation" onMouseDown={onClose}>
      <section
        aria-modal="true"
        className="categoryModal"
        role="dialog"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modalHeader">
          <div>
            <h2>分类配置</h2>
            <p>{categories.length} 个分类，停用后不再出现在 H5 分类导航中。</p>
          </div>
          <button type="button" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="categoryEditor">
          <input
            value={categoryForm.id}
            disabled={Boolean(editingCategoryId)}
            placeholder="category-id"
            onChange={(event) => setCategoryForm({ ...categoryForm, id: event.target.value })}
          />
          <input
            value={categoryForm.label}
            placeholder="显示名称"
            onChange={(event) => setCategoryForm({ ...categoryForm, label: event.target.value })}
          />
          <input
            value={categoryForm.displayOrder}
            type="number"
            onChange={(event) =>
              setCategoryForm({ ...categoryForm, displayOrder: Number(event.target.value) })
            }
          />
          <label className="compactCheck">
            <input
              type="checkbox"
              checked={categoryForm.enabled}
              onChange={(event) => setCategoryForm({ ...categoryForm, enabled: event.target.checked })}
            />
            启用
          </label>
          <button type="button" onClick={onSave}>
            {editingCategoryId ? "保存" : "新增"}
          </button>
          <button type="button" onClick={onClear}>
            {editingCategoryId ? "取消" : "清空"}
          </button>
        </div>
        <div className="categoryList">
          {categories.map((category) => (
            <div className={category.enabled ? "categoryItem" : "categoryItem disabled"} key={category.id}>
              <span>{category.id}</span>
              <strong>{category.label}</strong>
              <em>{category.displayOrder}</em>
              <button type="button" onClick={() => onEdit(category)}>
                编辑
              </button>
              <button type="button" onClick={() => onToggle(category)}>
                {category.enabled ? "停用" : "启用"}
              </button>
              <button className="danger" type="button" onClick={() => onDelete(category.id)}>
                删除
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
