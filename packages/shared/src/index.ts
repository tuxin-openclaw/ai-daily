export const defaultCategories = [
  { id: "model", label: "模型发布", enabled: true, displayOrder: 10 },
  { id: "product", label: "产品工具", enabled: true, displayOrder: 20 },
  { id: "research", label: "论文研究", enabled: true, displayOrder: 30 },
  { id: "opensource", label: "开源项目", enabled: true, displayOrder: 40 },
  { id: "industry", label: "行业动态", enabled: true, displayOrder: 50 }
] as const;

export const categories = defaultCategories.map((category) => category.id);

export type ArticleCategory = string;

export const supportedSourceKinds = ["feed", "json", "html"] as const;

export type SourceKind = (typeof supportedSourceKinds)[number];

export type SourceFetchConfig = {
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
};

export type SourceMapping = {
  list: string;
  title: string;
  url: string;
  summary?: string;
  publishedAt?: string;
  canonicalUrl?: string;
};

export type SourcePipelineStep =
  | {
      type: "take";
      count: number;
    }
  | {
      type: "fetchEach";
      urlTemplate: string;
      timeoutMs?: number;
    };

export type SourceFilters = {
  includeKeywords?: string[];
  excludeKeywords?: string[];
};

export type SourceScoring = {
  sourceBoost?: number;
  keywordBoosts?: Record<string, number>;
};

export type SourceConfig = {
  id: string;
  name: string;
  kind: SourceKind;
  url?: string;
  category: ArticleCategory;
  enabled: boolean;
  keywords?: string[];
  config: SourceFetchConfig;
  mapping: SourceMapping;
  pipeline?: SourcePipelineStep[];
  filters?: SourceFilters;
  scoring?: SourceScoring;
  tags?: string[];
};

export type ConfigOption = {
  id: string;
  label: string;
  enabled: boolean;
  displayOrder: number;
};

export type Article = {
  id: string;
  title: string;
  summary: string;
  url: string;
  canonicalUrl: string;
  sourceId: string;
  sourceName: string;
  category: ArticleCategory;
  publishedAt: string;
  score: number;
  tags: string[];
};

export type ArticleListResponse = {
  items: Article[];
  page: number;
  pageSize: number;
  total: number;
  categories: Record<string, string>;
};

export const categoryLabels: Record<string, string> = {
  all: "全部",
  model: "模型发布",
  product: "产品工具",
  research: "论文研究",
  opensource: "开源项目",
  industry: "行业动态"
};

export const sourceKindLabels: Record<SourceKind, string> = {
  feed: "Feed",
  json: "JSON API",
  html: "HTML 页面"
};

