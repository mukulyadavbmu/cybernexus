import { AUTH_ROUTE_TITLES, NAV_ITEMS, ROUTES } from "@/shared/constants/navigation";
import type { BreadcrumbSegment, NavItemConfig } from "@/shared/types/navigation";

/**
 * Finds the matching navigation descriptor for a given pathname.
 */
export function findNavItemByPath(pathname: string): NavItemConfig | undefined {
  return NAV_ITEMS.find((item) => item.path === pathname);
}

/**
 * Builds accessible breadcrumb segments for the current route path.
 */
export function buildBreadcrumbs(pathname: string): BreadcrumbSegment[] {
  if (pathname === ROUTES.HOME) {
    return [{ label: "Overview" }];
  }

  const matched = findNavItemByPath(pathname);
  if (matched) {
    return [{ label: "CyberNexus", href: ROUTES.HOME }, { label: matched.label }];
  }

  const authLabel = AUTH_ROUTE_TITLES[pathname];
  if (authLabel) {
    return [{ label: "CyberNexus", href: ROUTES.HOME }, { label: authLabel }];
  }

  if (pathname.startsWith("/domains/")) {
    const slug = pathname.slice("/domains/".length);
    if (slug.length > 0 && !slug.includes("/")) {
      return [
        { label: "CyberNexus", href: ROUTES.HOME },
        { label: "Explore", href: ROUTES.EXPLORE },
        { label: slug },
      ];
    }
  }

  if (pathname.startsWith("/concepts/")) {
    const slug = pathname.slice("/concepts/".length);
    if (slug.length > 0 && !slug.includes("/")) {
      return [
        { label: "CyberNexus", href: ROUTES.HOME },
        { label: "Explore", href: ROUTES.EXPLORE },
        { label: slug },
      ];
    }
  }

  if (pathname.startsWith("/resources/")) {
    const slug = pathname.slice("/resources/".length);
    if (slug.length > 0 && !slug.includes("/")) {
      return [
        { label: "CyberNexus", href: ROUTES.HOME },
        { label: "Resources", href: ROUTES.RESOURCES },
        { label: slug },
      ];
    }
  }

  if (pathname === ROUTES.LEARNING_PLANS) {
    return [
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Learning", href: ROUTES.LEARNING },
      { label: "Plans" },
    ];
  }

  if (pathname.startsWith("/learning/plans/")) {
    const planId = pathname.slice("/learning/plans/".length);
    if (planId.length > 0 && !planId.includes("/")) {
      return [
        { label: "CyberNexus", href: ROUTES.HOME },
        { label: "Learning", href: ROUTES.LEARNING },
        { label: "Plans", href: ROUTES.LEARNING_PLANS },
        { label: "Plan Detail" },
      ];
    }
  }

  if (pathname === ROUTES.LEARNING_SESSIONS) {
    return [
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Learning", href: ROUTES.LEARNING },
      { label: "Study Sessions" },
    ];
  }

  if (pathname === ROUTES.LEARNING_GOALS) {
    return [
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Learning", href: ROUTES.LEARNING },
      { label: "Goals" },
    ];
  }

  if (pathname === ROUTES.LEARNING_NOTES) {
    return [
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Learning", href: ROUTES.LEARNING },
      { label: "Notes" },
    ];
  }

  if (pathname === ROUTES.LEARNING_BOOKMARKS) {
    return [
      { label: "CyberNexus", href: ROUTES.HOME },
      { label: "Learning", href: ROUTES.LEARNING },
      { label: "Bookmarks" },
    ];
  }

  if (pathname === ROUTES.OFFLINE) {
    return [{ label: "CyberNexus", href: ROUTES.HOME }, { label: "Offline Library" }];
  }

  if (pathname.startsWith("/tools/utilities/")) {
    const slug = pathname.slice("/tools/utilities/".length);
    if (slug.length > 0 && !slug.includes("/")) {
      return [
        { label: "CyberNexus", href: ROUTES.HOME },
        { label: "Toolkit", href: ROUTES.TOOLS },
        { label: slug },
      ];
    }
  }

  if (pathname.startsWith("/tools/directory/")) {
    const slug = pathname.slice("/tools/directory/".length);
    if (slug.length > 0 && !slug.includes("/")) {
      return [
        { label: "CyberNexus", href: ROUTES.HOME },
        { label: "Toolkit", href: ROUTES.TOOLS },
        { label: slug },
      ];
    }
  }

  return [{ label: "CyberNexus", href: ROUTES.HOME }, { label: "Not Found" }];
}
