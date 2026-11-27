import { getArchiveRepository } from "./repositories";
import type {
  ArchiveItem,
  ArchiveQueryParams,
  ArchiveQueryResult,
  CollectionWithCount,
  OverviewHighlights,
  TagWithCount,
} from "./types";

export async function queryArchiveItems(
  workspaceId: string,
  params: ArchiveQueryParams
): Promise<ArchiveQueryResult> {
  const repo = getArchiveRepository();
  return repo.queryItems(workspaceId, params);
}

export async function getArchiveItemDetail(
  itemId: string,
  workspaceId: string
): Promise<ArchiveItem | null> {
  const repo = getArchiveRepository();
  return repo.getItemDetail(itemId, workspaceId);
}

export async function getArchiveFilterData(workspaceId: string): Promise<{
  tags: TagWithCount[];
  collections: CollectionWithCount[];
}> {
  const repo = getArchiveRepository();
  const [tags, collections] = await Promise.all([
    repo.listTags(workspaceId),
    repo.listCollections(workspaceId),
  ]);
  return { tags, collections };
}

export async function getOverviewHighlights(
  workspaceId: string
): Promise<OverviewHighlights> {
  const repo = getArchiveRepository();
  return repo.getOverviewHighlights(workspaceId);
}
