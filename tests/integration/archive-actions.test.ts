// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  queryArchiveAction,
  toggleFavoriteAction,
  createTagAction,
  createCollectionAction,
  bulkUpdateLifecycleAction,
  permanentlyDeleteItemAction,
} from "@/features/archive/actions";

const mockGetContext = vi.fn();
vi.mock("@/features/workspaces/queries", () => ({
  getCurrentWorkspaceContext: () => mockGetContext(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockRepo = {
  queryItems: vi.fn(),
  toggleFavorite: vi.fn(),
  createTag: vi.fn(),
  createCollection: vi.fn(),
  bulkUpdateLifecycle: vi.fn(),
  permanentlyDeleteItem: vi.fn(),
};

vi.mock("@/features/archive/repositories", () => ({
  getArchiveRepository: () => mockRepo,
}));

describe("Archive Server Actions Integration", () => {
  const wsId = "11111111-1111-4111-8111-111111111111";
  const itemId = "22222222-2222-4222-8222-222222222222";

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetContext.mockResolvedValue({
      workspace: { id: wsId, owner_id: "user-1", name: "Studio" },
      profile: { id: "user-1", display_name: "Artist" },
    });
  });

  it("rejects unauthenticated requests across archive actions", async () => {
    mockGetContext.mockResolvedValueOnce(null);
    const res = await queryArchiveAction({ status: "active" });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Authentication required/i);

    mockGetContext.mockResolvedValueOnce(null);
    const favRes = await toggleFavoriteAction(itemId, true);
    expect(favRes.success).toBe(false);
  });

  it("queries archive scoped to authenticated workspace", async () => {
    mockRepo.queryItems.mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      pageSize: 24,
      totalPages: 1,
    });

    const res = await queryArchiveAction({
      query: "melody",
      status: "active",
      sort: "updated_desc",
    });

    expect(res.success).toBe(true);
    expect(mockRepo.queryItems).toHaveBeenCalledWith(
      wsId,
      expect.objectContaining({
        query: "melody",
        status: "active",
        sort: "updated_desc",
      })
    );
  });

  it("validates tag and collection inputs with Zod", async () => {
    const emptyTag = await createTagAction("   ");
    expect(emptyTag.success).toBe(false);

    mockRepo.createTag.mockResolvedValueOnce({
      id: "tag-1",
      workspace_id: wsId,
      name: "synth",
      color: null,
      created_at: new Date().toISOString(),
    });
    const validTag = await createTagAction("synth");
    expect(validTag.success).toBe(true);

    const emptyCol = await createCollectionAction("");
    expect(emptyCol.success).toBe(false);
  });

  it("validates bulk IDs and delegates permanent deletion safely", async () => {
    const invalidBulk = await bulkUpdateLifecycleAction(["not-a-uuid"], "archive");
    expect(invalidBulk.success).toBe(false);

    mockRepo.bulkUpdateLifecycle.mockResolvedValueOnce({
      succeededIds: [itemId],
      failedIds: [],
    });
    const validBulk = await bulkUpdateLifecycleAction([itemId], "archive");
    expect(validBulk.success).toBe(true);
    expect(validBulk.result?.succeededIds).toEqual([itemId]);

    mockRepo.permanentlyDeleteItem.mockResolvedValueOnce(true);
    const delRes = await permanentlyDeleteItemAction(itemId);
    expect(delRes.success).toBe(true);
  });
});
