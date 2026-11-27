import { createClient } from "@/lib/supabase/server";
import type { ItemAssetRow, ItemRow } from "@/features/items/types";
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
import type { ArchiveRepository } from "./types";

function escapePostgrestLike(value: string): string {
  return value.replace(/[%_,()]/g, " ").trim();
}

export class SupabaseArchiveRepository implements ArchiveRepository {
  private async hydrateItems(
    items: ItemRow[],
    workspaceId: string
  ): Promise<ArchiveItem[]> {
    if (items.length === 0) return [];
    const supabase = await createClient();
    const itemIds = items.map((it) => it.id);

    const [assetsRes, itemTagsRes, collectionItemsRes] = await Promise.all([
      supabase
        .from("item_assets")
        .select("*")
        .eq("workspace_id", workspaceId)
        .in("item_id", itemIds),
      supabase
        .from("item_tags")
        .select("item_id, tag_id")
        .eq("workspace_id", workspaceId)
        .in("item_id", itemIds),
      supabase
        .from("collection_items")
        .select("item_id, collection_id")
        .eq("workspace_id", workspaceId)
        .in("item_id", itemIds),
    ]);

    const tagIds = Array.from(
      new Set((itemTagsRes.data || []).map((r) => r.tag_id))
    );
    const colIds = Array.from(
      new Set((collectionItemsRes.data || []).map((r) => r.collection_id))
    );

    const [tagsRes, colsRes] = await Promise.all([
      tagIds.length > 0
        ? supabase
            .from("tags")
            .select("*")
            .eq("workspace_id", workspaceId)
            .in("id", tagIds)
        : Promise.resolve({ data: [] as TagRow[] }),
      colIds.length > 0
        ? supabase
            .from("collections")
            .select("*")
            .eq("workspace_id", workspaceId)
            .in("id", colIds)
        : Promise.resolve({ data: [] as CollectionRow[] }),
    ]);

    const assetMap = new Map<string, ItemAssetRow>();
    for (const asset of assetsRes.data || []) {
      if (!assetMap.has(asset.item_id)) {
        assetMap.set(asset.item_id, asset);
      }
    }

    const tagById = new Map<string, TagRow>(
      (tagsRes.data || []).map((t) => [t.id, t])
    );
    const colById = new Map<string, CollectionRow>(
      (colsRes.data || []).map((c) => [c.id, c])
    );

    const tagsByItem = new Map<string, TagRow[]>();
    for (const row of itemTagsRes.data || []) {
      const tag = tagById.get(row.tag_id);
      if (tag) {
        const list = tagsByItem.get(row.item_id) || [];
        list.push(tag);
        tagsByItem.set(row.item_id, list);
      }
    }

    const colsByItem = new Map<string, CollectionRow[]>();
    for (const row of collectionItemsRes.data || []) {
      const col = colById.get(row.collection_id);
      if (col) {
        const list = colsByItem.get(row.item_id) || [];
        list.push(col);
        colsByItem.set(row.item_id, list);
      }
    }

    const results: ArchiveItem[] = [];
    for (const item of items) {
      const asset = assetMap.get(item.id) || null;
      let signedUrl: string | null = null;
      if (asset?.storage_path) {
        try {
          const { data } = await supabase.storage
            .from("source-assets")
            .createSignedUrl(asset.storage_path, 3600);
          signedUrl = data?.signedUrl || null;
        } catch {
          signedUrl = null;
        }
      }

      results.push({
        ...item,
        asset,
        signedUrl,
        tags: tagsByItem.get(item.id) || [],
        collections: colsByItem.get(item.id) || [],
      });
    }

    return results;
  }

