import { Database } from "lucide-react";
import { useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { AdminActivitySummaryBar } from "@/modules/admin/components/AdminActivitySummaryBar";
import { AuditLogPanel } from "@/modules/admin/components/AuditLogPanel";
import { ConceptAdminPanel } from "@/modules/admin/components/ConceptAdminPanel";
import { DomainAdminPanel } from "@/modules/admin/components/DomainAdminPanel";
import { GovernanceQueuePanel } from "@/modules/admin/components/GovernanceQueuePanel";
import { ResourceAdminPanel } from "@/modules/admin/components/ResourceAdminPanel";
import { SearchIndexAdminPanel } from "@/modules/admin/components/SearchIndexAdminPanel";
import { IngestionAdminPanel } from "@/modules/ingestion/components/IngestionAdminPanel";
import { EmptyState } from "@/shared/components/empty-state";
import { PageHeader } from "@/shared/components/page-header";
import { Button } from "@/shared/components/ui/button";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

type AdminTab =
  "domains" | "concepts" | "resources" | "governance" | "ingestion" | "search" | "audit";

/**
 * Administrator workspace uniting domain administration, recursive concept modeling,
 * canonical resource governance, content verification workflows, staged ingestion, and audit logs.
 */
export function AdminDashboardPage(): React.JSX.Element {
  useDocumentTitle("Administration & Governance");
  const configured = isSupabaseConfigured();
  const [activeTab, setActiveTab] = useState<AdminTab>("domains");
  const [focusedConceptId, setFocusedConceptId] = useState<string | null>(null);

  const tabs: { id: AdminTab; label: string }[] = [
    { id: "domains", label: "Domains" },
    { id: "concepts", label: "Concepts & Hierarchy" },
    { id: "resources", label: "Resources & Verification" },
    { id: "governance", label: "Governance & Revisions" },
    { id: "ingestion", label: "Ingestion & Staging" },
    { id: "search", label: "Search Index" },
    { id: "audit", label: "Audit Log" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administration & Governance"
        description="Manage CyberNexus top-level domains, recursive concept trees, staged ingestion imports, editorial verification workflows, rollbacks, and audit events."
        badge="Administrator Only"
      />

      {!configured ? (
        <EmptyState
          icon={Database}
          title="Local Supabase not configured"
          description="Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to manage domains, concepts, revisions, staged ingestion, and audit logs."
        />
      ) : (
        <>
          <AdminActivitySummaryBar
            onSelectIngestionTab={() => {
              setActiveTab("ingestion");
            }}
            onSelectGovernanceTab={() => {
              setActiveTab("governance");
            }}
            onSelectResourcesTab={() => {
              setActiveTab("resources");
            }}
          />

          <div
            role="tablist"
            aria-label="Administration sections"
            className="flex flex-wrap gap-2 border-b border-border pb-3"
          >
            {tabs.map((tab) => (
              <Button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                variant={activeTab === tab.id ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setActiveTab(tab.id);
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          {activeTab === "domains" ? <DomainAdminPanel /> : null}
          {activeTab === "concepts" ? (
            <ConceptAdminPanel
              onOpenRevisions={(conceptId) => {
                setFocusedConceptId(conceptId);
                setActiveTab("governance");
              }}
            />
          ) : null}
          {activeTab === "resources" ? <ResourceAdminPanel /> : null}
          {activeTab === "governance" ? (
            <GovernanceQueuePanel
              key={focusedConceptId ?? "default"}
              initialConceptId={focusedConceptId}
            />
          ) : null}
          {activeTab === "ingestion" ? (
            <IngestionAdminPanel
              onOpenConcepts={() => {
                setActiveTab("concepts");
              }}
              onOpenResources={() => {
                setActiveTab("resources");
              }}
            />
          ) : null}
          {activeTab === "search" ? <SearchIndexAdminPanel /> : null}
          {activeTab === "audit" ? <AuditLogPanel /> : null}
        </>
      )}
    </div>
  );
}
