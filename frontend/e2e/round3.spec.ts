import { expect, test } from "@playwright/test";

// One sign-up for the whole journey: the login/sign-up limit is 10 a minute per address,
// and every extra account makes back-to-back runs more likely to hit it.
test("recovering from mistakes: sign-up checks, chat rename and delete, dead links", async ({ page }) => {
  // Sign-up: errors appear when they help, and the form says what to fix.
  await page.goto("/signup");
  await page.click("button[type=submit]");
  await expect(page.locator("#email")).toBeFocused();
  await page.fill("#email", "someone@gmail");
  await page.locator("#email").blur();
  await expect(page.getByText(/doesn’t look like an email address/)).toBeVisible();
  const email = `round3-${Date.now()}@test.dev`;
  await page.fill("#email", email);
  await page.fill("#password", "12345678");
  await page.click("button[type=submit]");
  await expect(page.locator("#password")).toBeFocused(); // all digits: refused, focus goes to what needs fixing
  await expect(page).toHaveURL(/\/signup/);
  await page.fill("#password", "round3-e2e-8823");
  await page.click("button[type=submit]");

  // A chat to manage.
  await page.getByRole("button", { name: "Add samples" }).click();
  await expect(page.locator("#try-asking + ul button").first()).toBeVisible({ timeout: 90_000 });
  await page.fill("#composer", "Are pets allowed?");
  await page.keyboard.press("Enter");
  await expect(page.locator("article").first()).toBeVisible({ timeout: 30_000 });
  const chatUrl = page.url();

  // Rename from the sidebar.
  const sidebar = page.locator("aside");
  await sidebar.getByRole("button", { name: /Actions for chat/ }).first().click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const name = sidebar.getByRole("textbox", { name: "Chat name" });
  await name.fill("Pets in the flat");
  await name.press("Enter");
  await expect(sidebar.getByRole("link", { name: "Pets in the flat" })).toBeVisible();

  // Delete it; the open chat closes and its link becomes a dead end with a way out.
  await sidebar.getByRole("button", { name: "Actions for chat Pets in the flat" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Delete chat" }).click();
  await expect(sidebar.getByRole("link", { name: "Pets in the flat" })).toHaveCount(0);
  await page.goto(chatUrl);
  await expect(page.getByRole("heading", { name: "This chat doesn’t exist" })).toBeVisible();
  await page.getByRole("link", { name: "Start a new chat" }).click();
  await expect(page).toHaveURL(/\/$/);
});
