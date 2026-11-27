import type { ItemRow } from "@/features/items/types";
import type {
  ArchiveItem,
  ArchiveQueryParams,
  ArchiveQueryResult,
  BulkActionResult,
  CollectionRow,
  CollectionWithCount,
  OverviewHighlights,
  TagRow,
  TagWithCount,
} from "../types";

export interface ArchiveRepository {
  queryItems(workspaceId: string, params: ArchiveQueryParams): Promise<ArchiveQueryResult>;
  getItemDetail(itemId: string, workspaceId: string): Promise<ArchiveItem | null>;
  getOverviewHighlights(workspaceId: string): Promise<OverviewHighlights>;

  // Favorites
  toggleFavorite(itemId: string, workspaceId: string, isFavorite: boolean): Promise<ItemRow>;

  // Item lifecycle
  archiveItem(itemId: string, workspaceId: string): Promise<ItemRow>;
  restoreItem(itemId: string, workspaceId: string): Promise<ItemRow>;
  trashItem(itemId: string, workspaceId: string): Promise<ItemRow>;
  restoreFromTrash(itemId: string, workspaceId: string): Promise<ItemRow>;
  permanentlyDeleteItem(itemId: string, workspaceId: string): Promise<boolean>;

  // Tags
  listTags(workspaceId: string): Promise<TagWithCount[]>;
  createTag(workspaceId: string, name: string, color?: string | null): Promise<TagRow>;
  renameTag(tagId: string, workspaceId: string, name: string): Promise<TagRow>;
  deleteTag(tagId: string, workspaceId: string): Promise<boolean>;
  addTagToItem(itemId: string, tagId: string, workspaceId: string): Promise<void>;
  removeTagFromItem(itemId: string, tagId: string, workspaceId: string): Promise<void>;

  // Collections
  listCollections(workspaceId: string): Promise<CollectionWithCount[]>;
  createCollection(
    workspaceId: string,
    name: string,
    description?: string | null
  ): Promise<CollectionRow>;
  updateCollection(
    collectionId: string,
    workspaceId: string,
    input: { name?: string; description?: string | null }
  ): Promise<CollectionRow>;
  deleteCollection(collectionId: string, workspaceId: string): Promise<boolean>;
  addItemToCollection(itemId: string, collectionId: string, workspaceId: string): Promise<void>;
  removeItemFromCollection(
    itemId: string,
    collectionId: string,
    workspaceId: string
  ): Promise<void>;

  // Bulk actions (never includes bulk permanent delete)
  bulkUpdateLifecycle(
    itemIds: string[],
    workspaceId: string,
    action: "archive" | "restore" | "trash"
  ): Promise<BulkActionResult>;
  bulkAddTag(itemIds: string[], tagId: string, workspaceId: string): Promise<BulkActionResult>;
  bulkAddToCollection(
    itemIds: string[],
    collectionId: string,
    workspaceId: string
  ): Promise<BulkActionResult>;
}
