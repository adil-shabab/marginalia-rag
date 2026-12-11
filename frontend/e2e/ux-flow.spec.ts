import { expect, test } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../samples/test-pack");

test("first-run journey: clean names, try-asking, best match, follow-ups, manage from the list", async ({ page }) => {
  await page.goto("/signup");
  await page.fill("#email", `ux-${Date.now()}@test.dev`);
  await page.fill("#password", "ux-e2e-pass-5521");
  await page.click("button[type=submit]");

  // Add a file from the question box on the home screen; a "ready" notice offers to ask about it.
  await page.locator('input[type=file][accept=".pdf,.docx,.txt,.md"]').last().setInputFiles(path.join(PACK, "01-lease-agreement.pdf"));
  await expect(page.getByText("“Lease agreement” is ready.")).toBeVisible({ timeout: 90_000 });

  // Home suggests questions from the document; one click gives a scoped answer with the best match first.
  await page.goto("/");
  const card = page.getByRole("button", { name: /lease agreement say about rent and deposit/i });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click();
  const best = page.locator("article").first();
  await expect(best).toContainText("32,000");
  await expect(best.locator(".marker").first()).toBeVisible();
  await expect(page.getByText("Ask next")).toBeVisible();

  // Something the document doesn't cover: refused, with next steps.
  await page.fill("#composer", "Who won the cricket world cup in 1983?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Not in your documents").last()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Rephrase the question" })).toBeVisible();

  // Rename from the list without opening the document.
  await page.goto("/documents");
  await page.getByRole("button", { name: "Actions for Lease agreement" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.fill("#rename-input", "Indiranagar flat lease");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.locator("main").getByRole("link", { name: /Indiranagar flat lease/ })).toBeVisible();

  // Keyboard help.
  await page.locator("body").click();
  await page.keyboard.press("?");
  await expect(page.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
});

test("empty account: one click on sample documents leads to a sourced answer", async ({ page }) => {
  await page.goto("/signup");
  await page.fill("#email", `samples-${Date.now()}@test.dev`);
  await page.fill("#password", "samples-e2e-4471");
  await page.click("button[type=submit]");
  await page.getByRole("button", { name: "Add samples" }).click();
  // Files may finish in one batch ("4 documents are ready.") or across two list refreshes.
  await expect(page.getByText(/documents? (are|is) ready|” is ready/).first()).toBeVisible({ timeout: 90_000 });
  const card = page.locator("#try-asking + ul button").first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click();
  await expect(page.locator("article").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("article .marker, article mark").first()).toBeVisible();
});