export const sourceConfigs: SourceConfig[] = [
  {
    id: "openai-news",
    name: "OpenAI News",
    kind: "feed",
    url: "https://openai.com/news/rss.xml",
    category: "model",
    enabled: true,
    keywords: ["OpenAI", "GPT", "ChatGPT", "model", "API"],
    tags: ["OpenAI", "GPT", "ChatGPT", "model", "API"],
    config: {
      url: "https://openai.com/news/rss.xml"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    }
  },
  {
    id: "huggingface-blog",
    name: "Hugging Face Blog",
    kind: "feed",
    url: "https://huggingface.co/blog/feed.xml",
    category: "opensource",
    enabled: true,
    keywords: ["model", "dataset", "transformers", "open source"],
    tags: ["model", "dataset", "transformers", "open source"],
    config: {
      url: "https://huggingface.co/blog/feed.xml"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    }
  },
  {
    id: "nvidia-blog-ai",
    name: "NVIDIA AI Blog",
    kind: "feed",
    url: "https://blogs.nvidia.com/blog/category/deep-learning/feed/",
    category: "industry",
    enabled: true,
    keywords: ["GPU", "AI", "inference", "training"],
    tags: ["GPU", "AI", "inference", "training"],
    config: {
      url: "https://blogs.nvidia.com/blog/category/deep-learning/feed/"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    }
  },
  {
    id: "arxiv-ai",
    name: "arXiv AI",
    kind: "feed",
    url: "https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.CV+OR+cat:stat.ML&sortBy=submittedDate&sortOrder=descending&max_results=20",
    category: "research",
    enabled: true,
    keywords: ["cs.AI", "cs.LG", "cs.CL", "cs.CV", "stat.ML"],
    tags: ["paper", "research"],
    config: {
      url: "https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.CV+OR+cat:stat.ML&sortBy=submittedDate&sortOrder=descending&max_results=20"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "content",
      publishedAt: "isoDate"
    }
  },
  {
    id: "hackernews-ai",
    name: "Hacker News AI",
    kind: "json",
    url: "https://hacker-news.firebaseio.com/v0/topstories.json",
    category: "industry",
    enabled: true,
    keywords: ["ai", "llm", "openai", "claude", "agent", "inference", "model"],
    tags: ["HN", "AI"],
    config: {
      url: "https://hacker-news.firebaseio.com/v0/topstories.json"
    },
    pipeline: [
      {
        type: "take",
        count: 80
      },
      {
        type: "fetchEach",
        urlTemplate: "https://hacker-news.firebaseio.com/v0/item/{{value}}.json"
      }
    ],
    mapping: {
      list: "$value",
      title: "title",
      url: "url",
      summary: "$template:HN {{score}} points, {{descendants}} comments",
      publishedAt: "$unix:time"
    },
    filters: {
      includeKeywords: ["ai", "llm", "openai", "claude", "agent", "inference", "model"]
    }
  },
  {
    id: "github-ollama",
    name: "Ollama Releases",
    kind: "feed",
    url: "https://github.com/ollama/ollama/releases.atom",
    category: "opensource",
    enabled: true,
    keywords: ["ollama", "local model"],
    tags: ["ollama", "local model"],
    config: {
      url: "https://github.com/ollama/ollama/releases.atom"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    }
  },
  {
    id: "github-vllm",
    name: "vLLM Releases",
    kind: "feed",
    url: "https://github.com/vllm-project/vllm/releases.atom",
    category: "opensource",
    enabled: true,
    keywords: ["vllm", "serving", "inference"],
    tags: ["vllm", "serving", "inference"],
    config: {
      url: "https://github.com/vllm-project/vllm/releases.atom"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    }
  },
  {
    id: "qbitai",
    name: "量子位",
    kind: "feed",
    url: "https://www.qbitai.com/feed",
    category: "industry",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型"],
    tags: ["量子位", "AI", "大模型"],
    config: {
      url: "https://www.qbitai.com/feed"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    }
  },
  {
    id: "infoq-cn",
    name: "InfoQ 中文",
    kind: "feed",
    url: "https://www.infoq.cn/feed",
    category: "industry",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "OpenAI", "Claude"],
    tags: ["InfoQ", "AI", "工程"],
    config: {
      url: "https://www.infoq.cn/feed"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    filters: {
      includeKeywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "OpenAI", "Claude"]
    }
  },
  {
    id: "36kr-ai",
    name: "36氪 AI",
    kind: "feed",
    url: "https://36kr.com/feed",
    category: "industry",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "OpenAI"],
    tags: ["36氪", "AI", "商业"],
    config: {
      url: "https://36kr.com/feed"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    filters: {
      includeKeywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "OpenAI"]
    }
  },
  {
    id: "oschina-ai",
    name: "开源中国 AI",
    kind: "feed",
    url: "https://www.oschina.net/news/rss",
    category: "opensource",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "开源"],
    tags: ["开源中国", "AI", "开源"],
    config: {
      url: "https://www.oschina.net/news/rss"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    filters: {
      includeKeywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型"]
    }
  },
  {
    id: "ithome-ai",
    name: "IT之家 AI",
    kind: "feed",
    url: "https://www.ithome.com/rss/",
    category: "industry",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "OpenAI"],
    tags: ["IT之家", "AI", "科技"],
    config: {
      url: "https://www.ithome.com/rss/"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    filters: {
      includeKeywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "OpenAI"]
    }
  },
  {
    id: "sspai-ai",
    name: "少数派 AI",
    kind: "feed",
    url: "https://sspai.com/feed",
    category: "product",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "效率"],
    tags: ["少数派", "AI", "工具"],
    config: {
      url: "https://sspai.com/feed"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    filters: {
      includeKeywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型"]
    }
  },
  {
    id: "ruanyifeng-weekly",
    name: "阮一峰科技周刊",
    kind: "feed",
    url: "https://www.ruanyifeng.com/blog/atom.xml",
    category: "industry",
    enabled: true,
    keywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型", "科技"],
    tags: ["科技周刊", "AI", "开发者"],
    config: {
      url: "https://www.ruanyifeng.com/blog/atom.xml"
    },
    mapping: {
      list: "items",
      title: "title",
      url: "link",
      summary: "contentSnippet",
      publishedAt: "isoDate"
    },
    filters: {
      includeKeywords: ["AI", "人工智能", "大模型", "智能体", "Agent", "AIGC", "模型"]
    }
  }
];

export const scoreKeywords = [
  "release",
  "launch",
  "announces",
  "model",
  "benchmark",
  "open source",
  "agent",
  "multimodal",
  "inference",
  "reasoning",
  "paper",
  "dataset"
];
