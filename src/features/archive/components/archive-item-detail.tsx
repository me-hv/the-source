"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Star,
  Archive,
  RotateCcw,
  Trash2,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  Tag as TagIcon,
  Folder,
  Plus,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { TiptapEditor } from "@/features/capture/components/tiptap-editor";
import { updateCaptureAction } from "@/features/capture/actions";
import {
  toggleFavoriteAction,
  archiveItemAction,
  restoreItemAction,
  trashItemAction,
  restoreFromTrashAction,
  permanentlyDeleteItemAction,
  createTagAction,
  addTagToItemAction,
  removeTagFromItemAction,
  createCollectionAction,
  addItemToCollectionAction,
  removeItemFromCollectionAction,
} from "../actions";
import { toast } from "sonner";
import type { ArchiveItem, CollectionWithCount, TagWithCount } from "../types";

interface ArchiveItemDetailProps {
  item: ArchiveItem;
  allTags: TagWithCount[];
  allCollections: CollectionWithCount[];
  backQueryString?: string;
}

export function ArchiveItemDetail({
  item: initialItem,
  allTags: initialAllTags,
  allCollections: initialAllCollections,
  backQueryString,
}: ArchiveItemDetailProps) {
  const router = useRouter();
  const [item, setItem] = React.useState<ArchiveItem>(initialItem);
  const [allTags, setAllTags] = React.useState<TagWithCount[]>(initialAllTags);
  const [allCollections, setAllCollections] = React.useState<
    CollectionWithCount[]
  >(initialAllCollections);

  const meta = (item.metadata || {}) as Record<string, unknown>;
  const [title, setTitle] = React.useState(item.title || "");
  const [content, setContent] = React.useState(item.content || "");
  const [richContent, setRichContent] = React.useState<Record<string, unknown>>(
    item.rich_content &&
      typeof item.rich_content === "object" &&
      !Array.isArray(item.rich_content)
      ? (item.rich_content as Record<string, unknown>)
      : {}
  );
  const [contentMarkdown, setContentMarkdown] = React.useState(
    item.content_markdown || ""
  );
  const [description, setDescription] = React.useState(
    typeof meta.description === "string" ? meta.description : ""
  );

  const [saveState, setSaveState] = React.useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // Tag picker state
  const [tagSearch, setTagSearch] = React.useState("");
  const [tagBusy, setTagBusy] = React.useState(false);

  // Collection picker state
  const [newColName, setNewColName] = React.useState("");
  const [colBusy, setColBusy] = React.useState(false);

  // Delete confirmation
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deletingForever, setDeletingForever] = React.useState(false);

  const backHref = backQueryString ? `/archive?${backQueryString}` : "/archive";
  const isTrashed = item.deleted_at !== null;
  const isArchived = !isTrashed && item.status === "archived";
  const isTextNote = item.content_type === "text";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveState("saving");
    setSaveError(null);

    try {
      const existingMeta =
        item.metadata &&
        typeof item.metadata === "object" &&
        !Array.isArray(item.metadata)
          ? (item.metadata as Record<string, unknown>)
          : {};

      const res = await updateCaptureAction(item.id, {
        title: title.trim() || "Untitled",
        ...(isTextNote
          ? {
              content,
              richContent,
              contentMarkdown,
            }
          : {
              metadata: {
                ...existingMeta,
                description: description.trim(),
              },
            }),
      });

      if (res.success && res.item) {
        setItem((prev) => ({ ...prev, ...res.item! }));
        setSaveState("saved");
        toast.success("Changes saved");
        router.refresh();
      } else {
        setSaveState("error");
        setSaveError(res.error || "Failed to save changes");
        toast.error(res.error || "Failed to save changes");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to save changes";
      setSaveState("error");
      setSaveError(msg);
      toast.error(msg);
    }
  };

  const handleToggleFavorite = async () => {
    const nextVal = !item.is_favorite;
    setItem((prev) => ({ ...prev, is_favorite: nextVal }));
    const res = await toggleFavoriteAction(item.id, nextVal);
    if (!res.success) {
      setItem((prev) => ({ ...prev, is_favorite: !nextVal }));
      toast.error(res.error || "Failed to update favorite");
    } else {
      router.refresh();
    }
  };

  const handleLifecycle = async (
    action: "archive" | "restore" | "trash" | "restoreFromTrash"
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
    if (res.success && res.item) {
      setItem((prev) => ({ ...prev, ...res.item! }));
      toast.success(
        action === "archive"
          ? "Moved to Archive"
          : action === "restore"
            ? "Restored to Active"
            : action === "trash"
              ? "Moved to Trash"
              : "Restored from Trash"
      );
      router.refresh();
    } else {
      toast.error(res.error || "Action failed");
    }
  };

  const handlePermanentDelete = async () => {
    setDeletingForever(true);
    const res = await permanentlyDeleteItemAction(item.id);
    setDeletingForever(false);

    if (res.success) {
      toast.success("Item permanently deleted");
      router.push(backHref);
      router.refresh();
    } else {
      toast.error(res.error || "Failed to permanently delete item");
    }
  };

  const assignedTagIds = new Set(item.tags.map((t) => t.id));
  const filteredAvailableTags = allTags.filter(
    (t) =>
      !assignedTagIds.has(t.id) &&
      t.name.toLowerCase().includes(tagSearch.trim().toLowerCase())
  );

  const handleAttachTag = async (tagId: string) => {
    setTagBusy(true);
    const res = await addTagToItemAction(item.id, tagId);
    setTagBusy(false);
    if (res.success) {
      const tag = allTags.find((t) => t.id === tagId);
      if (tag) {
        setItem((prev) => ({ ...prev, tags: [...prev.tags, tag] }));
      }
      router.refresh();
    } else {
      toast.error(res.error || "Failed to attach tag");
    }
  };

  const handleCreateAndAttachTag = async () => {
    const clean = tagSearch.trim();
    if (!clean) return;
    setTagBusy(true);
    const createRes = await createTagAction(clean);
    if (!createRes.success || !createRes.tag) {
      setTagBusy(false);
      toast.error(createRes.error || "Failed to create tag");
      return;
    }

    const attachRes = await addTagToItemAction(item.id, createRes.tag.id);
    setTagBusy(false);

    if (attachRes.success) {
      const newTagWithCount: TagWithCount = { ...createRes.tag, itemCount: 1 };
      setAllTags((prev) => [...prev, newTagWithCount]);
      setItem((prev) => ({ ...prev, tags: [...prev.tags, createRes.tag!] }));
      setTagSearch("");
      toast.success(`Added tag #${createRes.tag.name}`);
      router.refresh();
    } else {
      toast.error(attachRes.error || "Tag created but failed to attach");
    }
  };

  const handleRemoveTag = async (tagId: string) => {
    setTagBusy(true);
    const res = await removeTagFromItemAction(item.id, tagId);
    setTagBusy(false);
    if (res.success) {
      setItem((prev) => ({
        ...prev,
        tags: prev.tags.filter((t) => t.id !== tagId),
      }));
      router.refresh();
    } else {
      toast.error(res.error || "Failed to remove tag");
    }
  };

  const assignedColIds = new Set(item.collections.map((c) => c.id));

  const handleToggleCollection = async (collectionId: string) => {
    setColBusy(true);
    const isMember = assignedColIds.has(collectionId);
    const res = isMember
      ? await removeItemFromCollectionAction(item.id, collectionId)
      : await addItemToCollectionAction(item.id, collectionId);
    setColBusy(false);

    if (res.success) {
      if (isMember) {
        setItem((prev) => ({
          ...prev,
          collections: prev.collections.filter((c) => c.id !== collectionId),
        }));
      } else {
        const col = allCollections.find((c) => c.id === collectionId);
        if (col) {
          setItem((prev) => ({
            ...prev,
            collections: [...prev.collections, col],
          }));
        }
      }
      router.refresh();
    } else {
      toast.error(res.error || "Failed to update collection");
    }
  };

  const handleCreateAndAddCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    setColBusy(true);
    const createRes = await createCollectionAction(newColName.trim());
    if (!createRes.success || !createRes.collection) {
      setColBusy(false);
      toast.error(createRes.error || "Failed to create collection");
      return;
    }

    const addRes = await addItemToCollectionAction(
      item.id,
      createRes.collection.id
    );
    setColBusy(false);

    if (addRes.success) {
      const colWithCount: CollectionWithCount = {
        ...createRes.collection,
        itemCount: 1,
      };
      setAllCollections((prev) => [colWithCount, ...prev]);
      setItem((prev) => ({
        ...prev,
        collections: [...prev.collections, createRes.collection!],
      }));
      setNewColName("");
      toast.success(`Added to "${createRes.collection.name}"`);
      router.refresh();
    } else {
      toast.error(addRes.error || "Created collection but failed to add item");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Archive</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {!isTrashed && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleFavorite}
              className={cn(
                "h-8 text-xs gap-1.5",
                item.is_favorite && "border-amber-500/40 text-amber-300"
              )}
            >
              <Star
                className={cn(
                  "h-3.5 w-3.5",
                  item.is_favorite && "fill-amber-400 text-amber-400"
                )}
              />
              <span>{item.is_favorite ? "Favorited" : "Favorite"}</span>
            </Button>
          )}

          {!isTrashed && !isArchived && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleLifecycle("archive")}
              className="h-8 text-xs gap-1.5"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Archive</span>
            </Button>
          )}

          {isArchived && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleLifecycle("restore")}
              className="h-8 text-xs gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restore</span>
            </Button>
          )}

          {!isTrashed ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleLifecycle("trash")}
              className="h-8 text-xs gap-1.5 text-destructive hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Move to Trash</span>
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleLifecycle("restoreFromTrash")}
                className="h-8 text-xs gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore from Trash</span>
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setConfirmDeleteOpen(true)}
                className="h-8 text-xs gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Forever</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Main Layout: Content Editor + Organization Sidebar */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Editor & Asset Viewer */}
        <form onSubmit={handleSave} className="lg:col-span-2 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="detail-title">Title</Label>
              <div className="flex items-center gap-2 text-[11px]">
                {saveState === "saving" && (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving...
                  </span>
                )}
                {saveState === "saved" && (
                  <span className="inline-flex items-center gap-1 text-primary">
                    <CheckCircle2 className="h-3 w-3" />
                    Saved
                  </span>
                )}
                {saveState === "error" && (
                  <span className="inline-flex items-center gap-1 text-destructive">
                    <AlertCircle className="h-3 w-3" />
                    {saveError || "Save failed"}
                  </span>
                )}
              </div>
            </div>
            <Input
              id="detail-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (saveState === "saved") setSaveState("idle");
              }}
              placeholder="Untitled"
              maxLength={200}
              className="text-base font-medium"
            />
          </div>

          {/* Modality-Specific Viewer */}
          {item.content_type === "image" && item.signedUrl && (
            <div className="overflow-hidden rounded-lg border border-border/70 bg-black/90">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.signedUrl}
                alt={title || "Image capture"}
                className="max-h-[480px] w-full object-contain"
              />
            </div>
          )}

          {item.content_type === "audio" && item.signedUrl && (
            <div className="rounded-lg border border-border/70 bg-card/70 p-4 space-y-2">
              <p className="text-[11px] uppercase tracking-wider text-amber-400">
                Audio Playback
              </p>
              <audio controls src={item.signedUrl} className="w-full" />
            </div>
          )}

          {item.content_type === "file" && (
            <div className="flex items-center justify-between rounded-lg border border-border/70 bg-card/70 p-4">
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-sm font-medium text-foreground">
                  {item.asset?.original_filename || item.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.asset?.mime_type || "Document"}
                </p>
              </div>
              {item.signedUrl && (
                <a
                  href={item.signedUrl}
                  download={item.asset?.original_filename || true}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary/80 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
              )}
            </div>
          )}

          {item.content_type === "link" && item.content && (
            <div className="rounded-lg border border-border/70 bg-card/70 p-4 space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                External Reference
              </p>
              <a
                href={item.content}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline break-all"
              >
                <span>{item.content}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          )}

          {/* Content / Description Editor */}
          {isTextNote ? (
            <div className="space-y-1.5">
              <Label>Creative Notes / Lyrics (Markdown &amp; Rich Text)</Label>
              <TiptapEditor
                initialContent={richContent}
                onChange={(data) => {
                  setContent(data.text);
                  setRichContent(data.json);
                  setContentMarkdown(data.markdown);
                  if (saveState === "saved") setSaveState("idle");
                }}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="detail-description">
                Notes &amp; Personal Description
              </Label>
              <textarea
                id="detail-description"
                rows={5}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (saveState === "saved") setSaveState("idle");
                }}
                placeholder="Add creative context, lyrics, or production notes..."
                maxLength={2000}
                className="flex w-full rounded-md border border-border bg-input/50 p-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:border-ring"
              />
            </div>
          )}

          <div className="flex items-center justify-end pt-2">
            <Button
              type="submit"
              disabled={saveState === "saving"}
              className="text-xs uppercase tracking-wider gap-1.5"
            >
              {saveState === "saving" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </form>

        {/* Right Col: Tags, Collections, Metadata */}
        <aside className="space-y-5">
          {/* Tags Card */}
          <div className="rounded-lg border border-border/70 bg-card/60 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <TagIcon className="h-3.5 w-3.5 text-primary" />
              <span>Tags</span>
            </div>

            {item.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 rounded border border-border bg-secondary/70 px-2 py-0.5 text-[11px] text-foreground"
                  >
                    #{tag.name}
                    <button
                      type="button"
                      disabled={tagBusy}
                      onClick={() => handleRemoveTag(tag.id)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Remove tag ${tag.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">No tags assigned.</p>
            )}

            <div className="flex gap-1.5">
              <Input
                value={tagSearch}
                onChange={(e) => setTagSearch(e.target.value)}
                placeholder="Search or create tag..."
                className="h-8 text-xs"
                maxLength={50}
              />
              {tagSearch.trim() &&
                !allTags.some(
                  (t) =>
                    t.name.toLowerCase() === tagSearch.trim().toLowerCase()
                ) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={tagBusy}
                    onClick={handleCreateAndAttachTag}
                    className="h-8 text-[11px] shrink-0"
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    Create
                  </Button>
                )}
            </div>

            {filteredAvailableTags.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {filteredAvailableTags.slice(0, 8).map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    disabled={tagBusy}
                    onClick={() => handleAttachTag(tag.id)}
                    className="rounded border border-border/60 bg-background/50 px-2 py-0.5 text-[10px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                  >
                    + #{tag.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Collections Card */}
          <div className="rounded-lg border border-border/70 bg-card/60 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Folder className="h-3.5 w-3.5 text-primary" />
              <span>Collections</span>
            </div>

            {allCollections.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No collections yet. Create one below.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {allCollections.map((col) => {
                  const isMember = assignedColIds.has(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      disabled={colBusy}
                      onClick={() => handleToggleCollection(col.id)}
                      className={cn(
                        "flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-xs transition-colors text-left",
                        isMember
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span className="truncate">{col.name}</span>
                      <span className="text-[10px]">
                        {isMember ? "Added" : "Add"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleCreateAndAddCollection} className="flex gap-1.5">
              <Input
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="New collection..."
                className="h-8 text-xs"
                maxLength={100}
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={colBusy || !newColName.trim()}
                className="h-8 text-[11px] shrink-0"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </form>
          </div>

          {/* Timestamps & Status Card */}
          <div className="rounded-lg border border-border/70 bg-card/60 p-4 space-y-2 text-[11px] text-muted-foreground">
            <div className="flex justify-between">
              <span>Type</span>
              <span className="uppercase text-foreground">{item.content_type}</span>
            </div>
            <div className="flex justify-between">
              <span>Status</span>
              <span className="uppercase text-foreground">
                {isTrashed ? "trashed" : item.status}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Created</span>
              <span>{new Date(item.created_at).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Updated</span>
              <span>{new Date(item.updated_at).toLocaleString()}</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Permanent Delete Confirmation */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-sm text-destructive">
              Permanently Delete Capture?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              This will permanently remove this item and any attached private
              storage asset. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deletingForever}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handlePermanentDelete}
              disabled={deletingForever}
              className="text-xs"
            >
              {deletingForever ? "Deleting..." : "Delete Forever"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
