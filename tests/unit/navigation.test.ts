import { describe, expect, it } from "vitest";
import { NAV_ITEMS, ROUTES } from "@/shared/constants/navigation";
import { buildBreadcrumbs, findNavItemByPath } from "@/shared/utilities/navigation";

describe("navigation utilities", () => {
  it("contains all 8 Phase 4.1 initial routes", () => {
    const paths = NAV_ITEMS.map((item) => item.path);
    expect(paths).toEqual([
      "/",
      "/explore",
      "/search",
      "/resources",
      "/tools",
      "/learning",
      "/login",
      "/admin",
    ]);
  });

  it("builds root breadcrumb for home path", () => {
    expect(buildBreadcrumbs(ROUTES.HOME)).toEqual([{ label: "Overview" }]);
  });

  it("builds parent-child breadcrumb for known placeholder routes", () => {
    expect(buildBreadcrumbs(ROUTES.TOOLS)).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Toolkit" },
    ]);
  });

  it("builds Not Found breadcrumb for unknown paths", () => {
    expect(buildBreadcrumbs("/non-existent")).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Not Found" },
    ]);
  });

  it("builds breadcrumbs for authentication routes", () => {
    expect(buildBreadcrumbs(ROUTES.REGISTER)).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Create Account" },
    ]);
    expect(buildBreadcrumbs(ROUTES.FORGOT_PASSWORD)).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Forgot Password" },
    ]);
    expect(buildBreadcrumbs(ROUTES.RESET_PASSWORD)).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Reset Password" },
    ]);
  });

  it("builds breadcrumbs for domain and concept detail routes", () => {
    expect(buildBreadcrumbs("/domains/cryptography")).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Explore", href: ROUTES.EXPLORE },
      { label: "cryptography" },
    ]);
    expect(buildBreadcrumbs("/concepts/zero-trust")).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Explore", href: ROUTES.EXPLORE },
      { label: "zero-trust" },
    ]);
    expect(buildBreadcrumbs("/resources/rfc-8446")).toEqual([
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Resources", href: ROUTES.RESOURCES },
      { label: "rfc-8446" },
    ]);
  });

  it("finds matching navigation item or returns undefined", () => {
    expect(findNavItemByPath(ROUTES.SEARCH)?.label).toBe("Search");
    expect(findNavItemByPath("/missing")).toBeUndefined();
  });
});
