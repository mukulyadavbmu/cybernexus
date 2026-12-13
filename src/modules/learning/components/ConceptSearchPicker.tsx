import { Search } from "lucide-react";
import { useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useSearchQuery } from "@/modules/search/hooks/useSearchQueries";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

export interface SelectedConceptOption {
  id: string;
  name: string;
  slug: string;
  canonicalIdentifier: string | null;
}

export interface ConceptSearchPickerProps {
  label?: string;
  placeholder?: string;
  selectedConcept: SelectedConceptOption | null;
  onSelect: (concept: SelectedConceptOption | null) => void;
}

/**
 * Reuses Phase 4.5 SearchProvider (`useSearchQuery`) filtered to canonical concepts
 * so learners can discover concepts when adding plan targets, sessions, or notes.
 */
export function ConceptSearchPicker({
  label = "Search Published Concepts",
  placeholder = "Type concept name, slug, or alias (e.g. XSS, TLS, BOLA)...",
  selectedConcept,
  onSelect,
}: ConceptSearchPickerProps): React.JSX.Element {
  const configured = isSupabaseConfigured();
  const [term, setTerm] = useState("");
  const searchQuery = useSearchQuery({
    query: term,
    filters: { entityTypes: ["concept"] },
    pageSize: 6,
  });

  if (selectedConcept) {
    return (
      <div className="space-y-1">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <div className="flex items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-sm">
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{selectedConcept.name}</div>
            <div className="truncate font-mono text-xs text-muted-foreground">
              {selectedConcept.canonicalIdentifier ?? selectedConcept.slug}
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onSelect(null);
            }}
          >
            Change
          </Button>
        </div>
      </div>
    );
  }

  const results = searchQuery.data?.results ?? [];

  return (
    <div className="space-y-1.5">
      <label
        htmlFor="learning-concept-search"
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id="learning-concept-search"
          type="search"
          value={term}
          disabled={!configured}
          placeholder={placeholder}
          onChange={(event) => {
            setTerm(event.target.value);
          }}
          className="pl-8"
        />
      </div>

      {term.trim().length > 0 ? (
        <div className="max-h-48 overflow-y-auto rounded-md border border-border bg-card p-1">
          {searchQuery.isFetching ? (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">Searching concepts...</p>
          ) : results.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              No matching published concepts found.
            </p>
          ) : (
            <ul className="space-y-1">
              {results.map((item) => (
                <li key={item.entityId}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect({
                        id: item.entityId,
                        name: item.title,
                        slug: item.slug,
                        canonicalIdentifier: item.canonicalIdentifier,
                      });
                      setTerm("");
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                  >
                    <span className="truncate font-medium text-foreground">{item.title}</span>
                    {item.canonicalIdentifier ? (
                      <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                        {item.canonicalIdentifier}
                      </Badge>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
