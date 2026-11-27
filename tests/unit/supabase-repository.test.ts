// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SupabaseCaptureRepository } from "@/features/capture/repositories/supabase-repository";
import { getCaptureRepository } from "@/features/capture/repositories";

const mockSingle = vi.fn();
const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockEq = vi.fn();
const mockIn = vi.fn();
const mockOrder = vi.fn();
const mockLimit = vi.fn();
const mockCreateSignedUrl = vi.fn();
const mockRemove = vi.fn();

const buildQueryChain = () => {
  const chain: Record<string, unknown> = {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
    eq: mockEq,
    in: mockIn,
    order: mockOrder,
    limit: mockLimit,
    single: mockSingle,
  };
  mockSelect.mockReturnValue(chain);
  mockInsert.mockReturnValue(chain);
  mockUpdate.mockReturnValue(chain);
  mockDelete.mockReturnValue(chain);
  mockEq.mockReturnValue(chain);
  mockIn.mockReturnValue(chain);
  mockOrder.mockReturnValue(chain);
  return chain;
};

const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: mockFrom,
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: mockCreateSignedUrl,
        remove: mockRemove,
      })),
    },
  })),
}));

describe("SupabaseCaptureRepository", () => {
  const workspaceId = "ws-supabase-1";
  const userId = "user-supabase-1";
  let repo: SupabaseCaptureRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_DATA_MODE = "supabase";
    repo = new SupabaseCaptureRepository();
    mockFrom.mockImplementation(() => buildQueryChain());
  });

  it("selects SupabaseCaptureRepository when NEXT_PUBLIC_DATA_MODE=supabase", () => {
    process.env.NEXT_PUBLIC_DATA_MODE = "supabase";
    expect(getCaptureRepository()).toBeInstanceOf(SupabaseCaptureRepository);
  });

  it("creates a text item and throws on Supabase error without silent fallback", async () => {
    const savedRow = {
      id: "item-1",
      workspace_id: workspaceId,
      created_by: userId,
      title: "Studio Note",
      kind: "note",
      content_type: "text",
      status: "active",
      content: "Verse 1",
    };

    mockSingle.mockResolvedValueOnce({ data: savedRow, error: null });

    const item = await repo.saveTextItem(
      { title: "Studio Note", content: "Verse 1", status: "active" },
      workspaceId,
      userId
    );
    expect(item.id).toBe("item-1");
    expect(mockFrom).toHaveBeenCalledWith("items");

    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { message: "RLS policy violation" },
    });

    await expect(
      repo.saveTextItem(
        { title: "Fail", content: "X", status: "active" },
        workspaceId,
        userId
      )
    ).rejects.toThrow("RLS policy violation");
  });

  it("updates an existing item and changes status scoped to workspaceId", async () => {
    const updatedRow = {
      id: "item-1",
      workspace_id: workspaceId,
      title: "Updated Title",
      status: "archived",
    };
    mockSingle.mockResolvedValueOnce({ data: updatedRow, error: null });

    const res = await repo.updateItem("item-1", workspaceId, {
      title: "Updated Title",
      status: "archived",
    });

    expect(res.title).toBe("Updated Title");
    expect(mockEq).toHaveBeenCalledWith("id", "item-1");
    expect(mockEq).toHaveBeenCalledWith("workspace_id", workspaceId);
  });

  it("rejects signed URL requests for paths outside the authorized workspace", async () => {
    const url = await repo.getSignedUrl("other-ws/item-1/file.wav", workspaceId);
    expect(url).toBeNull();
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  it("generates a 1-hour signed URL for an authorized workspace path", async () => {
    mockCreateSignedUrl.mockResolvedValueOnce({
      data: { signedUrl: "https://uxewmjwqkerimgnsswch.supabase.co/storage/v1/object/sign/..." },
      error: null,
    });

    const url = await repo.getSignedUrl(`${workspaceId}/item-1/take.wav`, workspaceId);
    expect(url).toContain("supabase.co/storage/v1/object/sign/");
    expect(mockCreateSignedUrl).toHaveBeenCalledWith(
      `${workspaceId}/item-1/take.wav`,
      3600
    );
  });
});
