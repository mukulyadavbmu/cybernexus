import { expect, test } from "@playwright/test";

test.describe("CyberNexus Phase 4.3 knowledge routes", () => {
  test("renders /explore, /domains/:slug, and /concepts/:slug cleanly without auth", async ({
    page,
  }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { level: 1, name: "Explore Knowledge" })).toBeVisible();

    await page.goto("/domains/cryptography");
    await expect(
      page.getByRole("heading", {
        name: /Local Supabase not configured|Domain not found|Cryptography/i,
      })
    ).toBeVisible();

    await page.goto("/concepts/zero-trust");
    await expect(
      page.getByRole("heading", {
        name: /Local Supabase not configured|Concept not found|Zero Trust/i,
      })
    ).toBeVisible();
  });

  test("continues protecting /admin governance tabs from anonymous users", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin/);
    await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();
  });
});
