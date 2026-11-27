// @vitest-environment node
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { LocalCaptureRepository } from "@/features/capture/repositories/local-repository";
import { LocalArchiveRepository } from "@/features/archive/repositories/local-repository";

const STORAGE_DIR = path.join(os.tmpdir(), `the-source-archive-test-${process.pid}`);
const DATA_FILE = path.join(STORAGE_DIR, "data.json");

describe("Phase 3: Archive Repository, Search, Organization & Isolation", () => {
  const wsA = "00000000-0000-0000-0000-000000000010";
  const userA = "00000000-0000-0000-0000-000000000011";
  const wsB = "00000000-0000-0000-0000-000000000020";
  const userB = "00000000-0000-0000-0000-000000000021";

  let captureRepo: LocalCaptureRepository;
  let archiveRepo: LocalArchiveRepository;

  beforeEach(() => {
    process.env.LOCAL_STORAGE_DIR = STORAGE_DIR;
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify(
        {
          items: [],
          assets: [],
          tags: [],
          itemTags: [],
          collections: [],
          collectionItems: [],
        },
        null,
        2
      ),
      "utf-8"
    );
    captureRepo = new LocalCaptureRepository();
    archiveRepo = new LocalArchiveRepository();
  });

  afterAll(() => {
    delete process.env.LOCAL_STORAGE_DIR;
    if (fs.existsSync(STORAGE_DIR)) {
      fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
    }
  });

  it("supports search across title, content, and link descriptions with pagination", async () => {
    await captureRepo.saveTextItem(
      { title: "Midnight Chorus", content: "Neon skyline echoes", status: "active" },
      wsA,
      userA
    );
    await captureRepo.saveTextItem(
      { title: "Bridge Sketch", content: "Acoustic guitar chords", status: "active" },
      wsA,
      userA
    );
    await captureRepo.saveLinkItem(
      {
        url: "https://example.com/synth",
        title: "Analog Synth Reference",
        description: "Warm skyline pad textures",
      },
      wsA,
      userA,
      "Analog Synth Reference"
    );

    const searchRes = await archiveRepo.queryItems(wsA, {
      query: "skyline",
      status: "active",
      page: 1,
      pageSize: 1,
    });

    expect(searchRes.total).toBe(2);
    expect(searchRes.totalPages).toBe(2);
    expect(searchRes.items).toHaveLength(1);

    const page2 = await archiveRepo.queryItems(wsA, {
      query: "skyline",
      status: "active",
      page: 2,
      pageSize: 1,
    });
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0].id).not.toBe(searchRes.items[0].id);
  });

  it("composes contentType, favorites, sorting, tags, and collections filters", async () => {
    const note = await captureRepo.saveTextItem(
      { title: "Beta Verse", content: "Lyrics", status: "active" },
      wsA,
      userA
    );
    const note2 = await captureRepo.saveTextItem(
      { title: "Alpha Verse", content: "More lyrics", status: "active" },
      wsA,
      userA
    );
    await captureRepo.saveLinkItem(
      { url: "https://example.com", title: "Ref Link", description: "" },
      wsA,
      userA,
      "Ref Link"
    );

    const tag = await archiveRepo.createTag(wsA, "chorus");
    await archiveRepo.addTagToItem(note.id, tag.id, wsA);
    await archiveRepo.addTagToItem(note2.id, tag.id, wsA);
    await archiveRepo.toggleFavorite(note2.id, wsA, true);

    const sortedAsc = await archiveRepo.queryItems(wsA, {
      contentType: "text",
      tagId: tag.id,
      sort: "title_asc",
    });
    expect(sortedAsc.items.map((i) => i.title)).toEqual([
      "Alpha Verse",
      "Beta Verse",
    ]);

    const favOnly = await archiveRepo.queryItems(wsA, {
      contentType: "text",
      tagId: tag.id,
      favoriteOnly: true,
    });
    expect(favOnly.items).toHaveLength(1);
    expect(favOnly.items[0].id).toBe(note2.id);
  });

  it("prevents duplicate tag names in a workspace and preserves items on tag/collection delete", async () => {
    const item = await captureRepo.saveTextItem(
      { title: "Preserved Item", content: "Keep me", status: "active" },
      wsA,
      userA
    );

    const tag = await archiveRepo.createTag(wsA, "Vocals");
    await expect(archiveRepo.createTag(wsA, "vocals")).rejects.toThrow(
      /already exists/i
    );

    const col = await archiveRepo.createCollection(wsA, "Album 1", "Demos");
    await archiveRepo.addTagToItem(item.id, tag.id, wsA);
    await archiveRepo.addItemToCollection(item.id, col.id, wsA);

    await archiveRepo.deleteTag(tag.id, wsA);
    await archiveRepo.deleteCollection(col.id, wsA);

    const fetched = await archiveRepo.getItemDetail(item.id, wsA);
    expect(fetched).not.toBeNull();
    expect(fetched!.tags).toHaveLength(0);
    expect(fetched!.collections).toHaveLength(0);
  });

  it("handles archive, restore, trash, restoreFromTrash, and safe permanent deletion", async () => {
    const prep = await captureRepo.prepareUpload(
      {
        title: "Audio Take",
        originalFilename: "take.wav",
        mimeType: "audio/wav",
        fileSize: 1024,
        contentType: "audio",
      },
      wsA,
      userA
    );
    await captureRepo.saveBinaryFile(prep.storagePath, Buffer.from("audio"));
    await captureRepo.finalizeUpload(
      prep.itemId,
      prep.storagePath,
      {
        title: "Audio Take",
        originalFilename: "take.wav",
        mimeType: "audio/wav",
        fileSize: 1024,
        contentType: "audio",
      },
      wsA
    );

    // Archive and restore
    await archiveRepo.archiveItem(prep.itemId, wsA);
    expect((await archiveRepo.queryItems(wsA, { status: "archived" })).total).toBe(1);

    // Trash from archived, then restoreFromTrash -> preserves archived status!
    await archiveRepo.trashItem(prep.itemId, wsA);
    expect((await archiveRepo.queryItems(wsA, { status: "trashed" })).total).toBe(1);

    const restoredFromTrash = await archiveRepo.restoreFromTrash(prep.itemId, wsA);
    expect(restoredFromTrash.deleted_at).toBeNull();
    expect(restoredFromTrash.status).toBe("archived");

    // Permanent delete must fail if not trashed
    await expect(
      archiveRepo.permanentlyDeleteItem(prep.itemId, wsA)
    ).rejects.toThrow(/Trash/i);

    // Move back to trash and permanently delete
    await archiveRepo.trashItem(prep.itemId, wsA);
    const deleted = await archiveRepo.permanentlyDeleteItem(prep.itemId, wsA);
    expect(deleted).toBe(true);
    expect(captureRepo.getBinaryFilePath(prep.storagePath)).toBeNull();
    expect(await archiveRepo.getItemDetail(prep.itemId, wsA)).toBeNull();
  });

  it("supports bulk lifecycle, bulk tag, and bulk collection actions with partial failure reporting", async () => {
    const a1 = await captureRepo.saveTextItem(
      { title: "Item 1", content: "1", status: "active" },
      wsA,
      userA
    );
    const a2 = await captureRepo.saveTextItem(
      { title: "Item 2", content: "2", status: "active" },
      wsA,
      userA
    );
    const b1 = await captureRepo.saveTextItem(
      { title: "User B Item", content: "secret", status: "active" },
      wsB,
      userB
    );

    const tag = await archiveRepo.createTag(wsA, "bulk-tag");
    const col = await archiveRepo.createCollection(wsA, "Bulk Col");

    const bulkTagRes = await archiveRepo.bulkAddTag(
      [a1.id, a2.id, b1.id],
      tag.id,
      wsA
    );
    expect(bulkTagRes.succeededIds).toEqual([a1.id, a2.id]);
    expect(bulkTagRes.failedIds).toHaveLength(1);
    expect(bulkTagRes.failedIds[0].id).toBe(b1.id);

    const bulkColRes = await archiveRepo.bulkAddToCollection(
      [a1.id, a2.id],
      col.id,
      wsA
    );
    expect(bulkColRes.succeededIds).toEqual([a1.id, a2.id]);

    const bulkArchRes = await archiveRepo.bulkUpdateLifecycle(
      [a1.id, b1.id],
      wsA,
      "archive"
    );
    expect(bulkArchRes.succeededIds).toEqual([a1.id]);
    expect(bulkArchRes.failedIds).toHaveLength(1);
  });

  it("strictly isolates search, reads, updates, tags, collections, and deletions across workspaces", async () => {
    const secretB = await captureRepo.saveTextItem(
      { title: "Secret Lyrics B", content: "Confidential", status: "active" },
      wsB,
      userB
    );
    const tagA = await archiveRepo.createTag(wsA, "user-a-tag");
    const colA = await archiveRepo.createCollection(wsA, "user-a-col");

    expect(
      (await archiveRepo.queryItems(wsA, { query: "Secret" })).total
    ).toBe(0);
    expect(await archiveRepo.getItemDetail(secretB.id, wsA)).toBeNull();
    await expect(
      archiveRepo.toggleFavorite(secretB.id, wsA, true)
    ).rejects.toThrow();
    await expect(archiveRepo.archiveItem(secretB.id, wsA)).rejects.toThrow();
    await expect(
      archiveRepo.addTagToItem(secretB.id, tagA.id, wsA)
    ).rejects.toThrow();
    await expect(
      archiveRepo.addItemToCollection(secretB.id, colA.id, wsA)
    ).rejects.toThrow();
  });
});
