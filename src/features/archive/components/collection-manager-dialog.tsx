"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createCollectionAction,
  updateCollectionAction,
  deleteCollectionAction,
} from "../actions";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Check, X, Folder } from "lucide-react";
import type { CollectionWithCount } from "../types";

interface CollectionManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collections: CollectionWithCount[];
  onCollectionsChanged: () => void;
  onSelectCollection?: (collectionId: string) => void;
}

export function CollectionManagerDialog({
  open,
  onOpenChange,
  collections,
  onCollectionsChanged,
  onSelectCollection,
}: CollectionManagerDialogProps) {
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editDesc, setEditDesc] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const res = await createCollectionAction(
      name.trim(),
      description.trim() || null
    );
    setBusy(false);
    if (res.success) {
      setName("");
      setDescription("");
      toast.success("Collection created");
      onCollectionsChanged();
    } else {
      toast.error(res.error || "Failed to create collection");
    }
  };

  const handleUpdate = async (collectionId: string) => {
    if (!editName.trim()) return;
    setBusy(true);
    const res = await updateCollectionAction(collectionId, {
      name: editName.trim(),
      description: editDesc.trim() || null,
    });
    setBusy(false);
    if (res.success) {
      setEditingId(null);
      toast.success("Collection updated");
      onCollectionsChanged();
    } else {
      toast.error(res.error || "Failed to update collection");
    }
  };

  const handleDelete = async (col: CollectionWithCount) => {
    setBusy(true);
    const res = await deleteCollectionAction(col.id);
    setBusy(false);
    if (res.success) {
      toast.success(`Deleted collection "${col.name}"`);
      onCollectionsChanged();
    } else {
      toast.error(res.error || "Failed to delete collection");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-border bg-card">
        <DialogHeader>
          <DialogTitle className="text-xs uppercase tracking-widest text-primary flex items-center gap-2">
            <Folder className="h-3.5 w-3.5" />
            <span>Collections</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Curate related ideas into collections. Deleting a collection never deletes its items.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-2 pt-1 border-b border-border/60 pb-4">
          <Input
            placeholder="Collection name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
            maxLength={100}
          />
          <div className="flex gap-2">
            <Input
              placeholder="Optional description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={busy}
              maxLength={500}
            />
            <Button
              type="submit"
              size="sm"
              disabled={busy || !name.trim()}
              className="shrink-0 text-xs"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Create
            </Button>
          </div>
        </form>

        <div className="max-h-72 overflow-y-auto space-y-2">
          {collections.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No collections yet. Create one above to organize your work.
            </p>
          ) : (
            collections.map((col) => (
              <div
                key={col.id}
                className="rounded border border-border/60 bg-background/50 p-3 space-y-2"
              >
                {editingId === col.id ? (
                  <div className="space-y-2">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 text-xs"
                      maxLength={100}
                    />
                    <Input
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Description"
                      className="h-8 text-xs"
                      maxLength={500}
                    />
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        className="h-7 text-xs"
                      >
                        <X className="mr-1 h-3 w-3" />
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleUpdate(col.id)}
                        disabled={busy}
                        className="h-7 text-xs"
                      >
                        <Check className="mr-1 h-3 w-3" />
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectCollection) {
                              onSelectCollection(col.id);
                              onOpenChange(false);
                            }
                          }}
                          className="truncate text-xs font-medium text-foreground hover:text-primary transition-colors text-left"
                        >
                          {col.name}
                        </button>
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {col.itemCount} {col.itemCount === 1 ? "item" : "items"}
                        </span>
                      </div>
                      {col.description && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          {col.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(col.id);
                          setEditName(col.name);
                          setEditDesc(col.description || "");
                        }}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        aria-label={`Edit ${col.name}`}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(col)}
                        disabled={busy}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Delete ${col.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
