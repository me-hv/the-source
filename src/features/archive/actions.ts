"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspaceContext } from "@/features/workspaces/queries";
import { getArchiveRepository } from "./repositories";
import {
  archiveQuerySchema,
  bulkIdsSchema,
  createCollectionSchema,
  createTagSchema,
  renameTagSchema,
  updateCollectionSchema,
} from "./validation";
import type {
  ArchiveQueryParams,
  ArchiveQueryResult,
  BulkActionResult,
  CollectionRow,
  TagRow,
} from "./types";
import type { ItemRow } from "@/features/items/types";

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  return fallback;
}

function revalidateArchivePaths(itemId?: string) {
  revalidatePath("/archive");
  revalidatePath("/overview");
  if (itemId) {
    revalidatePath(`/archive/${itemId}`);
  }
}

export async function queryArchiveAction(
  params: ArchiveQueryParams
): Promise<{ success: boolean; data?: ArchiveQueryResult; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = archiveQuerySchema.safeParse(params);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid query parameters",
    };
  }

  try {
    const repo = getArchiveRepository();
    const data = await repo.queryItems(context.workspace.id, parsed.data);
    return { success: true, data };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to load archive"),
    };
  }
}

export async function toggleFavoriteAction(
  itemId: string,
  isFavorite: boolean
): Promise<{ success: boolean; item?: ItemRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const item = await repo.toggleFavorite(
      itemId,
      context.workspace.id,
      isFavorite
    );
    revalidateArchivePaths(itemId);
    return { success: true, item };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to update favorite"),
    };
  }
}

export async function archiveItemAction(
  itemId: string
): Promise<{ success: boolean; item?: ItemRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const item = await repo.archiveItem(itemId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true, item };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to archive item"),
    };
  }
}

export async function restoreItemAction(
  itemId: string
): Promise<{ success: boolean; item?: ItemRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const item = await repo.restoreItem(itemId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true, item };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to restore item"),
    };
  }
}

export async function trashItemAction(
  itemId: string
): Promise<{ success: boolean; item?: ItemRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const item = await repo.trashItem(itemId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true, item };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to move item to trash"),
    };
  }
}

export async function restoreFromTrashAction(
  itemId: string
): Promise<{ success: boolean; item?: ItemRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const item = await repo.restoreFromTrash(itemId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true, item };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to restore item from trash"),
    };
  }
}

export async function permanentlyDeleteItemAction(
  itemId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const ok = await repo.permanentlyDeleteItem(itemId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: ok };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to permanently delete item"),
    };
  }
}

// ============================================================================
// TAG ACTIONS
// ============================================================================

export async function createTagAction(
  name: string,
  color?: string | null
): Promise<{ success: boolean; tag?: TagRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = createTagSchema.safeParse({ name, color });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid tag input",
    };
  }

  try {
    const repo = getArchiveRepository();
    const tag = await repo.createTag(
      context.workspace.id,
      parsed.data.name,
      parsed.data.color
    );
    revalidateArchivePaths();
    return { success: true, tag };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to create tag"),
    };
  }
}

export async function renameTagAction(
  tagId: string,
  name: string
): Promise<{ success: boolean; tag?: TagRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = renameTagSchema.safeParse({ name });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid tag name",
    };
  }

  try {
    const repo = getArchiveRepository();
    const tag = await repo.renameTag(
      tagId,
      context.workspace.id,
      parsed.data.name
    );
    revalidateArchivePaths();
    return { success: true, tag };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to rename tag"),
    };
  }
}

export async function deleteTagAction(
  tagId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const ok = await repo.deleteTag(tagId, context.workspace.id);
    revalidateArchivePaths();
    return { success: ok };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to delete tag"),
    };
  }
}

export async function addTagToItemAction(
  itemId: string,
  tagId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    await repo.addTagToItem(itemId, tagId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to add tag"),
    };
  }
}

export async function removeTagFromItemAction(
  itemId: string,
  tagId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    await repo.removeTagFromItem(itemId, tagId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to remove tag"),
    };
  }
}

// ============================================================================
// COLLECTION ACTIONS
// ============================================================================

export async function createCollectionAction(
  name: string,
  description?: string | null
): Promise<{ success: boolean; collection?: CollectionRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = createCollectionSchema.safeParse({ name, description });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid collection input",
    };
  }

  try {
    const repo = getArchiveRepository();
    const collection = await repo.createCollection(
      context.workspace.id,
      parsed.data.name,
      parsed.data.description
    );
    revalidateArchivePaths();
    return { success: true, collection };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to create collection"),
    };
  }
}

export async function updateCollectionAction(
  collectionId: string,
  input: { name?: string; description?: string | null }
): Promise<{ success: boolean; collection?: CollectionRow; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = updateCollectionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid collection update",
    };
  }

  try {
    const repo = getArchiveRepository();
    const collection = await repo.updateCollection(
      collectionId,
      context.workspace.id,
      parsed.data
    );
    revalidateArchivePaths();
    return { success: true, collection };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to update collection"),
    };
  }
}

export async function deleteCollectionAction(
  collectionId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    const ok = await repo.deleteCollection(collectionId, context.workspace.id);
    revalidateArchivePaths();
    return { success: ok };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to delete collection"),
    };
  }
}

export async function addItemToCollectionAction(
  itemId: string,
  collectionId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    await repo.addItemToCollection(itemId, collectionId, context.workspace.id);
    revalidateArchivePaths(itemId);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to add item to collection"),
    };
  }
}

export async function removeItemFromCollectionAction(
  itemId: string,
  collectionId: string
): Promise<{ success: boolean; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  try {
    const repo = getArchiveRepository();
    await repo.removeItemFromCollection(
      itemId,
      collectionId,
      context.workspace.id
    );
    revalidateArchivePaths(itemId);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Failed to remove item from collection"),
    };
  }
}

// ============================================================================
// BULK ACTIONS
// ============================================================================

export async function bulkUpdateLifecycleAction(
  itemIds: string[],
  action: "archive" | "restore" | "trash"
): Promise<{ success: boolean; result?: BulkActionResult; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = bulkIdsSchema.safeParse(itemIds);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid selection",
    };
  }

  try {
    const repo = getArchiveRepository();
    const result = await repo.bulkUpdateLifecycle(
      parsed.data,
      context.workspace.id,
      action
    );
    revalidateArchivePaths();
    return { success: true, result };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Bulk action failed"),
    };
  }
}

export async function bulkAddTagAction(
  itemIds: string[],
  tagId: string
): Promise<{ success: boolean; result?: BulkActionResult; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = bulkIdsSchema.safeParse(itemIds);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid selection",
    };
  }

  try {
    const repo = getArchiveRepository();
    const result = await repo.bulkAddTag(
      parsed.data,
      tagId,
      context.workspace.id
    );
    revalidateArchivePaths();
    return { success: true, result };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Bulk tag assignment failed"),
    };
  }
}

export async function bulkAddToCollectionAction(
  itemIds: string[],
  collectionId: string
): Promise<{ success: boolean; result?: BulkActionResult; error?: string }> {
  const context = await getCurrentWorkspaceContext();
  if (!context) return { success: false, error: "Authentication required" };

  const parsed = bulkIdsSchema.safeParse(itemIds);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid selection",
    };
  }

  try {
    const repo = getArchiveRepository();
    const result = await repo.bulkAddToCollection(
      parsed.data,
      collectionId,
      context.workspace.id
    );
    revalidateArchivePaths();
    return { success: true, result };
  } catch (err: unknown) {
    return {
      success: false,
      error: getErrorMessage(err, "Bulk collection assignment failed"),
    };
  }
}
