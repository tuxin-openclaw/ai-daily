import { supportedSourceKinds } from "@ai-daily/shared";
import { z } from "zod";

const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-]*$/);

export const articleQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  category: z.string().optional(),
  q: z.string().trim().optional(),
  sourceId: z.string().optional()
});

export const sourcePayloadSchema = z.object({
  id: slugSchema,
  name: z.string().min(1).max(120),
  kind: z.enum(supportedSourceKinds),
  url: z.string().url().optional().or(z.literal("")),
  category: slugSchema,
  enabled: z.boolean().default(true),
  keywords: z.array(z.string().min(1).max(80)).default([]),
  config: z
    .object({
      url: z.string().url(),
      method: z.enum(["GET", "POST"]).optional(),
      headers: z.record(z.string(), z.string()).optional(),
      body: z.string().optional(),
      timeoutMs: z.number().int().min(1000).max(60000).optional()
    })
    .passthrough(),
  mapping: z
    .object({
      list: z.string().min(1),
      title: z.string().min(1),
      url: z.string().min(1),
      summary: z.string().optional(),
      publishedAt: z.string().optional(),
      canonicalUrl: z.string().optional()
    })
    .passthrough(),
  pipeline: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("take"), count: z.number().int().min(1).max(500) }),
        z.object({
          type: z.literal("fetchEach"),
          urlTemplate: z.string().min(1).includes("{{"),
          timeoutMs: z.number().int().min(1000).max(60000).optional()
        })
      ])
    )
    .default([]),
  filters: z
    .object({
      includeKeywords: z.array(z.string().min(1).max(80)).optional(),
      excludeKeywords: z.array(z.string().min(1).max(80)).optional()
    })
    .default({}),
  scoring: z
    .object({
      sourceBoost: z.number().int().min(-100).max(100).optional(),
      keywordBoosts: z.record(z.string(), z.number().int().min(-100).max(100)).optional()
    })
    .default({}),
  tags: z.array(z.string().min(1).max(80)).default([])
});

export const sourcePatchSchema = sourcePayloadSchema.partial().extend({
  id: z.never().optional()
});

export const configOptionPayloadSchema = z.object({
  id: slugSchema,
  label: z.string().min(1).max(80),
  enabled: z.boolean().default(true),
  displayOrder: z.coerce.number().int().min(0).max(9999).default(100)
});

export const configOptionPatchSchema = configOptionPayloadSchema.partial().extend({
  id: z.never().optional()
});
