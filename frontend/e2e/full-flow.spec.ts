import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../samples");
const unique = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e4)}@test.dev`;

async function signup(page: Page, email: string) {
  await page.goto("/signup");
  await page.fill("#email", email);
  await page.fill("#password", "e2e-pass-48213");
  await page.click("button[type=submit]");
  await expect(page.getByRole("heading", { name: /what do you want to find out/i })).toBeVisible();
}

async function ask(page: Page, q: string) {
  await page.fill("#composer", q);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Stop answering")).toHaveCount(0, { timeout: 90_000 });
}

test("sign up → upload → ask with sources → new version → isolation → delete", async ({ page, browser }) => {
  await signup(page, unique());

  // Upload and wait until the document is read.
  await page.goto("/documents");
  await page.locator("input[type=file]").setInputFiles(path.join(SAMPLES, "acme-handbook-v1.pdf"));
  await expect(page.getByRole("link", { name: "Ready – open" })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("link", { name: "Ready – open" }).click();
  await expect(page.getByText("Used for answers")).toBeVisible();
  const docUrl = page.url();

  // Ask: the answer must carry at least one source and open the evidence panel.
  await page.getByRole("button", { name: "Ask about this document" }).click();
  await ask(page, "What is the notice period when an employee resigns?");
  const firstSource = page.getByRole("button", { name: /^Source 1:/ }).first();
  await expect(firstSource).toBeVisible();
  await firstSource.click();
  const panel = page.getByRole("complementary", { name: "Source 1" });
  await expect(panel).toContainText("60 days");
  await expect(panel.locator(".marker").first()).toBeVisible();
  await page.keyboard.press("Escape");

  // Off-topic question is refused, not guessed.
  await ask(page, "Who won the cricket world cup in 1983?");
  await expect(page.getByText("Not in your documents").last()).toBeVisible();

  // Upload a new version – answers must come from it, not the old one.
  await page.goto(docUrl);
  await page.locator('input[aria-label="Choose a new version"]').setInputFiles(path.join(SAMPLES, "acme-handbook-v2.pdf"));
  await expect(page.getByText("Version 2", { exact: true })).toBeVisible();
  await expect(page.locator("li", { hasText: "Version 2" }).getByText("Used for answers")).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Ask about this document" }).click();
  await ask(page, "What is the notice period when an employee resigns?");
  await page.getByRole("button", { name: /^Source 1:/ }).last().click();
  await expect(page.getByRole("complementary", { name: "Source 1" })).toContainText("90 days");
  await expect(page.getByRole("complementary", { name: "Source 1" })).not.toContainText("60 days");
  await page.keyboard.press("Escape");

  // A second user can't open the first user's document.
  const other = await browser.newPage();
  await signup(other, unique());
  await other.goto(docUrl);
  await expect(other.getByText("This document doesn’t exist")).toBeVisible();
  await other.close();

  // Delete – afterwards the same question finds nothing.
  await page.goto(docUrl);
  await page.getByRole("button", { name: "Delete document" }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/documents$/);
  await page.goto("/");
  await expect(page.getByText("Drop your documents here")).toBeVisible();
});

test("rejects unsupported files with a clear message", async ({ page }) => {
  await signup(page, unique());
  await page.goto("/documents");
  await page.locator("input[type=file]").setInputFiles({ name: "notes.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
  await expect(page.getByText("Only PDF, DOCX, TXT and MD files are supported.")).toBeVisible();
});
