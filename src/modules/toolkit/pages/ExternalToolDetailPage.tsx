import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Monitor,
  Settings,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { Link, useParams } from "react-router";
import { CopyTextButton } from "@/modules/toolkit/components/CopyTextButton";
import { RelatedKnowledgePanel } from "@/modules/toolkit/components/RelatedKnowledgePanel";
import { ExecutionTypeBadge } from "@/modules/toolkit/components/ToolkitBadges";
import { EXTERNAL_TOOL_CATEGORY_LABELS } from "@/modules/toolkit/schemas/toolkit.schemas";
import { getExternalToolBySlug } from "@/modules/toolkit/services/toolkitService";
import { EmptyState } from "@/shared/components/empty-state";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * Structured reference sheet for an external cybersecurity tool, featuring official links,
 * installation guidance, OS support, CLI/UI examples, and CyberNexus concept links.
 */
export function ExternalToolDetailPage(): React.JSX.Element {
  const { toolSlug = "" } = useParams();
  const tool = getExternalToolBySlug(toolSlug);

  useDocumentTitle(tool ? `${tool.name} — External Tool Directory` : "External Tool Not Found");

  if (!tool) {
    return (
      <EmptyState
        icon={Monitor}
        title="External tool entry not found"
        description={`No external cybersecurity tool matches slug "${toolSlug}".`}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={ROUTES.TOOLS}>
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Return to Toolkit
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.TOOLS}>
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Back to Practical Toolkit
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{EXTERNAL_TOOL_CATEGORY_LABELS[tool.category]}</Badge>
          <ExecutionTypeBadge executionType={tool.executionType} />
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{tool.name}</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{tool.shortDescription}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <a href={tool.officialWebsiteUrl} target="_blank" rel="noopener noreferrer">
              Official Website
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={tool.officialDocsUrl} target="_blank" rel="noopener noreferrer">
              Official Documentation
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-900 dark:text-sky-200"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>External Reference Entry:</strong> {tool.name} is third-party software and does
          <strong> NOT execute inside CyberNexus</strong>. Install and operate it only on authorized
          workstations, containers, or isolated lab networks.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              Primary Purpose & Practical Applications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <p className="leading-relaxed text-foreground">{tool.primaryPurpose}</p>
            <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
              {tool.practicalApplications.map((app) => (
                <li key={app}>{app}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Platform Support & License</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Supported Operating Systems
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {tool.supportedOperatingSystems.map((os) => (
                  <Badge key={os} variant="outline">
                    {os}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                License / Availability
              </p>
              <p className="mt-1 font-medium">{tool.license}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Terminal className="h-4 w-4 text-primary" aria-hidden="true" />
            Installation Guidance & Usage Examples
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 text-xs">
          <div className="space-y-2">
            <p className="font-semibold">Installation</p>
            <div className="grid gap-3 md:grid-cols-2">
              {tool.installationGuidance.map((inst) => (
                <div key={inst.method} className="rounded-md border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{inst.method}</span>
                    <CopyTextButton value={inst.commandOrSteps} />
                  </div>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-muted/40 p-2 font-mono text-[11px]">
                    {inst.commandOrSteps}
                  </pre>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-semibold">Common Commands & Usage Examples</p>
            <div className="space-y-2.5">
              {tool.usageExamples.map((ex) => (
                <div key={ex.title} className="rounded-md border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{ex.title}</span>
                    <CopyTextButton value={ex.command} label="Copy Command" />
                  </div>
                  <pre className="mt-2 overflow-x-auto rounded bg-muted/40 p-2 font-mono text-[11px]">
                    {ex.command}
                  </pre>
                  <p className="mt-1.5 text-muted-foreground">{ex.notes}</p>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-4 w-4 text-primary" aria-hidden="true" />
              Important Configuration Details
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-4 text-xs text-muted-foreground">
              {tool.configurationNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Limitations & Authorized Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-4 text-xs text-muted-foreground">
              {tool.limitationsAndWarnings.map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <RelatedKnowledgePanel
        slug={tool.slug}
        relatedConcepts={tool.relatedConcepts}
        searchKeywords={tool.searchKeywords}
      />
    </div>
  );
}
