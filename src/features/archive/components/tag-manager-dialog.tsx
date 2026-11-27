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
  createTagAction,
  renameTagAction,
  deleteTagAction,
} from "../actions";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Check, X, Tag as TagIcon } from "lucide-react";
import type { TagWithCount } from "../types";

interface TagManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tags: TagWithCount[];
  onTagsChanged: () => void;
}

export function TagManagerDialog({
  open,
  onOpenChange,
  tags,
  onTagsChanged,
}: TagManagerDialogProps) {
  const [newName, setNewName] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    const res = await createTagAction(newName.trim());
    setBusy(false);
    if (res.success) {
      setNewName("");
      toast.success("Tag created");
      onTagsChanged();
    } else {
      toast.error(res.error || "Failed to create tag");
    }
  };

  const handleRename = async (tagId: string) => {
    if (!editingName.trim()) return;
    setBusy(true);
    const res = await renameTagAction(tagId, editingName.trim());
    setBusy(false);
    if (res.success) {
      setEditingId(null);
      toast.success("Tag renamed");
      onTagsChanged();
    } else {
      toast.error(res.error || "Failed to rename tag");
    }
  };

  const handleDelete = async (tag: TagWithCount) => {
    setBusy(true);
    const res = await deleteTagAction(tag.id);
    setBusy(false);
    if (res.success) {
      toast.success(`Deleted tag #${tag.name}`);
      onTagsChanged();
    } else {
      toast.error(res.error || "Failed to delete tag");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border bg-card">
        <DialogHeader>
          <DialogTitle className="text-xs uppercase tracking-widest text-primary flex items-center gap-2">
            <TagIcon className="h-3.5 w-3.5" />
            <span>Manage Workspace Tags</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Create, rename, or remove tags. Deleting a tag never deletes your captured items.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="flex gap-2 pt-1">
          <Input
            placeholder="New tag name (e.g. melody, bridge)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={busy}
            maxLength={50}
          />
          <Button
            type="submit"
            size="sm"
            disabled={busy || !newName.trim()}
            className="shrink-0 text-xs"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add
          </Button>
        </form>

        <div className="max-h-64 overflow-y-auto space-y-1.5 pt-2">
          {tags.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No tags created yet.
            </p>
          ) : (
            tags.map((tag) => (
              <div
                key={tag.id}
                className="flex items-center justify-between gap-2 rounded border border-border/60 bg-background/50 px-3 py-2"
              >
                {editingId === tag.id ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <Input
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      className="h-7 text-xs"
                      maxLength={50}
                    />
                    <button
                      type="button"
                      onClick={() => handleRename(tag.id)}
                      disabled={busy}
                      className="rounded p-1 text-primary hover:bg-secondary"
                      aria-label="Save tag name"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded p-1 text-muted-foreground hover:bg-secondary"
                      aria-label="Cancel rename"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-xs font-medium text-foreground">
                        #{tag.name}
                      </span>
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {tag.itemCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(tag.id);
                          setEditingName(tag.name);
                        }}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        aria-label={`Rename ${tag.name}`}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tag)}
                        disabled={busy}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Delete ${tag.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
