import type { ConfigOption, SourceConfig, SourceKind } from "@ai-daily/shared";

export type AdminSource = SourceConfig & {
  articleCount: number;
  lastStatus: string | null;
  lastFetchedAt: string | null;
};

export type SourceForm = {
  id: string;
  name: string;
  kind: SourceKind;
  url: string;
  category: string;
  enabled: boolean;
  keywords: string;
  config: string;
  mapping: string;
  pipeline: string;
  filters: string;
  scoring: string;
  tags: string;
};

export type MessageType = "success" | "error" | "info";

export type AppMessage = {
  id: number;
  type: MessageType;
  text: string;
};

export type { ConfigOption };
