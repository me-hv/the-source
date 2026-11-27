"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  LayoutGrid,
  List,
  Star,
  Tag as TagIcon,
  Folder,
  Plus,
  Loader2,
  AlertCircle,
  Archive,
  RotateCcw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { toast } from "sonner";
import {
  queryArchiveAction,
  toggleFavoriteAction,
  archiveItemAction,
  restoreItemAction,
  trashItemAction,
  restoreFromTrashAction,
  permanentlyDeleteItemAction,
  bulkUpdateLifecycleAction,
  bulkAddTagAction,
  bulkAddToCollectionAction,
} from "../actions";
import { ArchiveItemCard } from "./archive-item-card";
import { TagManagerDialog } from "./tag-manager-dialog";
import { CollectionManagerDialog } from "./collection-manager-dialog";
import type {
  ArchiveContentTypeFilter,
  ArchiveItem,
  ArchiveQueryParams,
  ArchiveQueryResult,
  ArchiveSortOption,
  ArchiveStatusFilter,
  CollectionWithCount,
  TagWithCount,
} from "../types";

interface ArchiveBrowserProps {
  initialData: ArchiveQueryResult;
  initialParams: ArchiveQueryParams;
  tags: TagWithCount[];
  collections: CollectionWithCount[];
}

function buildQueryString(params: ArchiveQueryParams): string {
  const sp = new URLSearchParams();
  if (params.query) sp.set("q", params.query);
  if (params.contentType) sp.set("type", params.contentType);
  if (params.status && params.status !== "active") sp.set("status", params.status);
  if (params.favoriteOnly) sp.set("fav", "1");
  if (params.tagId) sp.set("tag", params.tagId);
  if (params.collectionId) sp.set("collection", params.collectionId);
  if (params.dateFrom) sp.set("from", params.dateFrom);
  if (params.dateTo) sp.set("to", params.dateTo);
  if (params.sort && params.sort !== "created_desc") sp.set("sort", params.sort);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  return sp.toString();
}

