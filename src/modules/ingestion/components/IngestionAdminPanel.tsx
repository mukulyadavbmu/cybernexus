import { useState } from "react";
import { BatchImportWorkspace } from "@/modules/ingestion/components/BatchImportWorkspace";
import { ControlledUrlSubmissionForm } from "@/modules/ingestion/components/ControlledUrlSubmissionForm";
import { IngestionReviewQueue } from "@/modules/ingestion/components/IngestionReviewQueue";
import { Button } from "@/shared/components/ui/button";

type IngestionWorkspaceView = "queue" | "batch_import" | "url_submission";

interface IngestionAdminPanelProps {
  onOpenConcepts?: () => void;
  onOpenResources?: () => void;
}

/**
 * Orchestrates the Phase 8 Ingestion & Staging Workspace inside `/admin`:
 * - Review queue & jobs monitor (awaiting review, approved, rejected, failed, published)
 * - JSON & CSV staged batch importer (plus AI-generated draft provenance)
 * - Controlled SSRF-validated external URL resource submission
 */
export function IngestionAdminPanel({
  onOpenConcepts,
  onOpenResources,
}: IngestionAdminPanelProps): React.JSX.Element {
  const [view, setView] = useState<IngestionWorkspaceView>("queue");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ingestion workflows">
          <Button
            type="button"
            size="sm"
            variant={view === "queue" ? "default" : "outline"}
            onClick={() => {
              setView("queue");
            }}
          >
            Staged Queue & Jobs
          </Button>
          <Button
            type="button"
            size="sm"
            variant={view === "batch_import" ? "default" : "outline"}
            onClick={() => {
              setView("batch_import");
            }}
          >
            JSON / CSV Batch Import
          </Button>
          <Button
            type="button"
            size="sm"
            variant={view === "url_submission" ? "default" : "outline"}
            onClick={() => {
              setView("url_submission");
            }}
          >
            Controlled URL Submission
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Manual entry forms:</span>
          {onOpenConcepts ? (
            <Button type="button" size="sm" variant="ghost" onClick={onOpenConcepts}>
              Create Concept
            </Button>
          ) : null}
          {onOpenResources ? (
            <Button type="button" size="sm" variant="ghost" onClick={onOpenResources}>
              Create Resource
            </Button>
          ) : null}
        </div>
      </div>

      {view === "batch_import" ? (
        <BatchImportWorkspace
          onJobSubmitted={(jobId) => {
            setSelectedJobId(jobId);
            setView("queue");
          }}
        />
      ) : null}

      {view === "url_submission" ? (
        <ControlledUrlSubmissionForm
          onStaged={(jobId) => {
            setSelectedJobId(jobId);
            setView("queue");
          }}
        />
      ) : null}

      {view === "queue" ? (
        <IngestionReviewQueue selectedJobId={selectedJobId} onSelectJobId={setSelectedJobId} />
      ) : null}
    </div>
  );
}
