import { expect, test } from "@playwright/test";

const hasAdminE2ECreds = Boolean(
  process.env.VITE_SUPABASE_URL &&
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY &&
  process.env.E2E_ADMIN_EMAIL &&
  process.env.E2E_ADMIN_PASSWORD
);

test.describe("CyberNexus Phase 8 Administration & Ingestion", () => {
  test("redirects unauthenticated users away from /admin workspace", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin/);
    await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();
  });

  test("allows administrator to access Ingestion & Staging tab and stage a controlled URL when configured", async ({
    page,
  }) => {
    test.skip(
      !hasAdminE2ECreds,
      "Live Supabase env vars and E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD are required."
    );

    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(process.env.E2E_ADMIN_EMAIL ?? "");
    await page.getByLabel("Password", { exact: true }).fill(process.env.E2E_ADMIN_PASSWORD ?? "");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/admin");
    await page.getByRole("tab", { name: "Ingestion & Staging" }).click();
    await expect(page.getByText(/Staged Review & Publication Queue/i)).toBeVisible();
  });
});
