"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TiptapEditor } from "@/features/capture/components/tiptap-editor";
import { updateCaptureAction } from "@/features/capture/actions";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import type { ItemWithAsset } from "../types";

interface EditCaptureDialogProps {
  item: ItemWithAsset | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditCaptureDialog({
  item,
  open,
  onOpenChange,
}: EditCaptureDialogProps) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [richContent, setRichContent] = React.useState<Record<string, unknown>>({});
  const [contentMarkdown, setContentMarkdown] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (!item) return;
    setTitle(item.title || "");
    setContent(item.content || "");
    setRichContent(
      item.rich_content && typeof item.rich_content === "object" && !Array.isArray(item.rich_content)
        ? (item.rich_content as Record<string, unknown>)
        : {}
    );
    setContentMarkdown(item.content_markdown || "");
    const meta = (item.metadata || {}) as Record<string, unknown>;
    setDescription(typeof meta.description === "string" ? meta.description : "");
  }, [item]);

  if (!item) return null;

  const isTextNote = item.content_type === "text";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const existingMeta =
        item.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata)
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

      if (res.success) {
        toast.success("Capture updated");
        onOpenChange(false);
        router.refresh();
      } else {
        toast.error(res.error || "Failed to update capture");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update capture");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border-border bg-card p-0 gap-0 overflow-hidden shadow-2xl">
        <DialogHeader className="p-4 pb-3 border-b border-border/80 bg-background/50">
          <DialogTitle className="text-xs uppercase tracking-widest text-primary flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            <span>Edit Capture</span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-muted-foreground text-left">
            Update your {item.content_type} capture. Changes are saved directly to your vault.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="space-y-1.5">
            <Label htmlFor="edit-capture-title">Title</Label>
            <Input
              id="edit-capture-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isSaving}
              maxLength={200}
            />
          </div>

          {isTextNote ? (
            <div className="space-y-1.5">
              <Label>Creative Notes / Lyrics</Label>
              <TiptapEditor
                key={item.id}
                initialContent={richContent}
                onChange={(data) => {
                  setContent(data.text);
                  setRichContent(data.json);
                  setContentMarkdown(data.markdown);
                }}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="edit-capture-desc">Notes / Description</Label>
              <textarea
                id="edit-capture-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={isSaving}
                maxLength={2000}
                placeholder="Add creative context or notes..."
                className="flex w-full rounded-md border border-border bg-input/50 p-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSaving}
              className="text-xs uppercase tracking-wider gap-1.5"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Changes</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
