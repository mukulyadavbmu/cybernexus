import { expect, test } from "@playwright/test";

const hasRealSupabaseCredentials = Boolean(
  process.env.VITE_SUPABASE_URL &&
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY &&
  process.env.E2E_LEARNER_EMAIL &&
  process.env.E2E_LEARNER_PASSWORD &&
  process.env.E2E_ADMIN_EMAIL &&
  process.env.E2E_ADMIN_PASSWORD
);

test.describe("CyberNexus Phase 4.2 authentication and route guards", () => {
  test("login and registration pages render cleanly", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();
    await expect(page.getByLabel("Email address", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole("heading", { level: 1, name: "Create Account" })).toBeVisible();
    await expect(page.getByLabel("Display name", { exact: true })).toBeVisible();
  });

  test("rejects invalid login and registration form submissions", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Password is required.")).toBeVisible();

    await page.goto("/register");
    await page.getByLabel("Display name", { exact: true }).fill("A");
    await page.getByLabel("Email address", { exact: true }).fill("invalid-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByLabel("Confirm password", { exact: true }).fill("different");
    await page.getByRole("button", { name: "Create Account" }).click();

    await expect(page.getByText("Display name must be at least 2 characters.")).toBeVisible();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Password must be at least 8 characters.")).toBeVisible();
    await expect(page.getByText("Passwords do not match.")).toBeVisible();
  });

  test("redirects unauthenticated access from /learning and /admin to /login", async ({ page }) => {
    await page.goto("/learning");
    await expect(page).toHaveURL(/\/login\?redirect=%2Flearning/);
    await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin/);
    await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();
  });

  test("enforces learner/admin RBAC and logout against live local Supabase", async ({ page }) => {
    test.skip(
      !hasRealSupabaseCredentials,
      "Requires running local Supabase and E2E_LEARNER_*/E2E_ADMIN_* env vars."
    );

    await page.goto("/login");
    await page
      .getByLabel("Email address", { exact: true })
      .fill(process.env.E2E_LEARNER_EMAIL ?? "");
    await page.getByLabel("Password", { exact: true }).fill(process.env.E2E_LEARNER_PASSWORD ?? "");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/learning");
    await expect(
      page.getByRole("heading", { level: 1, name: "Personal Learning Workspace" })
    ).toBeVisible();

    await page.goto("/admin");
    await expect(page.getByRole("alert")).toContainText("Access Denied (403)");

    await page.getByRole("button", { name: "Account and session menu" }).click();
    await page.getByRole("menuitem", { name: "Sign Out" }).click();
    await expect(page.getByRole("button", { name: "Account and session menu" })).toContainText(
      "Sign In"
    );

    await page.goto("/learning");
    await expect(page).toHaveURL(/\/login\?redirect=%2Flearning/);

    await page.getByLabel("Email address", { exact: true }).fill(process.env.E2E_ADMIN_EMAIL ?? "");
    await page.getByLabel("Password", { exact: true }).fill(process.env.E2E_ADMIN_PASSWORD ?? "");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/learning$/);

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { level: 1, name: "Administration & Governance" })
    ).toBeVisible();
  });
});