export function ArchiveBrowser({
  initialData,
  initialParams,
  tags,
  collections,
}: ArchiveBrowserProps) {
  const router = useRouter();
  const openQuickCapture = useWorkspaceStore((s) => s.openQuickCapture);

  const [data, setData] = React.useState<ArchiveQueryResult>(initialData);
  const [params, setParams] = React.useState<ArchiveQueryParams>(initialParams);
  const [searchInput, setSearchInput] = React.useState(initialParams.query || "");
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid");
  const [showFilters, setShowFilters] = React.useState(
    Boolean(
      initialParams.contentType ||
        initialParams.favoriteOnly ||
        initialParams.tagId ||
        initialParams.collectionId ||
        initialParams.dateFrom ||
        initialParams.dateTo
    )
  );
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [tagDialogOpen, setTagDialogOpen] = React.useState(false);
  const [collectionDialogOpen, setCollectionDialogOpen] = React.useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] =
    React.useState<ArchiveItem | null>(null);
  const [isDeletingForever, setIsDeletingForever] = React.useState(false);
  const [bulkTagId, setBulkTagId] = React.useState("");
  const [bulkCollectionId, setBulkCollectionId] = React.useState("");
  const [isBulkRunning, setIsBulkRunning] = React.useState(false);

  const fetchArchive = React.useCallback(async (nextParams: ArchiveQueryParams) => {
    setIsLoading(true);
    setError(null);

    const qs = buildQueryString(nextParams);
    if (typeof window !== "undefined") {
      const nextUrl = qs ? `/archive?${qs}` : "/archive";
      window.history.replaceState(null, "", nextUrl);
    }

    const res = await queryArchiveAction(nextParams);
    setIsLoading(false);

    if (res.success && res.data) {
      setData(res.data);
      setSelectedIds(new Set());
    } else {
      setError(res.error || "Failed to load archive");
    }
  }, []);

  // Debounced search effect
  const isFirstRender = React.useRef(true);
  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timer = setTimeout(() => {
      const trimmed = searchInput.trim() || undefined;
      if (trimmed === params.query) return;
      const nextParams: ArchiveQueryParams = {
        ...params,
        query: trimmed,
        page: 1,
      };
      setParams(nextParams);
      void fetchArchive(nextParams);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, params, fetchArchive]);

  const applyFilter = (patch: Partial<ArchiveQueryParams>) => {
    const nextParams: ArchiveQueryParams = {
      ...params,
      ...patch,
      page: patch.page ?? 1,
    };
    setParams(nextParams);
    void fetchArchive(nextParams);
  };

  const clearAllFilters = () => {
    setSearchInput("");
    const reset: ArchiveQueryParams = {
      status: params.status || "active",
      sort: "created_desc",
      page: 1,
      pageSize: params.pageSize || 24,
    };
    setParams(reset);
    void fetchArchive(reset);
  };

  const handleToggleFavorite = async (item: ArchiveItem) => {
    const nextValue = !item.is_favorite;
    // Optimistic update
    setData((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === item.id ? { ...it, is_favorite: nextValue } : it
      ),
    }));

    const res = await toggleFavoriteAction(item.id, nextValue);
    if (!res.success) {
      // Rollback on failure
      setData((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.id === item.id ? { ...it, is_favorite: !nextValue } : it
        ),
      }));
      toast.error(res.error || "Failed to update favorite");
    }
  };

  const handleLifecycle = async (
    action: "archive" | "restore" | "trash" | "restoreFromTrash",
    item: ArchiveItem
  ) => {
    const fn =
      action === "archive"
        ? archiveItemAction
        : action === "restore"
          ? restoreItemAction
          : action === "trash"
            ? trashItemAction
            : restoreFromTrashAction;

    const res = await fn(item.id);
    if (res.success) {
      toast.success(
        action === "archive"
          ? "Moved to Archive"
          : action === "restore"
            ? "Restored to Active"
            : action === "trash"
              ? "Moved to Trash"
              : "Restored from Trash"
      );
      void fetchArchive(params);
      router.refresh();
    } else {
      toast.error(res.error || "Action failed");
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!confirmDeleteItem) return;
    setIsDeletingForever(true);
    const res = await permanentlyDeleteItemAction(confirmDeleteItem.id);
    setIsDeletingForever(false);

    if (res.success) {
      toast.success("Item permanently deleted");
      setConfirmDeleteItem(null);
      void fetchArchive(params);
      router.refresh();
    } else {
      toast.error(res.error || "Permanent deletion failed");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllOnPage = () => {
    setSelectedIds(new Set(data.items.map((it) => it.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleBulkLifecycle = async (action: "archive" | "restore" | "trash") => {
    if (selectedIds.size === 0) return;
    setIsBulkRunning(true);
    const res = await bulkUpdateLifecycleAction(Array.from(selectedIds), action);
    setIsBulkRunning(false);

    if (res.success && res.result) {
      const { succeededIds, failedIds } = res.result;
      if (failedIds.length > 0) {
        toast.warning(
          `Updated ${succeededIds.length} items; ${failedIds.length} failed.`
        );
      } else {
        toast.success(`Updated ${succeededIds.length} items`);
      }
      void fetchArchive(params);
      router.refresh();
    } else {
      toast.error(res.error || "Bulk update failed");
    }
  };

  const handleBulkTag = async (tagId: string) => {
    if (!tagId || selectedIds.size === 0) return;
    setIsBulkRunning(true);
    const res = await bulkAddTagAction(Array.from(selectedIds), tagId);
    setIsBulkRunning(false);
    setBulkTagId("");

    if (res.success && res.result) {
      toast.success(`Tagged ${res.result.succeededIds.length} items`);
      void fetchArchive(params);
      router.refresh();
    } else {
      toast.error(res.error || "Failed to apply tag");
    }
  };

  const handleBulkCollection = async (collectionId: string) => {
    if (!collectionId || selectedIds.size === 0) return;
    setIsBulkRunning(true);
    const res = await bulkAddToCollectionAction(
      Array.from(selectedIds),
      collectionId
    );
    setIsBulkRunning(false);
    setBulkCollectionId("");

    if (res.success && res.result) {
      toast.success(
        `Added ${res.result.succeededIds.length} items to collection`
      );
      void fetchArchive(params);
      router.refresh();
    } else {
      toast.error(res.error || "Failed to add to collection");
    }
  };

  const hasActiveFilters = Boolean(
    params.query ||
      params.contentType ||
      params.favoriteOnly ||
      params.tagId ||
      params.collectionId ||
      params.dateFrom ||
      params.dateTo
  );

  const currentStatus: ArchiveStatusFilter = params.status || "active";
  const backQueryString = buildQueryString(params);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border/60 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-primary">
            Sovereign Vault
          </span>
          <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            Creative Archive
          </h1>
          <p className="text-xs text-muted-foreground">
            Browse, search, curate, and preserve everything captured in your studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTagDialogOpen(true)}
            className="text-xs gap-1.5"
          >
            <TagIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Tags ({tags.length})</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCollectionDialogOpen(true)}
            className="text-xs gap-1.5"
          >
            <Folder className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Collections ({collections.length})</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => openQuickCapture("text")}
            className="text-xs uppercase tracking-wider gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Capture</span>
          </Button>
        </div>
      </div>

      {/* Status Tabs + Search + View Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Status Tabs */}
        <div className="inline-flex rounded-md border border-border bg-muted/40 p-1 self-start">
          {(
            [
              { id: "active", label: "Active" },
              { id: "archived", label: "Archived" },
              { id: "trashed", label: "Trash" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => applyFilter({ status: tab.id })}
              className={cn(
                "rounded px-3 py-1 text-xs font-medium transition-colors",
                currentStatus === tab.id
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search & Controls */}
        <div className="flex flex-1 flex-wrap items-center gap-2 lg:max-w-xl lg:justify-end">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search titles, lyrics, notes, links..."
              aria-label="Search archive"
              className="h-9 pl-9 pr-8 text-xs"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  applyFilter({ query: undefined });
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Button
            type="button"
            variant={showFilters ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowFilters((v) => !v)}
            className="h-9 text-xs gap-1.5"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
          </Button>

          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "rounded p-1.5 transition-colors",
                viewMode === "grid"
                  ? "bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "rounded p-1.5 transition-colors",
                viewMode === "list"
                  ? "bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Composable Filter & Sort Panel */}
      {showFilters && (
        <div className="rounded-lg border border-border/70 bg-card/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Content Type Pills */}
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
              Type:
            </span>
            {(
              [
                { id: undefined, label: "All" },
                { id: "text", label: "Text" },
                { id: "audio", label: "Audio" },
                { id: "image", label: "Image" },
                { id: "file", label: "File" },
                { id: "link", label: "Link" },
              ] as Array<{
                id: ArchiveContentTypeFilter | undefined;
                label: string;
              }>
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => applyFilter({ contentType: opt.id })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                  params.contentType === opt.id
                    ? "border-primary/60 bg-primary/15 text-primary font-medium"
                    : "border-border/70 bg-background/40 text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                applyFilter({ favoriteOnly: !params.favoriteOnly })
              }
              className={cn(
                "ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                params.favoriteOnly
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-300 font-medium"
                  : "border-border/70 bg-background/40 text-muted-foreground hover:text-foreground"
              )}
            >
              <Star
                className={cn(
                  "h-3 w-3",
                  params.favoriteOnly && "fill-amber-400 text-amber-400"
                )}
              />
              Favorites Only
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {/* Tag Filter */}
            <select
              aria-label="Filter by tag"
              value={params.tagId || ""}
              onChange={(e) =>
                applyFilter({ tagId: e.target.value || undefined })
              }
              className="h-8 rounded-md border border-border bg-input/50 px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">All Tags</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  #{tag.name} ({tag.itemCount})
                </option>
              ))}
            </select>

            {/* Collection Filter */}
            <select
              aria-label="Filter by collection"
              value={params.collectionId || ""}
              onChange={(e) =>
                applyFilter({ collectionId: e.target.value || undefined })
              }
              className="h-8 rounded-md border border-border bg-input/50 px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">All Collections</option>
              {collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name} ({col.itemCount})
                </option>
              ))}
            </select>

            {/* Date From */}
            <Input
              type="date"
              aria-label="From date"
              value={params.dateFrom || ""}
              onChange={(e) =>
                applyFilter({ dateFrom: e.target.value || undefined })
              }
              className="h-8 text-xs"
            />

            {/* Date To */}
            <Input
              type="date"
              aria-label="To date"
              value={params.dateTo || ""}
              onChange={(e) =>
                applyFilter({ dateTo: e.target.value || undefined })
              }
              className="h-8 text-xs"
            />

            {/* Sort */}
            <select
              aria-label="Sort archive"
              value={params.sort || "created_desc"}
              onChange={(e) =>
                applyFilter({ sort: e.target.value as ArchiveSortOption })
              }
              className="h-8 rounded-md border border-border bg-input/50 px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="created_desc">Recently Created</option>
              <option value="updated_desc">Recently Updated</option>
              <option value="created_asc">Oldest First</option>
              <option value="title_asc">Title A–Z</option>
              <option value="title_desc">Title Z–A</option>
            </select>
          </div>

          {hasActiveFilters && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Clear All Filters
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2.5">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-medium text-foreground">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={selectAllOnPage}
              className="text-[11px] text-primary hover:underline"
            >
              Select all on page
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentStatus !== "archived" && currentStatus !== "trashed" && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBulkRunning}
                onClick={() => handleBulkLifecycle("archive")}
                className="h-7 text-[11px] gap-1"
              >
                <Archive className="h-3 w-3" />
                Archive
              </Button>
            )}

            {currentStatus !== "active" && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBulkRunning}
                onClick={() => handleBulkLifecycle("restore")}
                className="h-7 text-[11px] gap-1"
              >
                <RotateCcw className="h-3 w-3" />
                Restore
              </Button>
            )}

            {currentStatus !== "trashed" && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBulkRunning}
                onClick={() => handleBulkLifecycle("trash")}
                className="h-7 text-[11px] gap-1 text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3 w-3" />
                Move to Trash
              </Button>
            )}

            {tags.length > 0 && (
              <select
                aria-label="Bulk add tag"
                value={bulkTagId}
                disabled={isBulkRunning}
                onChange={(e) => {
                  setBulkTagId(e.target.value);
                  void handleBulkTag(e.target.value);
                }}
                className="h-7 rounded border border-border bg-card px-2 text-[11px] text-foreground"
              >
                <option value="">+ Add Tag...</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{t.name}
                  </option>
                ))}
              </select>
            )}

            {collections.length > 0 && (
              <select
                aria-label="Bulk add to collection"
                value={bulkCollectionId}
                disabled={isBulkRunning}
                onChange={(e) => {
                  setBulkCollectionId(e.target.value);
                  void handleBulkCollection(e.target.value);
                }}
                className="h-7 rounded border border-border bg-card px-2 text-[11px] text-foreground"
              >
                <option value="">+ Add to Collection...</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {data.total} {data.total === 1 ? "item" : "items"}
          {params.query ? ` matching "${params.query}"` : ""}
        </span>
        {isLoading && (
          <span className="inline-flex items-center gap-1.5 text-primary">
            <Loader2 className="h-3 w-3 animate-spin" />
            Updating...
          </span>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fetchArchive(params)}
            className="h-7 text-xs"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Loading Skeletons */}
      {isLoading && data.items.length === 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-lg border border-border/50 bg-card/50 p-4"
            />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        /* Empty / No-Results State */
        <div className="rounded-lg border border-dashed border-border/70 bg-background/30 p-10 text-center space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {hasActiveFilters
              ? "No matching items found"
              : currentStatus === "trashed"
                ? "Trash is empty"
                : currentStatus === "archived"
                  ? "No archived items"
                  : "Your archive is empty"}
          </p>
          <p className="mx-auto max-w-md text-xs text-muted-foreground leading-relaxed">
            {hasActiveFilters
              ? "Try adjusting your search query or clearing your active filters."
              : currentStatus === "active"
                ? "Capture a lyrical draft, voice take, image, document, or inspiration link to begin building your creative archive."
                : "Items you move here will appear in this view."}
          </p>
          <div className="pt-2 flex justify-center gap-2">
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearAllFilters}
                className="text-xs"
              >
                Clear All Filters
              </Button>
            ) : (
              currentStatus === "active" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openQuickCapture("text")}
                  className="text-xs uppercase tracking-wider"
                >
                  Open Quick Capture
                </Button>
              )
            )}
          </div>
        </div>
      ) : (
        /* Items Grid or List */
        <div
          className={
            viewMode === "grid"
              ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              : "space-y-2"
          }
        >
          {data.items.map((item) => (
            <ArchiveItemCard
              key={item.id}
              item={item}
              viewMode={viewMode}
              selected={selectedIds.has(item.id)}
              onToggleSelect={toggleSelect}
              onToggleFavorite={handleToggleFavorite}
              onArchive={(it) => handleLifecycle("archive", it)}
              onRestore={(it) => handleLifecycle("restore", it)}
              onTrash={(it) => handleLifecycle("trash", it)}
              onRestoreFromTrash={(it) =>
                handleLifecycle("restoreFromTrash", it)
              }
              onRequestPermanentDelete={(it) => setConfirmDeleteItem(it)}
              backQueryString={backQueryString}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {data.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border/60 pt-4 text-xs text-muted-foreground">
          <span>
            Page {data.page} of {data.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={data.page <= 1 || isLoading}
              onClick={() => applyFilter({ page: data.page - 1 })}
              className="h-8 text-xs gap-1"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={data.page >= data.totalPages || isLoading}
              onClick={() => applyFilter({ page: data.page + 1 })}
              className="h-8 text-xs gap-1"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Tag Manager Modal */}
      <TagManagerDialog
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        tags={tags}
        onTagsChanged={() => {
          router.refresh();
          void fetchArchive(params);
        }}
      />

      {/* Collection Manager Modal */}
      <CollectionManagerDialog
        open={collectionDialogOpen}
        onOpenChange={setCollectionDialogOpen}
        collections={collections}
        onCollectionsChanged={() => {
          router.refresh();
          void fetchArchive(params);
        }}
        onSelectCollection={(collectionId) => {
          setShowFilters(true);
          applyFilter({ collectionId });
        }}
      />

      {/* Permanent Deletion Confirmation Dialog */}
      <Dialog
        open={confirmDeleteItem !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteItem(null);
        }}
      >
        <DialogContent className="max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-sm text-destructive">
              Permanently Delete Capture?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              This will permanently remove{" "}
              <span className="font-medium text-foreground">
                {confirmDeleteItem?.title || "Untitled"}
              </span>{" "}
              and any attached private storage file. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDeleteItem(null)}
              disabled={isDeletingForever}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleConfirmPermanentDelete}
              disabled={isDeletingForever}
              className="text-xs"
            >
              {isDeletingForever ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete Forever"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
