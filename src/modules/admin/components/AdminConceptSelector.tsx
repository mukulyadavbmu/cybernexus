import { Search } from "lucide-react";
import { useState } from "react";
import type { ConceptRow } from "@/lib/supabase";
import { useAdminConceptsPaginatedQuery } from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { Input } from "@/shared/components/ui/input";

interface AdminConceptSelectorProps {
  id?: string;
  ariaLabel: string;
  searchPlaceholder?: string;
  value: string;
  onChange: (conceptId: string, concept?: ConceptRow) => void;
  domainId?: string;
  excludeConceptId?: string;
  emptyLabel?: string;
}

/**
 * Search-backed server-paginated concept selector safe above PostgREST's 1,000-row limit.
 */
export function AdminConceptSelector({
  id,
  ariaLabel,
  searchPlaceholder = "Filter concepts by name, slug, or canonical ID...",
  value,
  onChange,
  domainId,
  excludeConceptId,
  emptyLabel = "Select concept...",
}: AdminConceptSelectorProps): React.JSX.Element {
  const [search, setSearch] = useState("");
  const conceptsQuery = useAdminConceptsPaginatedQuery({
    search,
    domainId,
    page: 1,
    pageSize: 25,
  });

  const options = (conceptsQuery.data?.items ?? []).filter((c) => c.id !== excludeConceptId);

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          aria-label={`${ariaLabel} search`}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
          placeholder={searchPlaceholder}
          className="h-8 pl-8 text-xs"
        />
      </div>

      <select
        id={id}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => {
          const nextId = e.target.value;
          const match = options.find((c) => c.id === nextId);
          onChange(nextId, match);
        }}
        className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-xs"
      >
        <option value="">{emptyLabel}</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.status})
          </option>
        ))}
      </select>
    </div>
  );
}
