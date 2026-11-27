"use client";

import * as React from "react";
import Link from "next/link";
import {
  FileText,
  Mic,
  Image as ImageIcon,
  Paperclip,
  Link as LinkIcon,
  Star,
  Archive,
  RotateCcw,
  Trash2,
  Folder,
  Check,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { ArchiveItem } from "../types";

interface ArchiveItemCardProps {
  item: ArchiveItem;
  viewMode: "grid" | "list";
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onToggleFavorite: (item: ArchiveItem) => void;
  onArchive?: (item: ArchiveItem) => void;
  onRestore?: (item: ArchiveItem) => void;
  onTrash?: (item: ArchiveItem) => void;
  onRestoreFromTrash?: (item: ArchiveItem) => void;
  onRequestPermanentDelete?: (item: ArchiveItem) => void;
  backQueryString?: string;
}

function formatDuration(seconds: unknown): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    return null;
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatFileSize(bytes: unknown): string | null {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function getTypeIcon(contentType: string) {
  switch (contentType) {
    case "audio":
      return <Mic className="h-3.5 w-3.5 text-amber-500" />;
    case "image":
      return <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />;
    case "file":
      return <Paperclip className="h-3.5 w-3.5 text-blue-400" />;
    case "link":
      return <LinkIcon className="h-3.5 w-3.5 text-violet-400" />;
    default:
      return <FileText className="h-3.5 w-3.5 text-primary" />;
  }
}

export function ArchiveItemCard({
  item,
  viewMode,
  selected,
  onToggleSelect,
  onToggleFavorite,
  onArchive,
  onRestore,
  onTrash,
  onRestoreFromTrash,
  onRequestPermanentDelete,
  backQueryString,
}: ArchiveItemCardProps) {
  const meta = (item.metadata || {}) as Record<string, unknown>;
  const isTrashed = item.deleted_at !== null;
  const isArchived = !isTrashed && item.status === "archived";

  const detailHref = backQueryString
    ? `/archive/${item.id}?${backQueryString}`
    : `/archive/${item.id}`;

  const displayTitle = item.title?.trim() || "Untitled";
  const durationLabel = formatDuration(meta.duration);
  const originalFilename =
    (typeof meta.originalFilename === "string" && meta.originalFilename) ||
    item.asset?.original_filename ||
    displayTitle;
  const mimeType =
    (typeof meta.mimeType === "string" && meta.mimeType) ||
    item.asset?.mime_type ||
    null;
  const fileSizeLabel = formatFileSize(
    meta.fileSize ?? item.asset?.file_size
  );

  let linkDomain: string | null =
    typeof meta.domain === "string" ? meta.domain : null;
  if (!linkDomain && item.content_type === "link" && item.content) {
    try {
      linkDomain = new URL(item.content).hostname;
    } catch {
      linkDomain = null;
    }
  }
  const linkDescription =
    typeof meta.description === "string" ? meta.description : null;

  const visibleTags = item.tags.slice(0, 3);
  const extraTagCount = item.tags.length - visibleTags.length;

  const renderActions = () => (
    <div className="flex items-center gap-1">
      {!isTrashed && (
        <button
          type="button"
          onClick={() => onToggleFavorite(item)}
          className={cn(
            "rounded p-1 transition-colors",
            item.is_favorite
              ? "text-amber-400 hover:bg-amber-500/10"
              : "text-muted-foreground/50 hover:bg-secondary hover:text-foreground"
          )}
          aria-label={
            item.is_favorite ? "Remove from favorites" : "Add to favorites"
          }
          title={item.is_favorite ? "Unfavorite" : "Favorite"}
        >
          <Star
            className={cn("h-3.5 w-3.5", item.is_favorite && "fill-amber-400")}
          />
        </button>
      )}

      {!isTrashed && !isArchived && onArchive && (
        <button
          type="button"
          onClick={() => onArchive(item)}
          className="rounded p-1 text-muted-foreground/50 hover:bg-secondary hover:text-foreground transition-colors"
          aria-label={`Archive ${displayTitle}`}
          title="Archive"
        >
          <Archive className="h-3.5 w-3.5" />
        </button>
      )}

      {isArchived && onRestore && (
        <button
          type="button"
          onClick={() => onRestore(item)}
          className="rounded p-1 text-muted-foreground/60 hover:bg-secondary hover:text-foreground transition-colors"
          aria-label={`Restore ${displayTitle}`}
          title="Restore to Active"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}

      {!isTrashed && onTrash && (
        <button
          type="button"
          onClick={() => onTrash(item)}
          className="rounded p-1 text-muted-foreground/50 hover:bg-destructive/10 hover:text-destructive transition-colors"
          aria-label={`Trash ${displayTitle}`}
          title="Move to Trash"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}

      {isTrashed && onRestoreFromTrash && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onRestoreFromTrash(item)}
          className="h-6 px-2 text-[11px] text-foreground hover:bg-secondary"
        >
          <RotateCcw className="mr-1 h-3 w-3" />
          Restore
        </Button>
      )}

      {isTrashed && onRequestPermanentDelete && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onRequestPermanentDelete(item)}
          className="h-6 px-2 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          Delete Forever
        </Button>
      )}
    </div>
  );

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "group flex flex-col gap-2 rounded-md border bg-card/70 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
          selected
            ? "border-primary/60 bg-primary/5"
            : "border-border/70 hover:border-border"
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <button
            type="button"
            onClick={() => onToggleSelect(item.id)}
            className={cn(
              "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors sm:mt-0",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/80 bg-background/60 hover:border-primary/60"
            )}
            aria-label={`Select ${displayTitle}`}
            aria-pressed={selected}
          >
            {selected && <Check className="h-3 w-3" />}
          </button>

          <div className="shrink-0">{getTypeIcon(item.content_type)}</div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2">
              <Link
                href={detailHref}
                className="truncate text-sm font-medium text-foreground hover:text-primary transition-colors"
              >
                {displayTitle}
              </Link>
              {item.content_type === "audio" && durationLabel && (
                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-400">
                  {durationLabel}
                </span>
              )}
              {item.content_type === "link" && linkDomain && (
                <span className="truncate text-[11px] text-muted-foreground">
                  {linkDomain}
                </span>
              )}
              {item.content_type === "file" && fileSizeLabel && (
                <span className="text-[11px] text-muted-foreground">
                  {fileSizeLabel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="uppercase tracking-wider text-[10px]">
                {item.content_type}
              </span>
              <span>&middot;</span>
              <span>
                {item.content_type === "text"
                  ? `Updated ${formatShortDate(item.updated_at)}`
                  : formatShortDate(item.created_at)}
              </span>
              {visibleTags.map((tag) => (
                <span
                  key={tag.id}
                  className="rounded border border-border/60 bg-secondary/50 px-1.5 py-0.5 text-[10px] text-foreground/80"
                >
                  #{tag.name}
                </span>
              ))}
              {extraTagCount > 0 && (
                <span className="text-[10px] text-muted-foreground">
                  +{extraTagCount}
                </span>
              )}
              {item.collections.slice(0, 2).map((col) => (
                <span
                  key={col.id}
                  className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/5 px-1.5 py-0.5 text-[10px] text-primary/90"
                >
                  <Folder className="h-2.5 w-2.5" />
                  {col.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pl-7 sm:pl-0">
          {renderActions()}
        </div>
      </div>
    );
  }

  // Grid View
  return (
    <div
      className={cn(
        "group flex flex-col justify-between rounded-lg border bg-card/80 p-4 transition-colors",
        selected
          ? "border-primary/70 bg-primary/5"
          : "border-border/70 hover:border-border"
      )}
    >
      <div className="space-y-3">
        {/* Top Row: Selection + Type + Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleSelect(item.id)}
              className={cn(
                "flex h-4 w-4 items-center justify-center rounded border transition-colors",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/80 bg-background/60 hover:border-primary/60"
              )}
              aria-label={`Select ${displayTitle}`}
              aria-pressed={selected}
            >
              {selected && <Check className="h-3 w-3" />}
            </button>
            <div className="flex items-center gap-1.5">
              {getTypeIcon(item.content_type)}
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {item.content_type}
              </span>
            </div>
          </div>
          {renderActions()}
        </div>

        {/* Image Thumbnail */}
        {item.content_type === "image" && item.signedUrl && (
          <Link
            href={detailHref}
            className="block overflow-hidden rounded border border-border/60 bg-black/80"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.signedUrl}
              alt={displayTitle}
              className="h-36 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </Link>
        )}

        {/* Title */}
        <Link
          href={detailHref}
          className="block text-sm font-medium tracking-tight text-foreground hover:text-primary transition-colors line-clamp-1"
        >
          {displayTitle}
        </Link>

        {/* Modality-specific preview */}
        {item.content_type === "text" && item.content && (
          <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">
            {item.content}
          </p>
        )}

        {item.content_type === "audio" && (
          <div className="flex items-center justify-between rounded border border-border/50 bg-background/50 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            <span>Voice / Audio Take</span>
            {durationLabel ? (
              <span className="font-mono text-amber-400">{durationLabel}</span>
            ) : (
              <span>Audio</span>
            )}
          </div>
        )}

        {item.content_type === "file" && (
          <div className="rounded border border-border/50 bg-background/50 p-2.5 text-[11px] space-y-1">
            <p className="truncate font-medium text-foreground/90">
              {originalFilename}
            </p>
            <p className="text-muted-foreground/80 truncate">
              {[mimeType, fileSizeLabel].filter(Boolean).join(" · ") || "Document"}
            </p>
          </div>
        )}

        {item.content_type === "link" && (
          <div className="space-y-1.5">
            {linkDomain && (
              <a
                href={item.content || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
              >
                <span className="truncate">{linkDomain}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
            {linkDescription && (
              <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                {linkDescription}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer: Tags, Collections & Timestamp */}
      <div className="mt-4 space-y-2 border-t border-border/40 pt-3">
        {(visibleTags.length > 0 || item.collections.length > 0) && (
          <div className="flex flex-wrap gap-1">
            {visibleTags.map((tag) => (
              <span
                key={tag.id}
                className="rounded border border-border/60 bg-secondary/50 px-1.5 py-0.5 text-[10px] text-foreground/80"
              >
                #{tag.name}
              </span>
            ))}
            {extraTagCount > 0 && (
              <span className="px-1 text-[10px] text-muted-foreground">
                +{extraTagCount}
              </span>
            )}
            {item.collections.slice(0, 2).map((col) => (
              <span
                key={col.id}
                className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/5 px-1.5 py-0.5 text-[10px] text-primary/90"
              >
                <Folder className="h-2.5 w-2.5" />
                {col.name}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-[10px] text-muted-foreground/70">
          <span>
            {item.content_type === "text"
              ? `Updated ${formatShortDate(item.updated_at)}`
              : `Captured ${formatShortDate(item.created_at)}`}
          </span>
          <Link
            href={detailHref}
            className="text-muted-foreground hover:text-primary transition-colors"
          >
            Open &rarr;
          </Link>
        </div>
      </div>
    </div>
  );
}