  async queryItems(
    workspaceId: string,
    params: ArchiveQueryParams
  ): Promise<ArchiveQueryResult> {
    const supabase = await createClient();
    const status = params.status || "active";
    const sort = params.sort || "created_desc";
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(60, Math.max(1, params.pageSize || 24));

    // Pre-resolve relational filters (tagId / collectionId) within workspace
    let allowedIds: string[] | null = null;

    if (params.tagId) {
      const { data: tagLinks, error } = await supabase
        .from("item_tags")
        .select("item_id")
        .eq("workspace_id", workspaceId)
        .eq("tag_id", params.tagId);
      if (error) throw new Error(error.message);
      allowedIds = (tagLinks || []).map((r) => r.item_id);
      if (allowedIds.length === 0) {
        return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
      }
    }

    if (params.collectionId) {
      const { data: colLinks, error } = await supabase
        .from("collection_items")
        .select("item_id")
        .eq("workspace_id", workspaceId)
        .eq("collection_id", params.collectionId);
      if (error) throw new Error(error.message);
      const colItemIds = new Set((colLinks || []).map((r) => r.item_id));
      allowedIds = allowedIds
        ? allowedIds.filter((id) => colItemIds.has(id))
        : Array.from(colItemIds);
      if (allowedIds.length === 0) {
        return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
      }
    }

    let query = supabase
      .from("items")
      .select("*", { count: "exact" })
      .eq("workspace_id", workspaceId);

    if (status === "trashed") {
      query = query.not("deleted_at", "is", null);
    } else {
      query = query.is("deleted_at", null).eq("status", status);
    }

    if (params.contentType) {
      query = query.eq("content_type", params.contentType);
    }

    if (params.favoriteOnly) {
      query = query.eq("is_favorite", true);
    }

    if (allowedIds) {
      query = query.in("id", allowedIds);
    }

    if (params.dateFrom) {
      query = query.gte("created_at", params.dateFrom);
    }

    if (params.dateTo) {
      query = query.lte("created_at", `${params.dateTo}T23:59:59.999Z`);
    }

    if (params.query && params.query.trim().length > 0) {
      const cleaned = escapePostgrestLike(params.query);
      if (cleaned.length > 0) {
        query = query.or(
          `title.ilike.%${cleaned}%,content.ilike.%${cleaned}%,content_markdown.ilike.%${cleaned}%,metadata->>description.ilike.%${cleaned}%`
        );
      }
    }

    switch (sort) {
      case "updated_desc":
        query = query.order("updated_at", { ascending: false });
        break;
      case "created_asc":
        query = query.order("created_at", { ascending: true });
        break;
      case "title_asc":
        query = query.order("title", { ascending: true });
        break;
      case "title_desc":
        query = query.order("title", { ascending: false });
        break;
      case "created_desc":
      default:
        query = query.order("created_at", { ascending: false });
        break;
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, count, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const hydrated = await this.hydrateItems(data || [], workspaceId);

    return {
      items: hydrated,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async getItemDetail(
    itemId: string,
    workspaceId: string
  ): Promise<ArchiveItem | null> {
    const supabase = await createClient();
    const { data: item, error } = await supabase
      .from("items")
      .select("*")
      .eq("id", itemId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();

    if (error || !item) return null;
    const [hydrated] = await this.hydrateItems([item], workspaceId);
    return hydrated || null;
  }

  async getOverviewHighlights(workspaceId: string): Promise<OverviewHighlights> {
    const supabase = await createClient();

    const [favRes, updatedRes, collections] = await Promise.all([
      supabase
        .from("items")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("status", "active")
        .is("deleted_at", null)
        .eq("is_favorite", true)
        .order("updated_at", { ascending: false })
        .limit(4),
      supabase
        .from("items")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("status", "active")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(4),
      this.listCollections(workspaceId),
    ]);

    const [favorites, recentlyUpdated] = await Promise.all([
      this.hydrateItems(favRes.data || [], workspaceId),
      this.hydrateItems(updatedRes.data || [], workspaceId),
    ]);

    return {
      favorites,
      recentlyUpdated,
      collections: collections.slice(0, 6),
    };
  }

  async toggleFavorite(
    itemId: string,
    workspaceId: string,
    isFavorite: boolean
  ): Promise<ItemRow> {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("items")
      .update({
        is_favorite: isFavorite,
        updated_at: new Date().toISOString(),
      })
      .eq("id", itemId)
      .eq("workspace_id", workspaceId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to update favorite status");
    }
    return data;
  }

  async archiveItem(itemId: string, workspaceId: string): Promise<ItemRow> {
    return this.updateLifecycle(itemId, workspaceId, {
      status: "archived",
      deleted_at: null,
    });
  }

  async restoreItem(itemId: string, workspaceId: string): Promise<ItemRow> {
    return this.updateLifecycle(itemId, workspaceId, {
      status: "active",
      deleted_at: null,
    });
  }

  async trashItem(itemId: string, workspaceId: string): Promise<ItemRow> {
    return this.updateLifecycle(itemId, workspaceId, {
      deleted_at: new Date().toISOString(),
    });
  }

  async restoreFromTrash(
    itemId: string,
    workspaceId: string
  ): Promise<ItemRow> {
    return this.updateLifecycle(itemId, workspaceId, {
      deleted_at: null,
    });
  }

  private async updateLifecycle(
    itemId: string,
    workspaceId: string,
    patch: { status?: "active" | "archived" | "draft"; deleted_at?: string | null }
  ): Promise<ItemRow> {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("items")
      .update({
        ...patch,
        updated_at: new Date().toISOString(),
      })
      .eq("id", itemId)
      .eq("workspace_id", workspaceId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to update item lifecycle");
    }
    return data;
  }

  async permanentlyDeleteItem(
    itemId: string,
    workspaceId: string
  ): Promise<boolean> {
    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("items")
      .select("id, deleted_at")
      .eq("id", itemId)
      .eq("workspace_id", workspaceId)
      .single();

    if (fetchError || !existing) {
      throw new Error(fetchError?.message || "Item not found");
    }

    if (existing.deleted_at === null) {
      throw new Error("Item must be moved to Trash before permanent deletion");
    }

    const { data: assets } = await supabase
      .from("item_assets")
      .select("storage_path")
      .eq("item_id", itemId)
      .eq("workspace_id", workspaceId);

    if (assets && assets.length > 0) {
      const paths = assets.map((a) => a.storage_path).filter(Boolean);
      if (paths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from("source-assets")
          .remove(paths);
        if (storageError) {
          throw new Error(
            `Storage cleanup failed; item preserved: ${storageError.message}`
          );
        }
      }
    }

    const { error: deleteError } = await supabase
      .from("items")
      .delete()
      .eq("id", itemId)
      .eq("workspace_id", workspaceId);

    if (deleteError) {
      throw new Error(deleteError.message);
    }

    return true;
  }

  async listTags(workspaceId: string): Promise<TagWithCount[]> {
    const supabase = await createClient();
    const [tagsRes, linksRes] = await Promise.all([
      supabase
        .from("tags")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("name", { ascending: true }),
      supabase
        .from("item_tags")
        .select("tag_id")
        .eq("workspace_id", workspaceId),
    ]);

    if (tagsRes.error) throw new Error(tagsRes.error.message);

    const counts = new Map<string, number>();
    for (const link of linksRes.data || []) {
      counts.set(link.tag_id, (counts.get(link.tag_id) || 0) + 1);
    }

    return (tagsRes.data || []).map((tag) => ({
      ...tag,
      itemCount: counts.get(tag.id) || 0,
    }));
  }

  async createTag(
    workspaceId: string,
    name: string,
    color?: string | null
  ): Promise<TagRow> {
    const supabase = await createClient();
    const cleanName = name.trim();

    const { data: existing } = await supabase
      .from("tags")
      .select("id")
      .eq("workspace_id", workspaceId)
      .ilike("name", cleanName)
      .maybeSingle();

    if (existing) {
      throw new Error(`Tag "${cleanName}" already exists in this workspace`);
    }

    const { data, error } = await supabase
      .from("tags")
      .insert({
        workspace_id: workspaceId,
        name: cleanName,
        color: color ?? null,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to create tag");
    }
    return data;
  }

  async renameTag(
    tagId: string,
    workspaceId: string,
    name: string
  ): Promise<TagRow> {
    const supabase = await createClient();
    const cleanName = name.trim();

    const { data: duplicate } = await supabase
      .from("tags")
      .select("id")
      .eq("workspace_id", workspaceId)
      .ilike("name", cleanName)
      .neq("id", tagId)
      .maybeSingle();

    if (duplicate) {
      throw new Error(`Tag "${cleanName}" already exists in this workspace`);
    }

    const { data, error } = await supabase
      .from("tags")
      .update({ name: cleanName })
      .eq("id", tagId)
      .eq("workspace_id", workspaceId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to rename tag");
    }
    return data;
  }

  async deleteTag(tagId: string, workspaceId: string): Promise<boolean> {
    const supabase = await createClient();
    const { error } = await supabase
      .from("tags")
      .delete()
      .eq("id", tagId)
      .eq("workspace_id", workspaceId);

    if (error) throw new Error(error.message);
    return true;
  }

  async addTagToItem(
    itemId: string,
    tagId: string,
    workspaceId: string
  ): Promise<void> {
    const supabase = await createClient();
    const { error } = await supabase.from("item_tags").upsert(
      {
        workspace_id: workspaceId,
        item_id: itemId,
        tag_id: tagId,
      },
      { onConflict: "item_id,tag_id", ignoreDuplicates: true }
    );
    if (error) throw new Error(error.message);
  }

  async removeTagFromItem(
    itemId: string,
    tagId: string,
    workspaceId: string
  ): Promise<void> {
    const supabase = await createClient();
    const { error } = await supabase
      .from("item_tags")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("item_id", itemId)
      .eq("tag_id", tagId);
    if (error) throw new Error(error.message);
  }

  async listCollections(workspaceId: string): Promise<CollectionWithCount[]> {
    const supabase = await createClient();
    const [colsRes, linksRes] = await Promise.all([
      supabase
        .from("collections")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("updated_at", { ascending: false }),
      supabase
        .from("collection_items")
        .select("collection_id")
        .eq("workspace_id", workspaceId),
    ]);

    if (colsRes.error) throw new Error(colsRes.error.message);

    const counts = new Map<string, number>();
    for (const link of linksRes.data || []) {
      counts.set(link.collection_id, (counts.get(link.collection_id) || 0) + 1);
    }

    return (colsRes.data || []).map((col) => ({
      ...col,
      itemCount: counts.get(col.id) || 0,
    }));
  }

  async createCollection(
    workspaceId: string,
    name: string,
    description?: string | null
  ): Promise<CollectionRow> {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("collections")
      .insert({
        workspace_id: workspaceId,
        name: name.trim(),
        description: description?.trim() || null,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to create collection");
    }
    return data;
  }

  async updateCollection(
    collectionId: string,
    workspaceId: string,
    input: { name?: string; description?: string | null }
  ): Promise<CollectionRow> {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("collections")
      .update({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim() || null }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", collectionId)
      .eq("workspace_id", workspaceId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to update collection");
    }
    return data;
  }

  async deleteCollection(
    collectionId: string,
    workspaceId: string
  ): Promise<boolean> {
    const supabase = await createClient();
    const { error } = await supabase
      .from("collections")
      .delete()
      .eq("id", collectionId)
      .eq("workspace_id", workspaceId);

    if (error) throw new Error(error.message);
    return true;
  }

  async addItemToCollection(
    itemId: string,
    collectionId: string,
    workspaceId: string
  ): Promise<void> {
    const supabase = await createClient();
    const { error } = await supabase.from("collection_items").upsert(
      {
        workspace_id: workspaceId,
        collection_id: collectionId,
        item_id: itemId,
      },
      { onConflict: "collection_id,item_id", ignoreDuplicates: true }
    );
    if (error) throw new Error(error.message);
  }

  async removeItemFromCollection(
    itemId: string,
    collectionId: string,
    workspaceId: string
  ): Promise<void> {
    const supabase = await createClient();
    const { error } = await supabase
      .from("collection_items")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("collection_id", collectionId)
      .eq("item_id", itemId);
    if (error) throw new Error(error.message);
  }

  async bulkUpdateLifecycle(
    itemIds: string[],
    workspaceId: string,
    action: "archive" | "restore" | "trash"
  ): Promise<BulkActionResult> {
    const succeededIds: string[] = [];
    const failedIds: Array<{ id: string; error: string }> = [];

    for (const id of itemIds) {
      try {
        if (action === "archive") {
          await this.archiveItem(id, workspaceId);
        } else if (action === "restore") {
          await this.restoreItem(id, workspaceId);
        } else {
          await this.trashItem(id, workspaceId);
        }
        succeededIds.push(id);
      } catch (err: unknown) {
        failedIds.push({
          id,
          error: err instanceof Error ? err.message : "Operation failed",
        });
      }
    }

    return { succeededIds, failedIds };
  }

  async bulkAddTag(
    itemIds: string[],
    tagId: string,
    workspaceId: string
  ): Promise<BulkActionResult> {
    const succeededIds: string[] = [];
    const failedIds: Array<{ id: string; error: string }> = [];

    for (const id of itemIds) {
      try {
        await this.addTagToItem(id, tagId, workspaceId);
        succeededIds.push(id);
      } catch (err: unknown) {
        failedIds.push({
          id,
          error: err instanceof Error ? err.message : "Failed to attach tag",
        });
      }
    }

    return { succeededIds, failedIds };
  }

  async bulkAddToCollection(
    itemIds: string[],
    collectionId: string,
    workspaceId: string
  ): Promise<BulkActionResult> {
    const succeededIds: string[] = [];
    const failedIds: Array<{ id: string; error: string }> = [];

    for (const id of itemIds) {
      try {
        await this.addItemToCollection(id, collectionId, workspaceId);
        succeededIds.push(id);
      } catch (err: unknown) {
        failedIds.push({
          id,
          error:
            err instanceof Error ? err.message : "Failed to add to collection",
        });
      }
    }

    return { succeededIds, failedIds };
  }
}
