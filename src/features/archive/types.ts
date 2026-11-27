import type { Database } from "@/types/database.types";
import type { ItemWithAsset } from "@/features/items/types";

export type TagRow = Database["public"]["Tables"]["tags"]["Row"];
export type CollectionRow = Database["public"]["Tables"]["collections"]["Row"];

export interface TagWithCount extends TagRow {
  itemCount: number;
}

export interface CollectionWithCount extends CollectionRow {
  itemCount: number;
}

export interface ArchiveItem extends ItemWithAsset {
  tags: TagRow[];
  collections: CollectionRow[];
}

export type ArchiveStatusFilter = "active" | "archived" | "trashed";

export type ArchiveContentTypeFilter =
  | "text"
  | "audio"
  | "image"
  | "file"
  | "link";

export type ArchiveSortOption =
  | "created_desc"
  | "updated_desc"
  | "created_asc"
  | "title_asc"
  | "title_desc";

export interface ArchiveQueryParams {
  query?: string;
  contentType?: ArchiveContentTypeFilter;
  status?: ArchiveStatusFilter;
  favoriteOnly?: boolean;
  tagId?: string;
  collectionId?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: ArchiveSortOption;
  page?: number;
  pageSize?: number;
}

export interface ArchiveQueryResult {
  items: ArchiveItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BulkActionResult {
  succeededIds: string[];
  failedIds: Array<{ id: string; error: string }>;
}

export interface OverviewHighlights {
  favorites: ArchiveItem[];
  recentlyUpdated: ArchiveItem[];
  collections: CollectionWithCount[];
}
