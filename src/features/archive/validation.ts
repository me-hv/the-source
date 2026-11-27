import { z } from "zod";

export const archiveStatusFilterSchema = z.enum(["active", "archived", "trashed"]);

export const archiveContentTypeFilterSchema = z.enum([
  "text",
  "audio",
  "image",
  "file",
  "link",
]);

export const archiveSortOptionSchema = z.enum([
  "created_desc",
  "updated_desc",
  "created_asc",
  "title_asc",
  "title_desc",
]);

export const archiveQuerySchema = z.object({
  query: z.string().trim().max(200).optional(),
  contentType: archiveContentTypeFilterSchema.optional(),
  status: archiveStatusFilterSchema.default("active"),
  favoriteOnly: z.boolean().default(false),
  tagId: z.string().uuid().optional(),
  collectionId: z.string().uuid().optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  sort: archiveSortOptionSchema.default("created_desc"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(60).default(24),
});

export const createTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tag name is required")
    .max(50, "Tag name must be under 50 characters"),
  color: z.string().trim().max(30).nullable().optional(),
});

export const renameTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tag name is required")
    .max(50, "Tag name must be under 50 characters"),
});

export const createCollectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Collection name is required")
    .max(100, "Collection name must be under 100 characters"),
  description: z
    .string()
    .trim()
    .max(500, "Description must be under 500 characters")
    .nullable()
    .optional(),
});

export const updateCollectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Collection name is required")
    .max(100, "Collection name must be under 100 characters")
    .optional(),
  description: z
    .string()
    .trim()
    .max(500, "Description must be under 500 characters")
    .nullable()
    .optional(),
});

export const bulkIdsSchema = z
  .array(z.string().uuid())
  .min(1, "Select at least one item")
  .max(100, "Bulk operations are limited to 100 items at a time");
