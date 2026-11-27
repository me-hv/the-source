import fs from "fs";
import path from "path";
import crypto from "crypto";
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

interface ItemTagRecord {
  workspace_id: string;
  item_id: string;
  tag_id: string;
  created_at: string;
}

interface CollectionItemRecord {
  workspace_id: string;
  collection_id: string;
  item_id: string;
  position: number;
  added_at: string;
}

interface LocalArchiveStore {
  items: ItemRow[];
  assets: ItemAssetRow[];
  tags?: TagRow[];
  itemTags?: ItemTagRecord[];
  collections?: CollectionRow[];
  collectionItems?: CollectionItemRecord[];
}

function getStorageDir(): string {
  return process.env.LOCAL_STORAGE_DIR || path.join(process.cwd(), ".local-storage");
}

function getDataFile(): string {
  return path.join(getStorageDir(), "data.json");
}

function getAssetsDir(): string {
  return path.join(getStorageDir(), "assets");
}

function readStore(): Required<LocalArchiveStore> {
  const storageDir = getStorageDir();
  const assetsDir = getAssetsDir();
  const dataFile = getDataFile();
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }
  if (!fs.existsSync(dataFile)) {
    const initial: Required<LocalArchiveStore> = {
      items: [],
      assets: [],
      tags: [],
      itemTags: [],
      collections: [],
      collectionItems: [],
    };
    fs.writeFileSync(dataFile, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }

  try {
    const raw = fs.readFileSync(dataFile, "utf-8");
    const parsed = JSON.parse(raw) as LocalArchiveStore;
    return {
      items: parsed.items || [],
      assets: parsed.assets || [],
      tags: parsed.tags || [],
      itemTags: parsed.itemTags || [],
      collections: parsed.collections || [],
      collectionItems: parsed.collectionItems || [],
    };
  } catch {
    return {
      items: [],
      assets: [],
      tags: [],
      itemTags: [],
      collections: [],
      collectionItems: [],
    };
  }
}

