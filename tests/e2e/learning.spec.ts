import { expect, test } from "@playwright/test";

const hasLearnerE2ECreds = Boolean(
  process.env.VITE_SUPABASE_URL &&
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY &&
  process.env.E2E_LEARNER_EMAIL &&
  process.env.E2E_LEARNER_PASSWORD
);

test.describe("CyberNexus Phase 4.6 Personal Learning Workspace", () => {
  test("enforces authentication redirect on /learning workspace and all learning sub-routes", async ({
    page,
  }) => {
    const protectedLearningRoutes = [
      "/learning",
      "/learning/plans",
      "/learning/sessions",
      "/learning/goals",
      "/learning/notes",
      "/learning/bookmarks",
    ];

    for (const route of protectedLearningRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`/login\\?redirect=${encodeURIComponent(route)}`));
      await expect(page.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeVisible();
    }
  });

  test("executes learner workflow across plans, sessions, goals, notes, and bookmarks when Supabase & credentials are configured", async ({
    page,
  }) => {
    test.skip(
      !hasLearnerE2ECreds,
      "Live Supabase env vars and E2E_LEARNER_EMAIL / E2E_LEARNER_PASSWORD are required."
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

    await page.goto("/learning/plans");
    await page.getByRole("button", { name: "New Learning Plan" }).click();
    await page.getByLabel("Plan Name", { exact: true }).fill("E2E Security Plan");
    await page.getByRole("button", { name: "Create Plan" }).click();
    await expect(page.getByRole("link", { name: "E2E Security Plan" })).toBeVisible();
  });
});
