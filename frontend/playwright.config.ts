import { defineConfig } from "@playwright/test";

// Runs against the full Docker stack (docker compose up --build). Uses the locally installed Chrome.
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: { baseURL: process.env.BASE_URL || "http://localhost:8080", channel: "chrome", headless: true, trace: "retain-on-failure" },
});
