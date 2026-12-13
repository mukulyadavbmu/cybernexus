import { expect, test } from "@playwright/test";

test.describe("CyberNexus Phase 9 Practical Toolkit", () => {
  test("browses built-in utilities and external tools directory and interacts with browser tools", async ({
    page,
  }) => {
    await page.goto("/tools");

    await expect(
      page.getByRole("heading", { level: 1, name: "Practical Cybersecurity Toolkit" })
    ).toBeVisible();

    await expect(page.getByRole("tab", { name: /Built-in Utilities \(20\)/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /External Tools Directory \(26\)/i })).toBeVisible();

    // Open Subnet Calculator directly from directory
    await page.getByRole("link", { name: "Subnet Calculator" }).click();
    await expect(page).toHaveURL(/\/tools\/utilities\/subnet-calculator$/);
    await expect(page.getByRole("heading", { level: 1, name: "Subnet Calculator" })).toBeVisible();
    await expect(page.getByText("10.20.40.0", { exact: true })).toBeVisible();

    // Open JWT Decoder and verify prominent non-verification warning
    await page.goto("/tools/utilities/jwt-decoder");
    await expect(page.getByRole("heading", { level: 1, name: "JWT Decoder" })).toBeVisible();
    await expect(page.getByText(/Signature NOT Verified/i)).toBeVisible();

    // Open External Tool reference page (Nmap) and verify non-execution banner
    await page.goto("/tools/directory/nmap");
    await expect(page.getByRole("heading", { level: 1, name: "Nmap" })).toBeVisible();
    await expect(page.getByText(/NOT execute inside CyberNexus/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Official Website/i })).toHaveAttribute(
      "href",
      "https://nmap.org/"
    );
  });
});
