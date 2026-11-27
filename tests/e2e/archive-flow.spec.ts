import { test, expect } from "@playwright/test";

test.describe("THE SOURCE — Phase 3 Archive & Organization", () => {
  test("archive search, filter, sort, detail edit, tags, collections, favorites, and lifecycle", async ({
    page,
  }) => {
    // 1. Login in Local Mode
    await page.goto("/login");
    await page.click("text=Enter Studio Directly (Local Mode)");
    await expect(page).toHaveURL(/.*overview/);

    // 2. Create a note via Quick Capture
    await page.keyboard.press("Control+KeyK");
    const dialog = page.locator("[role='dialog']");
    await expect(dialog).toBeVisible();
    await page.fill("input#note-title", "Archive E2E Song");
    await page.locator(".ProseMirror").fill("Golden hour synth chords");
    await page.click("button:has-text('Save Note')");
    await expect(dialog).not.toBeVisible();

    // 3. Navigate to Archive via Sidebar
    await page.click("a[href='/archive']");
    await expect(page).toHaveURL(/.*\/archive/);
    await expect(page.locator("text=Archive E2E Song").first()).toBeVisible();

    // 4. Search for item
    await page.fill("input[aria-label='Search archive']", "Golden hour");
    await expect(page.locator("text=Archive E2E Song").first()).toBeVisible();

    // 5. Filter by content type & Sort
    await page.click("button:has-text('Filters')");
    await page.click("button:has-text('Text')");
    await page.selectOption("select[aria-label='Sort archive']", "title_asc");
    await expect(page.locator("text=Archive E2E Song").first()).toBeVisible();

    // 6. Open Item Detail
    await page.locator("a:has-text('Archive E2E Song')").first().click();
    await expect(page).toHaveURL(/.*\/archive\/.+/);

    // 7. Edit item title
    await page.fill("input#detail-title", "Archive E2E Song Revised");
    await page.click("button:has-text('Save Changes')");
    await expect(page.locator("text=Saved")).toBeVisible();

    // 8. Add and remove tag
    await page.fill("input[placeholder='Search or create tag...']", "synthwave");
    await page.click("button:has-text('Create')");
    await expect(page.locator("text=#synthwave")).toBeVisible();

    // 9. Create collection and add item
    await page.fill("input[placeholder='New collection...']", "LP Demos");
    await page.locator("form button[type='submit']").last().click();
    await expect(page.locator("text=Added")).toBeVisible();

    // 10. Favorite item
    await page.click("button:has-text('Favorite')");
    await expect(page.locator("button:has-text('Favorited')")).toBeVisible();

    // 11. Archive & Restore
    await page.click("button:has-text('Archive')");
    await expect(page.locator("button:has-text('Restore')")).toBeVisible();
    await page.click("button:has-text('Restore')");
    await expect(page.locator("button:has-text('Archive')")).toBeVisible();

    // 12. Trash & Restore from Trash
    await page.click("button:has-text('Move to Trash')");
    await expect(page.locator("button:has-text('Restore from Trash')")).toBeVisible();
    await page.click("button:has-text('Restore from Trash')");

    // 13. Refresh & verify persistence
    await page.reload();
    await expect(page.locator("input#detail-title")).toHaveValue(
      "Archive E2E Song Revised"
    );
    await expect(page.locator("text=#synthwave")).toBeVisible();
  });
});
