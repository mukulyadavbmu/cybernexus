import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = ["/", "/explore", "/search", "/resources", "/tools", "/offline", "/login"];

test.describe("Phase 12 Accessibility & Keyboard Navigation Audit (WCAG 2.2 AA checks)", () => {
  test("verifies semantic landmarks, skip link, single h1, heading order, and labeled controls across primary routes", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      await expect(page.locator("main#main-content h1")).toBeVisible();

      const audit = await page.evaluate(() => {
        const headerCount = document.querySelectorAll("header").length;
        const main = document.querySelector("main#main-content");
        const navCount = document.querySelectorAll("nav").length;
        const h1List = Array.from(document.querySelectorAll("h1"));

        const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6")).map((el) =>
          Number(el.tagName.slice(1))
        );
        let skippedLevel = false;
        for (let i = 1; i < headings.length; i += 1) {
          const prev = headings[i - 1] ?? 1;
          const curr = headings[i] ?? 1;
          if (curr - prev > 1) {
            skippedLevel = true;
            break;
          }
        }

        const unlabeledInputs: string[] = [];
        for (const el of document.querySelectorAll("input, select, textarea")) {
          const input = el as HTMLElement;
          if (input.offsetParent === null) continue;
          const id = input.getAttribute("id");
          const hasLabelFor = id ? Boolean(document.querySelector(`label[for="${id}"]`)) : false;
          const wrappedByLabel = Boolean(input.closest("label"));
          const hasAria =
            Boolean(input.getAttribute("aria-label")) ||
            Boolean(input.getAttribute("aria-labelledby")) ||
            Boolean(input.getAttribute("title"));
          if (!hasLabelFor && !wrappedByLabel && !hasAria) {
            unlabeledInputs.push(input.outerHTML.slice(0, 80));
          }
        }

        const unlabeledButtons: string[] = [];
        for (const btn of document.querySelectorAll("button")) {
          const button = btn as HTMLElement;
          if (button.offsetParent === null) continue;
          const text = button.textContent.trim();
          const hasAria =
            Boolean(button.getAttribute("aria-label")) ||
            Boolean(button.getAttribute("aria-labelledby")) ||
            Boolean(button.getAttribute("title"));
          if (!text && !hasAria) {
            unlabeledButtons.push(button.outerHTML.slice(0, 80));
          }
        }

        return {
          headerCount,
          hasMain: Boolean(main),
          navCount,
          h1Count: h1List.length,
          skippedLevel,
          unlabeledInputs,
          unlabeledButtons,
        };
      });

      expect(audit.headerCount, `${route}: expected header landmark`).toBeGreaterThanOrEqual(1);
      expect(audit.hasMain, `${route}: expected <main id="main-content">`).toBe(true);
      expect(audit.navCount, `${route}: expected nav landmark`).toBeGreaterThanOrEqual(1);
      expect(audit.h1Count, `${route}: expected single <h1>`).toBe(1);
      expect(audit.skippedLevel, `${route}: heading hierarchy skipped a level`).toBe(false);
      expect(audit.unlabeledInputs, `${route}: unlabeled form controls found`).toEqual([]);
      expect(audit.unlabeledButtons, `${route}: unlabeled buttons found`).toEqual([]);
    }

    // Verify skip-to-main link focuses cleanly via keyboard Tab and no horizontal overflow at 375px mobile width
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.keyboard.press("Tab");
    const activeHref = await page.evaluate(
      () => (document.activeElement as HTMLAnchorElement | null)?.getAttribute("href") ?? ""
    );
    expect(activeHref).toBe("#main-content");

    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowPx).toBeLessThanOrEqual(1);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
