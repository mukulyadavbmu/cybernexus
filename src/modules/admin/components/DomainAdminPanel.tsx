import { FolderKanban, Plus } from "lucide-react";
import { useState } from "react";
import type { DomainRow, DomainStatus } from "@/lib/supabase";
import {
  useAdminDomainsQuery,
  useCreateDomainMutation,
  useUpdateDomainMutation,
} from "@/modules/knowledge/hooks/useKnowledgeQueries";
import {
  DOMAIN_STATUS_VALUES,
  domainInputSchema,
} from "@/modules/knowledge/schemas/knowledge.schemas";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { slugify } from "@/shared/utilities/slug";

/**
 * Administrator panel for creating, editing, and updating visibility status of top-level domains.
 */
export function DomainAdminPanel(): React.JSX.Element {
  const domainsQuery = useAdminDomainsQuery();
  const createMutation = useCreateDomainMutation();
  const updateMutation = useUpdateDomainMutation();

  const [editingDomain, setEditingDomain] = useState<DomainRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("");
  const [displayOrder, setDisplayOrder] = useState("100");
  const [status, setStatus] = useState<DomainStatus>("draft");
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingDomain(null);
    setName("");
    setSlug("");
    setSlugManual(false);
    setDescription("");
    setIcon("");
    setDisplayOrder("100");
    setStatus("draft");
    setFormError(null);
  };

  const startEditing = (domain: DomainRow) => {
    setEditingDomain(domain);
    setName(domain.name);
    setSlug(domain.slug);
    setSlugManual(true);
    setDescription(domain.description);
    setIcon(domain.icon ?? "");
    setDisplayOrder(String(domain.display_order));
    setStatus(domain.status as DomainStatus);
    setFormError(null);
  };

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedOrder = Number.parseInt(displayOrder.trim(), 10);
    if (Number.isNaN(parsedOrder)) {
      setFormError("Display order must be a valid integer.");
      return;
    }

    const parsed = domainInputSchema.safeParse({
      name,
      slug,
      description,
      icon: icon.trim() || undefined,
      displayOrder: parsedOrder,
      status,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please inspect domain fields.");
      return;
    }

    try {
      if (editingDomain) {
        await updateMutation.mutateAsync({
          domainId: editingDomain.id,
          input: parsed.data,
        });
      } else {
        await createMutation.mutateAsync(parsed.data);
      }
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to save domain.");
    }
  };

  if (domainsQuery.isLoading) {
    return <LoadingState label="Loading domains..." />;
  }

  if (domainsQuery.isError) {
    return (
      <ErrorState
        message={
          domainsQuery.error instanceof Error
            ? domainsQuery.error.message
            : "Failed to load domains."
        }
        onRetry={() => void domainsQuery.refetch()}
      />
    );
  }

  const domains = domainsQuery.data ?? [];
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
            {editingDomain ? `Edit Domain: ${editingDomain.name}` : "Create Domain"}
          </CardTitle>
          <CardDescription>
            Domains are extensible top-level knowledge branches. Seeded with the 30 SRS v1.0
            domains; additional domains may be added or archived at any time.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="domain-name" className="text-sm font-medium">
                Name
              </label>
              <Input
                id="domain-name"
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setName(next);
                  if (!slugManual && !editingDomain) {
                    setSlug(slugify(next));
                  }
                }}
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="domain-slug" className="text-sm font-medium">
                Slug
              </label>
              <Input
                id="domain-slug"
                value={slug}
                onChange={(e) => {
                  setSlugManual(true);
                  setSlug(e.target.value);
                }}
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="domain-desc" className="text-sm font-medium">
                Description
              </label>
              <textarea
                id="domain-desc"
                rows={3}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                }}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="domain-icon" className="text-sm font-medium">
                  Icon Key
                </label>
                <Input
                  id="domain-icon"
                  value={icon}
                  onChange={(e) => {
                    setIcon(e.target.value);
                  }}
                  placeholder="shield"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="domain-order" className="text-sm font-medium">
                  Order
                </label>
                <Input
                  id="domain-order"
                  type="number"
                  min={0}
                  value={displayOrder}
                  onChange={(e) => {
                    setDisplayOrder(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="domain-status" className="text-sm font-medium">
                  Status
                </label>
                <select
                  id="domain-status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as DomainStatus);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs"
                >
                  {DOMAIN_STATUS_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {formError ? (
              <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                {formError}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : editingDomain ? "Save Domain" : "Create Domain"}
              </Button>
              {editingDomain ? (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel Edit
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <FolderKanban className="h-4 w-4 text-primary" aria-hidden="true" />
            All Knowledge Domains ({domains.length})
          </CardTitle>
          <CardDescription>
            Click Edit to update metadata, display order, or publication status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-h-[540px] divide-y divide-border overflow-y-auto">
            {domains.map((domain) => (
              <div
                key={domain.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      #{domain.display_order}
                    </span>
                    <span className="font-medium">{domain.name}</span>
                    <Badge variant={domain.status === "published" ? "default" : "outline"}>
                      {domain.status}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{domain.slug}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      startEditing(domain);
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
