import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentWorkspaceContext } from "@/features/workspaces/queries";
import {
  getArchiveFilterData,
  getArchiveItemDetail,
} from "@/features/archive/queries";
import { ArchiveItemDetail } from "@/features/archive/components/archive-item-detail";

export const metadata: Metadata = {
  title: "Item Detail — THE SOURCE",
  description: "View and edit your captured creative material.",
};

interface ArchiveDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ArchiveDetailPage({
  params,
  searchParams,
}: ArchiveDetailPageProps) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    redirect("/login");
  }

  const { id } = await params;
  const sp = await searchParams;

  const [item, filterData] = await Promise.all([
    getArchiveItemDetail(id, context.workspace.id),
    getArchiveFilterData(context.workspace.id),
  ]);

  if (!item) {
    notFound();
  }

  const backParams = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val) backParams.set(k, val);
  }

  return (
    <ArchiveItemDetail
      item={item}
      allTags={filterData.tags}
      allCollections={filterData.collections}
      backQueryString={backParams.toString()}
    />
  );
}
