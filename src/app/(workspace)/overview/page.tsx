import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentWorkspaceContext } from "@/features/workspaces/queries";
import { getRecentItems } from "@/features/items/queries";
import { getOverviewHighlights } from "@/features/archive/queries";
import { QuickCaptureTriggerBox } from "@/features/capture/components/quick-capture-trigger-box";
import { RecentCaptures } from "@/features/items/components/recent-captures";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Shield, Compass, Sparkles, Star, Folder, ArrowRight, Clock } from "lucide-react";

export const metadata: Metadata = {
  title: "Overview — THE SOURCE",
  description: "Private creative studio overview.",
};

export default async function OverviewPage() {
  const context = await getCurrentWorkspaceContext();
  const displayName = context?.profile.display_name || "Creator";
  const workspaceName = context?.workspace.name || "Personal Studio";

  const [recentItems, highlights] = context
    ? await Promise.all([
        getRecentItems(context.workspace.id, 6),
        getOverviewHighlights(context.workspace.id),
      ])
    : [
        [],
        { favorites: [], recentlyUpdated: [], collections: [] },
      ];

  return (
    <div className="space-y-8">
      {/* Editorial Header Banner */}
      <div className="space-y-2 border-b border-border/60 pb-6">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-primary">
            Creative Sanctuary
          </span>
          <span className="text-muted-foreground/40">&middot;</span>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {workspaceName}
          </span>
        </div>
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Welcome back, {displayName}.
        </h1>
        <p className="max-w-2xl text-xs sm:text-sm text-muted-foreground leading-relaxed">
          THE SOURCE is your sovereign creative workspace. A quiet, private universe where you
          capture fleeting ideas, preserve what moves you, connect disparate inspirations, and
          build your life&apos;s work.
        </p>
      </div>

      {/* Multi-Modal Capture Engine Launchpad */}
      <QuickCaptureTriggerBox />

      {/* Recent Captures Stream */}
      <RecentCaptures items={recentItems} />

      {/* Archive Highlights: Favorites, Recently Updated & Collections */}
      <div className="grid gap-6 md:grid-cols-3 pt-4 border-t border-border/60">
        {/* Favorites */}
        <div className="rounded-lg border border-border/60 bg-card/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Star className="h-3.5 w-3.5 text-amber-400" />
              <span>Favorites</span>
            </div>
            <Link
              href="/archive?fav=1"
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary transition-colors"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {highlights.favorites.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Star items in your Archive to keep key ideas close.
            </p>
          ) : (
            <ul className="space-y-2">
              {highlights.favorites.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/archive/${item.id}`}
                    className="flex items-center justify-between rounded border border-border/40 bg-background/40 px-2.5 py-1.5 text-xs text-foreground hover:border-primary/40 transition-colors"
                  >
                    <span className="truncate">{item.title || "Untitled"}</span>
                    <span className="ml-2 shrink-0 text-[10px] uppercase text-muted-foreground">
                      {item.content_type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recently Updated */}
        <div className="rounded-lg border border-border/60 bg-card/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Clock className="h-3.5 w-3.5 text-primary" />
              <span>Recently Updated</span>
            </div>
            <Link
              href="/archive?sort=updated_desc"
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary transition-colors"
            >
              <span>Archive</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {highlights.recentlyUpdated.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Your recently edited drafts and references will appear here.
            </p>
          ) : (
            <ul className="space-y-2">
              {highlights.recentlyUpdated.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/archive/${item.id}`}
                    className="flex items-center justify-between rounded border border-border/40 bg-background/40 px-2.5 py-1.5 text-xs text-foreground hover:border-primary/40 transition-colors"
                  >
                    <span className="truncate">{item.title || "Untitled"}</span>
                    <span className="ml-2 shrink-0 text-[10px] uppercase text-muted-foreground">
                      {item.content_type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Collections */}
        <div className="rounded-lg border border-border/60 bg-card/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Folder className="h-3.5 w-3.5 text-primary" />
              <span>Collections</span>
            </div>
            <Link
              href="/archive"
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary transition-colors"
            >
              <span>Browse</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {highlights.collections.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Group related songs, visuals, and notes into collections in the Archive.
            </p>
          ) : (
            <ul className="space-y-2">
              {highlights.collections.map((col) => (
                <li key={col.id}>
                  <Link
                    href={`/archive?collection=${col.id}`}
                    className="flex items-center justify-between rounded border border-border/40 bg-background/40 px-2.5 py-1.5 text-xs text-foreground hover:border-primary/40 transition-colors"
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                      {col.itemCount}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Studio Manifesto */}
      <div className="grid gap-6 md:grid-cols-3 pt-4 border-t border-border/60">
        <Card className="border-border/60 bg-card/60">
          <CardHeader className="p-5 pb-3">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary/50 text-foreground">
              <Shield className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-sm font-medium">Sovereign Ownership</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Zero unauthorized access
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-0 text-xs text-muted-foreground leading-relaxed">
            Everything you capture belongs strictly to you. No public sharing, no training on your
            lyrics, and no silent AI alterations. Your database is isolated by Row Level Security.
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/60">
          <CardHeader className="p-5 pb-3">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary/50 text-foreground">
              <Compass className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-sm font-medium">Intentional Architecture</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Built for creative minds
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-0 text-xs text-muted-foreground leading-relaxed">
            Designed for songwriters, rappers, musicians, and thinkers. Capture quickly, structure
            fluidly, and discover connections between ideas without arbitrary corporate folders.
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/60">
          <CardHeader className="p-5 pb-3">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary/50 text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-sm font-medium">Multi-Modal Flow</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Audio, lyrics, imagery & links
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-0 text-xs text-muted-foreground leading-relaxed">
            Record voice memos, write Markdown lyrics, upload visual references, and archive web links
            seamlessly from any view via the global capture shortcut.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
