import { expect, test } from "@playwright/test";

test.describe("CyberNexus Phase 4.4 resource routes", () => {
  test("renders /resources directory and /resources/:slug detail cleanly without auth", async ({
    page,
  }) => {
    await page.goto("/resources");
    await expect(page.getByRole("heading", { level: 1, name: "Learning Resources" })).toBeVisible();

    await page.goto("/resources/rfc-8446");
    await expect(
      page.getByRole("heading", {
        name: /Local Supabase not configured|Resource not found|RFC/i,
      })
    ).toBeVisible();
  });

  test("continues protecting /admin resource management from anonymous users", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin/);
    await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();
  });
});
