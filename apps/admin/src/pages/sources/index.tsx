import { useEffect, useMemo, useState } from "react";
import type { ConfigOption } from "@ai-daily/shared";
import { CategoryModal } from "./components/CategoryModal";
import { SourceEditor } from "./components/SourceEditor";
import { SourceList } from "./components/SourceList";
import { emptyCategoryForm, emptyForm, manageCategoryOption, toForm, toPayload } from "./forms";
import "./styles.css";
import type { AdminSource, AppMessage, MessageType, SourceForm } from "./types";

const localAbsoluteApiBase = "http://localhost:8787";
const configuredApiBase = import.meta.env.VITE_ADMIN_API_BASE_URL || import.meta.env.VITE_API_BASE_URL || "";
const apiDefault =
  import.meta.env.DEV && (!configuredApiBase || configuredApiBase === localAbsoluteApiBase)
    ? ""
    : configuredApiBase || localAbsoluteApiBase;

function getInitialApiBase() {
  const stored = localStorage.getItem("admin.apiBase") || "";
  if (import.meta.env.DEV && stored === localAbsoluteApiBase) {
    return "";
  }

  return stored || apiDefault;
}

export function SourcesPage() {
  const [apiBase, setApiBase] = useState(getInitialApiBase);
  const [token, setToken] = useState(() => localStorage.getItem("admin.token") || "");
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [categories, setCategories] = useState<ConfigOption[]>([]);
  const [form, setForm] = useState<SourceForm>(emptyForm);
  const [categoryForm, setCategoryForm] = useState<ConfigOption>(emptyCategoryForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [sourceEditorOpen, setSourceEditorOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [messages, setMessages] = useState<AppMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const enabledCount = useMemo(() => sources.filter((source) => source.enabled).length, [sources]);
  const articleCount = useMemo(
    () => sources.reduce((sum, source) => sum + source.articleCount, 0),
    [sources]
  );
  const categoryLabels = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category.label])),
    [categories]
  );

  function showMessage(type: MessageType, text: string) {
    const id = Date.now() + Math.random();
    setMessages((current) => [...current, { id, type, text }].slice(-3));
    window.setTimeout(() => {
      setMessages((current) => current.filter((message) => message.id !== id));
    }, 3200);
  }

  function reportError(error: unknown, fallback: string) {
    const message = error instanceof Error ? error.message : fallback;
    showMessage("error", message);
  }

  function reportSuccess(message: string) {
    showMessage("success", message);
  }

  function headers() {
    return {
      ...(token ? { authorization: `Bearer ${token}` } : {})
    };
  }

  async function request(path: string, init?: RequestInit) {
    const hasBody = init?.body !== undefined;
    const response = await fetch(`${apiBase}${path}`, {
      ...init,
      headers: {
        ...headers(),
        ...(hasBody ? { "content-type": "application/json" } : {}),
        ...(init?.headers || {})
      }
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.message || `HTTP ${response.status}`);
    }
    return response.json();
  }

  async function loadSources(options: { notifySuccess?: boolean } = {}) {
    setLoading(true);
    try {
      const [sourcesData, configData] = (await Promise.all([
        request("/api/admin/sources") as Promise<{ items: AdminSource[] }>,
        request("/api/admin/config") as Promise<{ categories: ConfigOption[] }>
      ])) as [{ items: AdminSource[] }, { categories: ConfigOption[] }];
      setSources(sourcesData.items);
      setCategories(configData.categories);
      const message = `已加载 ${sourcesData.items.length} 个订阅源`;
      if (options.notifySuccess) {
        showMessage("success", message);
      }
    } catch (error) {
      reportError(error, "加载失败");
    } finally {
      setLoading(false);
    }
  }

  async function saveSource() {
    const payload = toPayload(form);
    if (!payload.id || !payload.name) {
      reportError(new Error("ID 和名称不能为空"), "保存失败");
      return;
    }
    try {
      if (editingId) {
        const { id: _id, ...patch } = payload;
        await request(`/api/admin/sources/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(patch)
        });
        reportSuccess("订阅源已更新");
      } else {
        await request("/api/admin/sources", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        reportSuccess("订阅源已新增");
      }
      setForm(emptyForm);
      setEditingId(null);
      setSourceEditorOpen(false);
      await loadSources();
    } catch (error) {
      reportError(error, "保存失败");
    }
  }

  async function deleteSource(id: string) {
    try {
      await request(`/api/admin/sources/${id}`, { method: "DELETE" });
      reportSuccess("订阅源已删除");
      await loadSources();
    } catch (error) {
      reportError(error, "删除失败");
    }
  }

  async function toggleSource(source: AdminSource) {
    try {
      await request(`/api/admin/sources/${source.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !source.enabled })
      });
      reportSuccess(source.enabled ? "订阅源已停用" : "订阅源已启用");
      await loadSources();
    } catch (error) {
      reportError(error, "状态更新失败");
    }
  }

  async function triggerCollect() {
    try {
      await request("/api/admin/collect", { method: "POST", body: "{}" });
      reportSuccess("已触发后台采集");
    } catch (error) {
      reportError(error, "触发失败");
    }
  }

  async function saveCategory() {
    const payload = {
      ...categoryForm,
      id: categoryForm.id.trim(),
      label: categoryForm.label.trim(),
      displayOrder: Number(categoryForm.displayOrder)
    };
    if (!payload.id || !payload.label) {
      reportError(new Error("分类 ID 和名称不能为空"), "分类保存失败");
      return;
    }
    try {
      if (editingCategoryId) {
        const { id: _id, ...patch } = payload;
        await request(`/api/admin/categories/${editingCategoryId}`, {
          method: "PATCH",
          body: JSON.stringify(patch)
        });
        reportSuccess("分类已更新");
      } else {
        await request("/api/admin/categories", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        reportSuccess("分类已新增");
      }
      setCategoryForm(emptyCategoryForm);
      setEditingCategoryId(null);
      await loadSources();
    } catch (error) {
      reportError(error, "分类保存失败");
    }
  }

  async function deleteCategory(id: string) {
    try {
      await request(`/api/admin/categories/${id}`, { method: "DELETE" });
      reportSuccess("分类已删除");
      await loadSources();
    } catch (error) {
      reportError(error, "分类删除失败");
    }
  }

  async function toggleCategory(category: ConfigOption) {
    try {
      await request(`/api/admin/categories/${category.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !category.enabled })
      });
      reportSuccess(category.enabled ? "分类已停用" : "分类已启用");
      await loadSources();
    } catch (error) {
      reportError(error, "分类状态更新失败");
    }
  }

  function openCategoryModal() {
    setCategoryModalOpen(true);
  }

  function closeCategoryModal() {
    setCategoryModalOpen(false);
    setEditingCategoryId(null);
    setCategoryForm(emptyCategoryForm);
  }

  function handleCategorySelect(value: string) {
    if (value === manageCategoryOption) {
      openCategoryModal();
      return;
    }

    setForm({ ...form, category: value });
  }

  function openNewSourceEditor() {
    setEditingId(null);
    setForm(emptyForm);
    setSourceEditorOpen(true);
  }

  function closeSourceEditor() {
    setSourceEditorOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  useEffect(() => {
    localStorage.setItem("admin.apiBase", apiBase);
  }, [apiBase]);

  useEffect(() => {
    localStorage.setItem("admin.token", token);
  }, [token]);

  useEffect(() => {
    void loadSources();
  }, []);

  return (
    <main className="shell">
      <div aria-live="polite" className="messageHost">
        {messages.map((message) => (
          <div className={`messageItem ${message.type}`} key={message.id}>
            <span className="messageIcon" />
            <span>{message.text}</span>
          </div>
        ))}
      </div>

      <section className="header">
        <div>
          <p className="kicker">AI DAILY 控制台</p>
          <h1>订阅源管理</h1>
          <p className="intro">维护免费信息源、控制采集开关，并触发一次即时同步。</p>
        </div>
        <div className="headerTools">
          <div className="quickActions">
            <button className="primary" type="button" onClick={openNewSourceEditor}>
              新增来源
            </button>
            <button onClick={() => loadSources({ notifySuccess: true })} disabled={loading}>
              刷新
            </button>
            <button type="button" onClick={() => setSettingsModalOpen(true)}>
              设置
            </button>
            <button className="collectButton" onClick={triggerCollect}>
              立即采集
            </button>
          </div>
        </div>
      </section>

      <section className="stats">
        <div>
          <strong>{sources.length}</strong>
          <span>全部来源</span>
        </div>
        <div>
          <strong>{enabledCount}</strong>
          <span>启用中</span>
        </div>
        <div>
          <strong>{articleCount}</strong>
          <span>已入库文章</span>
        </div>
      </section>

      <section className="workspace">
        <div className="rightColumn">
          <SourceList
            categoryLabels={categoryLabels}
            onDelete={deleteSource}
            onEdit={(source) => {
              setEditingId(source.id);
              setForm(toForm(source));
              setSourceEditorOpen(true);
            }}
            onToggle={toggleSource}
            sources={sources}
          />
        </div>
      </section>

      {sourceEditorOpen ? (
        <div className="modalOverlay" role="presentation" onMouseDown={closeSourceEditor}>
          <section
            className="sourceEditorModal"
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "编辑订阅源" : "新增订阅源"}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button className="modalCloseButton" type="button" onClick={closeSourceEditor}>
              关闭
            </button>
            <SourceEditor
              categories={categories}
              editingId={editingId}
              form={form}
              onCategorySelect={handleCategorySelect}
              onClear={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
              onSave={saveSource}
              setForm={setForm}
            />
          </section>
        </div>
      ) : null}

      {categoryModalOpen ? (
        <CategoryModal
          categories={categories}
          categoryForm={categoryForm}
          editingCategoryId={editingCategoryId}
          onClear={() => {
            setEditingCategoryId(null);
            setCategoryForm(emptyCategoryForm);
          }}
          onClose={closeCategoryModal}
          onDelete={deleteCategory}
          onEdit={(category) => {
            setEditingCategoryId(category.id);
            setCategoryForm(category);
          }}
          onSave={saveCategory}
          onToggle={toggleCategory}
          setCategoryForm={setCategoryForm}
        />
      ) : null}

      {settingsModalOpen ? (
        <div className="modalOverlay" role="presentation" onMouseDown={() => setSettingsModalOpen(false)}>
          <section
            className="settingsModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settingsTitle"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="modalHeader">
              <div>
                <h2 id="settingsTitle">连接设置</h2>
                <p>配置管理后台连接的 API 服务和管理员凭证。</p>
              </div>
              <button type="button" onClick={() => setSettingsModalOpen(false)}>
                关闭
              </button>
            </div>
            <div className="settingsFields">
              <label>
                API 地址
                <input
                  value={apiBase}
                  onChange={(event) => setApiBase(event.target.value)}
                  placeholder="本地开发可留空，或填写 http://localhost:8787"
                />
              </label>
              <label>
                管理 Token
                <input
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder="请输入 COLLECT_ADMIN_TOKEN"
                  type="password"
                />
              </label>
            </div>
            <div className="settingsActions">
              <button type="button" onClick={() => setSettingsModalOpen(false)}>
                保存并关闭
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
