import type { Article } from "@ai-daily/shared";
import { Input, ScrollView, Text, View } from "@tarojs/components";
import Taro, { usePullDownRefresh } from "@tarojs/taro";
import { useCallback, useEffect, useMemo, useState } from "react";
import "./index.scss";

declare const API_BASE_URL: string;

type LoadState = "idle" | "loading" | "error";

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = Date.now();
  const diffHours = Math.floor((now - date.getTime()) / (1000 * 60 * 60));
  if (diffHours < 1) return "刚刚";
  if (diffHours < 24) return `${diffHours} 小时前`;
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function getPlatformOpen(url: string) {
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  Taro.setClipboardData({
    data: url,
    success: () => {
      void Taro.showToast({ title: "链接已复制", icon: "success" });
    }
  });
}

const categoryHints: Record<string, string> = {
  model: "模型与能力更新",
  product: "可用工具和产品",
  research: "论文与实验结论",
  opensource: "项目、版本和仓库",
  industry: "公司与市场信号"
};

const categoryTopics: Record<string, string> = {
  all: "全站",
  model: "模型",
  product: "工具",
  research: "论文",
  opensource: "开源",
  industry: "行业"
};

function getScoreLabel(score: number) {
  if (score >= 60) return "重点";
  if (score >= 45) return "热度";
  return "速览";
}

