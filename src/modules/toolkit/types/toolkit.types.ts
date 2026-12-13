export type ToolkitExecutionType =
  "browser_utility" | "browser_with_explicit_network" | "external_tool";

export type BuiltInUtilityCategory =
  "networking" | "web_api" | "cryptography" | "system_analysis" | "security_analysis";

export type ExternalToolCategory =
  | "web_application"
  | "network_analysis"
  | "reverse_engineering_forensics"
  | "malware_analysis"
  | "cloud_container"
  | "active_directory_identity"
  | "cryptography";

export interface BuiltInUtilityExample {
  label: string;
  inputSummary: string;
  expectedInsight: string;
}

export interface BuiltInUtilityMeta {
  slug: string;
  title: string;
  shortDescription: string;
  category: BuiltInUtilityCategory;
  executionType: ToolkitExecutionType;
  conceptExplanation: string;
  securityNotice: string;
  limitations: string[];
  examples: BuiltInUtilityExample[];
  relatedConcepts: string[];
  searchKeywords: string[];
}

export interface ExternalToolCommandExample {
  title: string;
  command: string;
  notes: string;
}

export interface ExternalToolEntry {
  slug: string;
  name: string;
  category: ExternalToolCategory;
  executionType: "external_tool";
  shortDescription: string;
  primaryPurpose: string;
  practicalApplications: string[];
  officialWebsiteUrl: string;
  officialDocsUrl: string;
  license: string;
  supportedOperatingSystems: string[];
  installationGuidance: {
    method: string;
    commandOrSteps: string;
  }[];
  usageExamples: ExternalToolCommandExample[];
  configurationNotes: string[];
  limitationsAndWarnings: string[];
  relatedConcepts: string[];
  searchKeywords: string[];
}

export interface ToolkitSearchMatch {
  kind: "utility" | "external_tool";
  slug: string;
  title: string;
  description: string;
  categoryLabel: string;
  executionType: ToolkitExecutionType;
  route: string;
}
