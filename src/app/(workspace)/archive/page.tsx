import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentWorkspaceContext } from "@/features/workspaces/queries";
import {
  getArchiveFilterData,
  queryArchiveItems,
} from "@/features/archive/queries";
import { ArchiveBrowser } from "@/features/archive/components/archive-browser";
import type {
  ArchiveContentTypeFilter,
  ArchiveQueryParams,
  ArchiveSortOption,
  ArchiveStatusFilter,
} from "@/features/archive/types";

export const metadata: Metadata = {
  title: "Archive — THE SOURCE",
  description: "Search, filter, and organize your private creative archive.",
};

interface ArchivePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getSingle(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default async function ArchivePage({ searchParams }: ArchivePageProps) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    redirect("/login?redirectTo=%2Farchive");
  }

  const sp = await searchParams;
  const statusParam = getSingle(sp.status);
  const typeParam = getSingle(sp.type);
  const sortParam = getSingle(sp.sort);
  const pageParam = Number(getSingle(sp.page) || "1");

  const initialParams: ArchiveQueryParams = {
    query: getSingle(sp.q)?.trim() || undefined,
    status:
      statusParam === "archived" || statusParam === "trashed"
        ? (statusParam as ArchiveStatusFilter)
        : "active",
    contentType:
      typeParam === "text" ||
      typeParam === "audio" ||
      typeParam === "image" ||
      typeParam === "file" ||
      typeParam === "link"
        ? (typeParam as ArchiveContentTypeFilter)
        : undefined,
    favoriteOnly: getSingle(sp.fav) === "1",
    tagId: getSingle(sp.tag) || undefined,
    collectionId: getSingle(sp.collection) || undefined,
    dateFrom: getSingle(sp.from) || undefined,
    dateTo: getSingle(sp.to) || undefined,
    sort:
      sortParam === "updated_desc" ||
      sortParam === "created_asc" ||
      sortParam === "title_asc" ||
      sortParam === "title_desc"
        ? (sortParam as ArchiveSortOption)
        : "created_desc",
    page: Number.isFinite(pageParam) && pageParam >= 1 ? pageParam : 1,
    pageSize: 24,
  };

  const [initialData, filterData] = await Promise.all([
    queryArchiveItems(context.workspace.id, initialParams),
    getArchiveFilterData(context.workspace.id),
  ]);

  return (
    <ArchiveBrowser
      initialData={initialData}
      initialParams={initialParams}
      tags={filterData.tags}
      collections={filterData.collections}
    />
  );
}
