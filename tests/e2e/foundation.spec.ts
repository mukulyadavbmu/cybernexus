import { expect, test } from "@playwright/test";

test.describe("CyberNexus Phase 4.1 foundation", () => {
  test("loads overview, navigates to placeholder routes, and handles unknown routes", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: "CyberNexus Platform Foundation" })
    ).toBeVisible();

    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    await nav.getByRole("link", { name: /Explore/i }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.getByRole("heading", { level: 1, name: "Explore Knowledge" })).toBeVisible();

    await nav.getByRole("link", { name: /Toolkit/i }).click();
    await expect(page).toHaveURL(/\/tools$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Practical Cybersecurity Toolkit" })
    ).toBeVisible();

    await page.goto("/unknown-path");
    await expect(page.getByRole("heading", { level: 1, name: "Page Not Found" })).toBeVisible();
    await page.getByRole("link", { name: "Return to Overview" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("supports responsive mobile navigation drawer", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const mobileNav = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(mobileNav).toBeVisible();

    await mobileNav.getByRole("link", { name: /Resources/i }).click();
    await expect(page).toHaveURL(/\/resources$/);
    await expect(page.getByRole("heading", { level: 1, name: "Learning Resources" })).toBeVisible();
  });
});
