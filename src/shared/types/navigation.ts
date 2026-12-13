import type { LucideIcon } from "lucide-react";

export type NavSection = "platform" | "governance";

export type ImplementationStage = "foundation" | "planned";

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  section: NavSection;
  description: string;
  plannedPhase: string;
  stage: ImplementationStage;
  icon: LucideIcon;
}

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}