export default function IndexPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [activeCategory, setActiveCategory] = useState("all");
  const [categoryLabels, setCategoryLabels] = useState<Record<string, string>>({ all: "全部" });
  const [query, setQuery] = useState("");
  const [state, setState] = useState<LoadState>("idle");
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set());

  const apiUrl = useMemo(() => {
    const params = new URLSearchParams({
      page: "1",
      pageSize: "30",
      category: activeCategory
    });
    if (query.trim()) params.set("q", query.trim());
    return `${API_BASE_URL}/api/articles?${params.toString()}`;
  }, [activeCategory, query]);

  const loadArticles = useCallback(async () => {
    setState("loading");
    try {
      const response = await Taro.request<{ items: Article[]; categories?: Record<string, string> }>({
        url: apiUrl,
        method: "GET"
      });
      setArticles(response.data.items || []);
      if (response.data.categories) {
        setCategoryLabels(response.data.categories);
      }
      setState("idle");
    } catch {
      setState("error");
    } finally {
      Taro.stopPullDownRefresh();
    }
  }, [apiUrl]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadArticles();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadArticles]);

  usePullDownRefresh(() => {
    void loadArticles();
  });

  function toggleFavorite(id: string) {
    setFavoriteIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function openArticle(article: Article) {
    setReadIds((current) => new Set(current).add(article.id));
    getPlatformOpen(article.url);
  }

  const heroStats = useMemo(() => {
    const sourceCount = new Set(articles.map((article) => article.sourceId)).size;
    const hotCount = articles.filter((article) => article.score >= 45).length;
    const tagCount = new Set(articles.flatMap((article) => article.tags)).size;
    return { sourceCount, hotCount, tagCount };
  }, [articles]);
  const categoryOrder = useMemo(() => Object.keys(categoryLabels), [categoryLabels]);
  const activeCategoryLabel = categoryLabels[activeCategory] || activeCategory;
  const activeCategoryHint = categoryHints[activeCategory];
  const latestArticle = articles[0];

  return (
    <View className="screen">
      <View className="topbarShell">
        <View className="topbar">
          <View className="brandLockup">
            <Text className="brandMark">AI</Text>
            <Text className="brand">Daily</Text>
          </View>
          <View className="navTabs">
            <Text className="navTab isActive">首页</Text>
          </View>
          <View className="pulse">
            <Text>{state === "loading" ? "同步中" : "在线"}</Text>
          </View>
        </View>
      </View>

      <View className="layout">
        <View className="mainColumn">
          <View className="mobileHero">
            <Text className="mobileHeroTitle">过滤噪音，只看值得跟进的 AI 动态</Text>
            <Text className="mobileHeroText">按来源、热度和发布时间整理，适合碎片时间快速扫读。</Text>
          </View>

          <View className="filterPanel">
            <View className="searchBox">
              <Text className="searchMark">⌕</Text>
              <Input
                className="searchInput"
                confirmType="search"
                placeholder="搜索模型、公司、论文、项目"
                value={query}
                onInput={(event) => setQuery(String(event.detail.value))}
              />
            </View>

            <ScrollView className="categoryRail" scrollX enhanced showScrollbar={false}>
              {categoryOrder.map((category) => (
                <View
                  key={category}
                  className={`categoryPill ${activeCategory === category ? "isActive" : ""}`}
                  onClick={() => setActiveCategory(category)}
                >
                  <Text>{category === "all" ? "全部" : `#${categoryTopics[category] || categoryLabels[category] || category}`}</Text>
                </View>
              ))}
            </ScrollView>
          </View>

          <View className="feedHeader">
            <View className="feedInfo">
              <Text className="feedTitle">{activeCategoryLabel}</Text>
              {activeCategoryHint && <Text className="feedHint">{activeCategoryHint}</Text>}
            </View>
            <Text className="feedCount">{state === "loading" ? "更新中" : `${articles.length} 条`}</Text>
          </View>

          <View className="feed">
            {state === "error" ? (
              <View className="emptyState">
                <Text className="emptyTitle">接口暂时不可用</Text>
                <Text className="emptyText">确认 API 服务运行在 {API_BASE_URL}</Text>
              </View>
            ) : null}

            {state !== "error" && articles.length === 0 ? (
              <View className="emptyState">
                <Text className="emptyTitle">{state === "loading" ? "正在同步资讯" : "暂无内容"}</Text>
                <Text className="emptyText">先运行 pnpm collect 抓取第一批内容</Text>
              </View>
            ) : null}

            {articles.map((article) => {
              const isRead = readIds.has(article.id);
              const isFavorite = favoriteIds.has(article.id);
              const scoreLabel = getScoreLabel(article.score);
              return (
                <View key={article.id} className={`articleRow ${isRead ? "isRead" : ""}`}>
                  <View className="articleTop">
                    <View className="articleMeta">
                      <Text className="sourceIcon">↗</Text>
                      <Text className="source">{article.sourceName}</Text>
                      <Text>{formatDate(article.publishedAt)}</Text>
                      <Text className={`scoreBadge ${article.score >= 45 ? "isHot" : ""}`}>{scoreLabel}</Text>
                    </View>
                    <Text className="moreButton">...</Text>
                  </View>
                  <Text className="articleTitle" onClick={() => openArticle(article)}>
                    {article.title}
                  </Text>
                  <Text className="summary">{article.summary || "来源未提供摘要，点击阅读原文。"}</Text>
                  <View className="articleFooter">
                    <View className="tagRow">
                      {(article.tags.length ? article.tags : [categoryLabels[article.category] || article.category]).slice(0, 3).map((tag) => (
                        <Text className="tag" key={tag}>
                          #{tag}
                        </Text>
                      ))}
                    </View>
                    <View className="actions">
                      <Text className="readButton" onClick={() => openArticle(article)}>
                        阅读
                      </Text>
                      <Text
                        className={`favoriteButton ${isFavorite ? "isFavorite" : ""}`}
                        onClick={() => toggleFavorite(article.id)}
                      >
                        {isFavorite ? "已收" : "收藏"}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <View className="sideColumn">
          <View className="profilePanel">
            <View className="profileHead">
              <View className="bookMark">
                <Text>知识</Text>
                <Text>简报</Text>
              </View>
              <View className="sideStats">
                <View>
                  <Text className="sideValue">{articles.length}</Text>
                  <Text className="sideLabel">动态</Text>
                </View>
                <View>
                  <Text className="sideValue">{heroStats.sourceCount}</Text>
                  <Text className="sideLabel">来源</Text>
                </View>
              </View>
            </View>
            <Text className="profileTitle">AI Daily：从一页简报开始跟进 AI</Text>
            <Text className="profileText">
              汇集官方发布、论文研究、开源版本和行业信号，把值得追踪的更新整理成可快速扫读的内容流。
            </Text>
            <Text className="profileText">希望和你一起记录 AI 每一天真正发生的变化。</Text>
          </View>

          <View className="controlPanel">
            <View className="controlItem">
              <Text className="controlIcon">◎</Text>
              <Text>今日重点 {heroStats.hotCount}</Text>
            </View>
            <View className="controlItem">
              <Text className="controlIcon">≡</Text>
              <Text>标签索引 {heroStats.tagCount}</Text>
            </View>
            <View className="controlItem">
              <Text className="controlIcon">↗</Text>
              <Text>{latestArticle ? `最新 ${formatDate(latestArticle.publishedAt)}` : "等待同步"}</Text>
            </View>
            <Text className="joinBadge">公开试用</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
