// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SupabaseArchiveRepository } from "@/features/archive/repositories/supabase-repository";

const mockSingle = vi.fn();
const mockSelect = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockEq = vi.fn();
const mockIs = vi.fn();
const mockNot = vi.fn();
const mockOr = vi.fn();
const mockOrder = vi.fn();
const mockRange = vi.fn();
const mockRemove = vi.fn();

const buildChain = () => {
  const chain: Record<string, unknown> = {
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
    eq: mockEq,
    is: mockIs,
    not: mockNot,
    or: mockOr,
    order: mockOrder,
    range: mockRange,
    single: mockSingle,
  };
  mockSelect.mockReturnValue(chain);
  mockUpdate.mockReturnValue(chain);
  mockDelete.mockReturnValue(chain);
  mockEq.mockReturnValue(chain);
  mockIs.mockReturnValue(chain);
  mockNot.mockReturnValue(chain);
  mockOr.mockReturnValue(chain);
  mockOrder.mockReturnValue(chain);
  return chain;
};

const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: mockFrom,
    storage: {
      from: vi.fn(() => ({
        remove: mockRemove,
        createSignedUrl: vi.fn(async () => ({
          data: { signedUrl: "https://example.supabase.co/signed" },
        })),
      })),
    },
  })),
}));

describe("SupabaseArchiveRepository", () => {
  const wsId = "ws-1";
  let repo: SupabaseArchiveRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new SupabaseArchiveRepository();
    mockFrom.mockImplementation(() => buildChain());
  });

  it("constructs workspace-scoped full-text/ilike search with server-side pagination", async () => {
    mockRange.mockResolvedValueOnce({ data: [], count: 0, error: null });

    const res = await repo.queryItems(wsId, {
      query: "midnight",
      status: "active",
      sort: "title_asc",
      page: 2,
      pageSize: 10,
    });

    expect(res.total).toBe(0);
    expect(mockEq).toHaveBeenCalledWith("workspace_id", wsId);
    expect(mockIs).toHaveBeenCalledWith("deleted_at", null);
    expect(mockEq).toHaveBeenCalledWith("status", "active");
    expect(mockOr).toHaveBeenCalledWith(
      expect.stringContaining("title.ilike.%midnight%")
    );
    expect(mockOrder).toHaveBeenCalledWith("title", { ascending: true });
    expect(mockRange).toHaveBeenCalledWith(10, 19);
  });

  it("refuses permanent deletion for non-trashed items and preserves item if storage remove fails", async () => {
    mockSingle.mockResolvedValueOnce({
      data: { id: "item-1", deleted_at: null },
      error: null,
    });

    await expect(repo.permanentlyDeleteItem("item-1", wsId)).rejects.toThrow(
      /Trash/i
    );

    mockSingle.mockResolvedValueOnce({
      data: { id: "item-1", deleted_at: "2026-11-27T00:00:00Z" },
      error: null,
    });

    const assetChain: Record<string, unknown> = {};
    assetChain.select = vi.fn().mockReturnValue(assetChain);
    assetChain.eq = vi
      .fn()
      .mockReturnValueOnce(assetChain)
      .mockResolvedValueOnce({
        data: [{ storage_path: "ws-1/item-1/audio.wav" }],
      });
    mockFrom
      .mockImplementationOnce(() => buildChain())
      .mockImplementationOnce(() => assetChain);
    mockRemove.mockResolvedValueOnce({ error: { message: "Storage timeout" } });

    await expect(repo.permanentlyDeleteItem("item-1", wsId)).rejects.toThrow(
      /Storage cleanup failed/i
    );
  });
});
