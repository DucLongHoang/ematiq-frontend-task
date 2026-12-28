import { defineConfig, devices } from "@playwright/test"

const PAGE_URL = "http://localhost:4173"

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env["CI"]),
  use: { baseURL: PAGE_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm build && pnpm preview --port 4173 --strictPort",
      url: PAGE_URL,
    },
    {
      command: "pnpm dev:data-server",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env["CI"],
    },
  ],
})