function writeStore(data: Required<LocalArchiveStore>): void {
  const storageDir = getStorageDir();
  const dataFile = getDataFile();
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
  const tempFile = `${dataFile}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tempFile, dataFile);
}

function hydrateItem(
  item: ItemRow,
  store: Required<LocalArchiveStore>
): ArchiveItem {
  const asset =
    store.assets.find(
      (a) => a.item_id === item.id && a.workspace_id === item.workspace_id
    ) || null;
  const signedUrl = asset?.storage_path
    ? `/api/local-storage/content?path=${encodeURIComponent(asset.storage_path)}`
    : null;

  const tagIds = new Set(
    store.itemTags
      .filter(
        (it) => it.item_id === item.id && it.workspace_id === item.workspace_id
      )
      .map((it) => it.tag_id)
  );
  const tags = store.tags.filter(
    (t) => t.workspace_id === item.workspace_id && tagIds.has(t.id)
  );

  const colIds = new Set(
    store.collectionItems
      .filter(
        (ci) => ci.item_id === item.id && ci.workspace_id === item.workspace_id
      )
      .map((ci) => ci.collection_id)
  );
  const collections = store.collections.filter(
    (c) => c.workspace_id === item.workspace_id && colIds.has(c.id)
  );

  return {
    ...item,
    asset,
    signedUrl,
    tags,
    collections,
  };
}

export class LocalArchiveRepository implements ArchiveRepository {
  async queryItems(
    workspaceId: string,
    params: ArchiveQueryParams
  ): Promise<ArchiveQueryResult> {
    const store = readStore();
    const status = params.status || "active";
    const sort = params.sort || "created_desc";
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(60, Math.max(1, params.pageSize || 24));
    const q = params.query?.trim().toLowerCase();

    let filtered = store.items.filter((it) => it.workspace_id === workspaceId);

    // Status & Trash filter
    if (status === "trashed") {
      filtered = filtered.filter((it) => it.deleted_at !== null);
    } else {
      filtered = filtered.filter(
        (it) => it.deleted_at === null && it.status === status
      );
    }

    if (params.contentType) {
      filtered = filtered.filter((it) => it.content_type === params.contentType);
    }

    if (params.favoriteOnly) {
      filtered = filtered.filter((it) => it.is_favorite === true);
    }

    if (params.tagId) {
      const matchingItemIds = new Set(
        store.itemTags
          .filter(
            (it) => it.workspace_id === workspaceId && it.tag_id === params.tagId
          )
          .map((it) => it.item_id)
      );
      filtered = filtered.filter((it) => matchingItemIds.has(it.id));
    }

    if (params.collectionId) {
      const matchingItemIds = new Set(
        store.collectionItems
          .filter(
            (ci) =>
              ci.workspace_id === workspaceId &&
              ci.collection_id === params.collectionId
          )
          .map((ci) => ci.item_id)
      );
      filtered = filtered.filter((it) => matchingItemIds.has(it.id));
    }

    if (params.dateFrom) {
      const fromTime = new Date(params.dateFrom).getTime();
      if (!Number.isNaN(fromTime)) {
        filtered = filtered.filter(
          (it) => new Date(it.created_at).getTime() >= fromTime
        );
      }
    }

    if (params.dateTo) {
      const toTime = new Date(`${params.dateTo}T23:59:59.999Z`).getTime();
      if (!Number.isNaN(toTime)) {
        filtered = filtered.filter(
          (it) => new Date(it.created_at).getTime() <= toTime
        );
      }
    }

    if (q) {
      filtered = filtered.filter((it) => {
        const meta = (it.metadata || {}) as Record<string, unknown>;
        const desc = typeof meta.description === "string" ? meta.description : "";
        return (
          it.title.toLowerCase().includes(q) ||
          (it.content || "").toLowerCase().includes(q) ||
          (it.content_markdown || "").toLowerCase().includes(q) ||
          desc.toLowerCase().includes(q)
        );
      });
    }

    // Sorting
    filtered.sort((a, b) => {
      switch (sort) {
        case "updated_desc":
          return (
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
        case "created_asc":
          return (
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
        case "title_asc":
          return (a.title || "").localeCompare(b.title || "");
        case "title_desc":
          return (b.title || "").localeCompare(a.title || "");
        case "created_desc":
        default:
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
      }
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);

    return {
      items: paged.map((it) => hydrateItem(it, store)),
      total,
      page: safePage,
      pageSize,
      totalPages,
    };
  }

  async getItemDetail(
    itemId: string,
    workspaceId: string
  ): Promise<ArchiveItem | null> {
    const store = readStore();
    const item = store.items.find(
      (it) => it.id === itemId && it.workspace_id === workspaceId
    );
    if (!item) return null;
    return hydrateItem(item, store);
  }

  async getOverviewHighlights(workspaceId: string): Promise<OverviewHighlights> {
    const store = readStore();
    const activeItems = store.items.filter(
      (it) =>
        it.workspace_id === workspaceId &&
        it.deleted_at === null &&
        it.status === "active"
    );

    const favorites = activeItems
      .filter((it) => it.is_favorite)
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .slice(0, 4)
      .map((it) => hydrateItem(it, store));

    const recentlyUpdated = [...activeItems]
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .slice(0, 4)
      .map((it) => hydrateItem(it, store));

    const collections = await this.listCollections(workspaceId);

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
    const store = readStore();
    const index = store.items.findIndex(
      (it) => it.id === itemId && it.workspace_id === workspaceId
    );
    if (index === -1) throw new Error("Item not found in workspace");

    store.items[index] = {
      ...store.items[index],
      is_favorite: isFavorite,
      updated_at: new Date().toISOString(),
    };
    writeStore(store);
    return store.items[index];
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

  private updateLifecycle(
    itemId: string,
    workspaceId: string,
    patch: Partial<ItemRow>
  ): ItemRow {
    const store = readStore();
    const index = store.items.findIndex(
      (it) => it.id === itemId && it.workspace_id === workspaceId
    );
    if (index === -1) throw new Error("Item not found in workspace");

    store.items[index] = {
      ...store.items[index],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    writeStore(store);
    return store.items[index];
  }

  async permanentlyDeleteItem(
    itemId: string,
    workspaceId: string
  ): Promise<boolean> {
    const store = readStore();
    const item = store.items.find(
      (it) => it.id === itemId && it.workspace_id === workspaceId
    );
    if (!item) return false;
    if (item.deleted_at === null) {
      throw new Error("Item must be moved to Trash before permanent deletion");
    }

    const itemAssets = store.assets.filter(
      (a) => a.item_id === itemId && a.workspace_id === workspaceId
    );
    for (const asset of itemAssets) {
      const fullDiskPath = path.join(getAssetsDir(), asset.storage_path);
      if (fs.existsSync(fullDiskPath)) {
        fs.unlinkSync(fullDiskPath);
      }
    }

    store.assets = store.assets.filter(
      (a) => !(a.item_id === itemId && a.workspace_id === workspaceId)
    );
    store.itemTags = store.itemTags.filter(
      (it) => !(it.item_id === itemId && it.workspace_id === workspaceId)
    );
    store.collectionItems = store.collectionItems.filter(
      (ci) => !(ci.item_id === itemId && ci.workspace_id === workspaceId)
    );
    store.items = store.items.filter(
      (it) => !(it.id === itemId && it.workspace_id === workspaceId)
    );
    writeStore(store);
    return true;
  }

  async listTags(workspaceId: string): Promise<TagWithCount[]> {
    const store = readStore();
    const activeItemIds = new Set(
      store.items
        .filter((it) => it.workspace_id === workspaceId && it.deleted_at === null)
        .map((it) => it.id)
    );

    return store.tags
      .filter((t) => t.workspace_id === workspaceId)
      .map((tag) => ({
        ...tag,
        itemCount: store.itemTags.filter(
          (it) =>
            it.workspace_id === workspaceId &&
            it.tag_id === tag.id &&
            activeItemIds.has(it.item_id)
        ).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async createTag(
    workspaceId: string,
    name: string,
    color?: string | null
  ): Promise<TagRow> {
    const store = readStore();
    const cleanName = name.trim();
    const duplicate = store.tags.find(
      (t) =>
        t.workspace_id === workspaceId &&
        t.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Tag "${cleanName}" already exists in this workspace`);
    }

    const newTag: TagRow = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      name: cleanName,
      color: color ?? null,
      created_at: new Date().toISOString(),
    };
    store.tags.push(newTag);
    writeStore(store);
    return newTag;
  }

  async renameTag(
    tagId: string,
    workspaceId: string,
    name: string
  ): Promise<TagRow> {
    const store = readStore();
    const cleanName = name.trim();
    const index = store.tags.findIndex(
      (t) => t.id === tagId && t.workspace_id === workspaceId
    );
    if (index === -1) throw new Error("Tag not found in workspace");

    const duplicate = store.tags.find(
      (t) =>
        t.workspace_id === workspaceId &&
        t.id !== tagId &&
        t.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Tag "${cleanName}" already exists in this workspace`);
    }

    store.tags[index] = {
      ...store.tags[index],
      name: cleanName,
    };
    writeStore(store);
    return store.tags[index];
  }

  async deleteTag(tagId: string, workspaceId: string): Promise<boolean> {
    const store = readStore();
    const exists = store.tags.some(
      (t) => t.id === tagId && t.workspace_id === workspaceId
    );
    if (!exists) return false;

    store.itemTags = store.itemTags.filter(
      (it) => !(it.tag_id === tagId && it.workspace_id === workspaceId)
    );
    store.tags = store.tags.filter(
      (t) => !(t.id === tagId && t.workspace_id === workspaceId)
    );
    writeStore(store);
    return true;
  }

  async addTagToItem(
    itemId: string,
    tagId: string,
    workspaceId: string
  ): Promise<void> {
    const store = readStore();
    const itemOk = store.items.some(
      (it) => it.id === itemId && it.workspace_id === workspaceId
    );
    const tagOk = store.tags.some(
      (t) => t.id === tagId && t.workspace_id === workspaceId
    );
    if (!itemOk || !tagOk) {
      throw new Error("Item or tag not found in workspace");
    }

    const exists = store.itemTags.some(
      (it) =>
        it.item_id === itemId &&
        it.tag_id === tagId &&
        it.workspace_id === workspaceId
    );
    if (!exists) {
      store.itemTags.push({
        workspace_id: workspaceId,
        item_id: itemId,
        tag_id: tagId,
        created_at: new Date().toISOString(),
      });
      writeStore(store);
    }
  }

  async removeTagFromItem(
    itemId: string,
    tagId: string,
    workspaceId: string
  ): Promise<void> {
    const store = readStore();
    store.itemTags = store.itemTags.filter(
      (it) =>
        !(
          it.item_id === itemId &&
          it.tag_id === tagId &&
          it.workspace_id === workspaceId
        )
    );
    writeStore(store);
  }

  async listCollections(workspaceId: string): Promise<CollectionWithCount[]> {
    const store = readStore();
    const activeItemIds = new Set(
      store.items
        .filter((it) => it.workspace_id === workspaceId && it.deleted_at === null)
        .map((it) => it.id)
    );

    return store.collections
      .filter((c) => c.workspace_id === workspaceId)
      .map((col) => ({
        ...col,
        itemCount: store.collectionItems.filter(
          (ci) =>
            ci.workspace_id === workspaceId &&
            ci.collection_id === col.id &&
            activeItemIds.has(ci.item_id)
        ).length,
      }))
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
  }

  async createCollection(
    workspaceId: string,
    name: string,
    description?: string | null
  ): Promise<CollectionRow> {
    const store = readStore();
    const now = new Date().toISOString();
    const newCollection: CollectionRow = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      name: name.trim(),
      description: description?.trim() || null,
      parent_id: null,
      cover_asset_id: null,
      created_at: now,
      updated_at: now,
    };
    store.collections.push(newCollection);
    writeStore(store);
    return newCollection;
  }

  async updateCollection(
    collectionId: string,
    workspaceId: string,
    input: { name?: string; description?: string | null }
  ): Promise<CollectionRow> {
    const store = readStore();
    const index = store.collections.findIndex(
      (c) => c.id === collectionId && c.workspace_id === workspaceId
    );
    if (index === -1) throw new Error("Collection not found in workspace");

    store.collections[index] = {
      ...store.collections[index],
      name:
        input.name !== undefined
          ? input.name.trim()
          : store.collections[index].name,
      description:
        input.description !== undefined
          ? input.description?.trim() || null
          : store.collections[index].description,
      updated_at: new Date().toISOString(),
    };
    writeStore(store);
    return store.collections[index];
  }

  async deleteCollection(
    collectionId: string,
    workspaceId: string
  ): Promise<boolean> {
    const store = readStore();
    const exists = store.collections.some(
      (c) => c.id === collectionId && c.workspace_id === workspaceId
    );
    if (!exists) return false;

    store.collectionItems = store.collectionItems.filter(
      (ci) =>
        !(ci.collection_id === collectionId && ci.workspace_id === workspaceId)
    );
    store.collections = store.collections.filter(
      (c) => !(c.id === collectionId && c.workspace_id === workspaceId)
    );
    writeStore(store);
    return true;
  }

  async addItemToCollection(
    itemId: string,
    collectionId: string,
    workspaceId: string
  ): Promise<void> {
    const store = readStore();
    const itemOk = store.items.some(
      (it) => it.id === itemId && it.workspace_id === workspaceId
    );
    const colOk = store.collections.some(
      (c) => c.id === collectionId && c.workspace_id === workspaceId
    );
    if (!itemOk || !colOk) {
      throw new Error("Item or collection not found in workspace");
    }

    const exists = store.collectionItems.some(
      (ci) =>
        ci.item_id === itemId &&
        ci.collection_id === collectionId &&
        ci.workspace_id === workspaceId
    );
    if (!exists) {
      store.collectionItems.push({
        workspace_id: workspaceId,
        collection_id: collectionId,
        item_id: itemId,
        position: 0,
        added_at: new Date().toISOString(),
      });
      writeStore(store);
    }
  }

  async removeItemFromCollection(
    itemId: string,
    collectionId: string,
    workspaceId: string
  ): Promise<void> {
    const store = readStore();
    store.collectionItems = store.collectionItems.filter(
      (ci) =>
        !(
          ci.item_id === itemId &&
          ci.collection_id === collectionId &&
          ci.workspace_id === workspaceId
        )
    );
    writeStore(store);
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
