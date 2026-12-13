import { expect, test } from "@playwright/test";

const hasLiveSupabase = Boolean(
  process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

test.describe("CyberNexus Phase 4.5 Unified Search and Discovery", () => {
  test("submits header search to /search workspace and synchronizes filters with URL", async ({
    page,
  }) => {
    await page.goto("/");

    const headerCombobox = page.getByRole("combobox", { name: "Global search" });
    await expect(headerCombobox).toBeVisible();
    await headerCombobox.fill("cryptography");
    await headerCombobox.press("Enter");

    await expect(page).toHaveURL(/\/search\?q=cryptography$/);
    await expect(page.getByRole("heading", { level: 1, name: "Global Search" })).toBeVisible();

    const pageInput = page.getByRole("searchbox", {
      name: "Search knowledge and resources",
    });
    await expect(pageInput).toHaveValue("cryptography");

    if (!hasLiveSupabase) {
      await expect(page.getByText(/Local Supabase not configured/i)).toBeVisible();
      return;
    }

    await page.getByRole("tab", { name: "Domains" }).click();
    await expect(page).toHaveURL(/type=domain/);

    await page.getByLabel("Sort Order").selectOption("alphabetical");
    await expect(page).toHaveURL(/sort=alphabetical/);

    await page.getByRole("button", { name: "Reset filters" }).click();
    await expect(page).toHaveURL(/\/search\?q=cryptography$/);
  });

  test("searches live local seeded domains and supports technical query punctuation", async ({
    page,
  }) => {
    test.skip(!hasLiveSupabase, "Live Supabase env vars are required for live search E2E check.");

    await page.goto("/search?q=Cryptography");
    await expect(
      page.getByRole("link", { name: /Cryptography and Post-Quantum Cryptography/i })
    ).toBeVisible();

    const pageInput = page.getByRole("searchbox", {
      name: "Search knowledge and resources",
    });
    await pageInput.fill("C++");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/\/search\?q=C%2B%2B$/);
  });
});
