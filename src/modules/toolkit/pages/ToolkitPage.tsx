import { Monitor, Search, ShieldCheck, Wrench } from "lucide-react";
import { useState } from "react";
import { ToolCard } from "@/modules/toolkit/components/ToolCard";
import { EXTERNAL_TOOLS_CATALOG } from "@/modules/toolkit/data/externalToolsCatalog";
import { BUILT_IN_UTILITIES_CATALOG } from "@/modules/toolkit/data/utilitiesCatalog";
import {
  BUILTIN_UTILITY_CATEGORY_LABELS,
  EXTERNAL_TOOL_CATEGORY_LABELS,
} from "@/modules/toolkit/schemas/toolkit.schemas";
import { listBuiltInUtilities, listExternalTools } from "@/modules/toolkit/services/toolkitService";
import type {
  BuiltInUtilityCategory,
  ExternalToolCategory,
} from "@/modules/toolkit/types/toolkit.types";
import { EmptyState } from "@/shared/components/empty-state";
import { PageHeader } from "@/shared/components/page-header";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

type ToolkitSection = "all" | "utilities" | "external";

/**
 * Main `/tools` landing hub separating in-browser cybersecurity utilities from
 * the external security tools reference directory with instant filtering.
 */
export function ToolkitPage(): React.JSX.Element {
  useDocumentTitle("Practical Cybersecurity Toolkit");

  const [section, setSection] = useState<ToolkitSection>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [utilityCategory, setUtilityCategory] = useState<BuiltInUtilityCategory | "all">("all");
  const [externalCategory, setExternalCategory] = useState<ExternalToolCategory | "all">("all");

  const filteredUtilities =
    section === "external" ? [] : listBuiltInUtilities(utilityCategory, searchQuery);
  const filteredExternal =
    section === "utilities" ? [] : listExternalTools(externalCategory, searchQuery);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Practical Cybersecurity Toolkit"
        description="Browser-local security utilities paired with a curated directory of official external cybersecurity tools and reference workflows."
        badge="Phase 9 Toolkit"
      />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-emerald-600/30 bg-emerald-600/5 p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Built-in Utilities ({String(BUILT_IN_UTILITIES_CATALOG.length)}) — Browser Execution
          </p>
          <p className="mt-1 text-muted-foreground">
            Run locally inside your browser using TypeScript and Web Crypto. Passwords, HMAC keys,
            JWTs, and capture files stay in local browser memory.
          </p>
        </div>

        <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300">
            <Monitor className="h-4 w-4" aria-hidden="true" />
            External Tools Directory ({String(EXTERNAL_TOOLS_CATALOG.length)}) — Reference Entries
          </p>
          <p className="mt-1 text-muted-foreground">
            Reference profiles with official links, OS support, install commands, and safe usage
            guides. External software does not execute inside CyberNexus.
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="tablist" aria-label="Toolkit sections" className="flex flex-wrap gap-2">
            <Button
              type="button"
              role="tab"
              aria-selected={section === "all"}
              size="sm"
              variant={section === "all" ? "default" : "outline"}
              onClick={() => {
                setSection("all");
              }}
            >
              All Entries (
              {String(BUILT_IN_UTILITIES_CATALOG.length + EXTERNAL_TOOLS_CATALOG.length)})
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={section === "utilities"}
              size="sm"
              variant={section === "utilities" ? "default" : "outline"}
              onClick={() => {
                setSection("utilities");
              }}
            >
              Built-in Utilities ({String(BUILT_IN_UTILITIES_CATALOG.length)})
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={section === "external"}
              size="sm"
              variant={section === "external" ? "default" : "outline"}
              onClick={() => {
                setSection("external");
              }}
            >
              External Tools Directory ({String(EXTERNAL_TOOLS_CATALOG.length)})
            </Button>
          </div>

          <div className="relative w-full md:w-80">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Filter toolkit utilities and external tools"
              placeholder="Search subnet, JWT, Wireshark, Ghidra..."
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
              }}
              className="pl-9"
            />
          </div>
        </div>

        {section !== "external" ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-xs">
            <span className="mr-1 font-medium text-muted-foreground">Utility Categories:</span>
            <Button
              type="button"
              size="sm"
              variant={utilityCategory === "all" ? "secondary" : "ghost"}
              onClick={() => {
                setUtilityCategory("all");
              }}
            >
              All
            </Button>
            {(
              Object.entries(BUILTIN_UTILITY_CATEGORY_LABELS) as [BuiltInUtilityCategory, string][]
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={utilityCategory === key ? "secondary" : "ghost"}
                onClick={() => {
                  setUtilityCategory(key);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        ) : null}

        {section !== "utilities" ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-xs">
            <span className="mr-1 font-medium text-muted-foreground">External Categories:</span>
            <Button
              type="button"
              size="sm"
              variant={externalCategory === "all" ? "secondary" : "ghost"}
              onClick={() => {
                setExternalCategory("all");
              }}
            >
              All
            </Button>
            {(
              Object.entries(EXTERNAL_TOOL_CATEGORY_LABELS) as [ExternalToolCategory, string][]
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={externalCategory === key ? "secondary" : "ghost"}
                onClick={() => {
                  setExternalCategory(key);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {filteredUtilities.length === 0 && filteredExternal.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No matching utilities or external tools"
          description="Try clearing category filters or adjusting your keyword search."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setUtilityCategory("all");
                setExternalCategory("all");
                setSection("all");
              }}
            >
              Reset Toolkit Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-8">
          {filteredUtilities.length > 0 ? (
            <section aria-label="Built-in Browser Utilities" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">
                  Built-in Utilities ({String(filteredUtilities.length)})
                </h2>
                <span className="text-xs text-muted-foreground">
                  Executes locally inside your browser
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredUtilities.map((util) => (
                  <ToolCard
                    key={util.slug}
                    title={util.title}
                    description={util.shortDescription}
                    categoryLabel={BUILTIN_UTILITY_CATEGORY_LABELS[util.category]}
                    executionType={util.executionType}
                    to={ROUTES.TOOL_UTILITY_DETAIL(util.slug)}
                    tags={util.relatedConcepts}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {filteredExternal.length > 0 ? (
            <section aria-label="External Cybersecurity Tools Directory" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">
                  External Tools Directory ({String(filteredExternal.length)})
                </h2>
                <span className="text-xs text-muted-foreground">
                  External desktop / CLI / VM tools installed independently
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredExternal.map((tool) => (
                  <ToolCard
                    key={tool.slug}
                    title={tool.name}
                    description={tool.shortDescription}
                    categoryLabel={EXTERNAL_TOOL_CATEGORY_LABELS[tool.category]}
                    executionType={tool.executionType}
                    to={ROUTES.TOOL_DIRECTORY_DETAIL(tool.slug)}
                    tags={tool.supportedOperatingSystems}
                    officialUrl={tool.officialWebsiteUrl}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
