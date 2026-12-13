import { History, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useSearchSuggestionsQuery } from "@/modules/search/hooks/useSearchQueries";
import {
  normalizeSearchText,
  SEARCH_QUERY_MAX_LENGTH,
  SUGGEST_QUERY_MIN_LENGTH,
} from "@/modules/search/schemas/search.schemas";
import type { SearchEntityType } from "@/modules/search/types/search.types";
import { getRecentSearches, recordRecentSearch } from "@/modules/search/utilities/recentSearches";
import { ROUTES } from "@/shared/constants/navigation";

const ENTITY_BADGE_LABELS: Record<SearchEntityType, string> = {
  domain: "Domain",
  concept: "Concept",
  resource: "Resource",
};

interface SuggestionOption {
  key: string;
  title: string;
  subtitle: string;
  badge?: string;
  destinationRoute: string;
  queryToRecord?: string;
}

export interface GlobalSearchInputProps {
  className?: string;
}

export function GlobalSearchInput({
  className = "w-full max-w-xs sm:w-64 lg:w-80",
}: GlobalSearchInputProps): React.JSX.Element {
  const navigate = useNavigate();
  const configured = isSupabaseConfigured();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentTerms, setRecentTerms] = useState<string[]>(() => getRecentSearches());

  const normalized = normalizeSearchText(query);
  const suggestionsQuery = useSearchSuggestionsQuery(normalized, 6);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, []);

  const submitSearchPage = (searchText: string) => {
    const clean = normalizeSearchText(searchText).slice(0, SEARCH_QUERY_MAX_LENGTH);
    if (clean.length === 0) {
      setOpen(false);
      void navigate(ROUTES.SEARCH);
      return;
    }

    setRecentTerms(recordRecentSearch(clean));
    setOpen(false);
    setActiveIndex(-1);
    void navigate(`${ROUTES.SEARCH}?q=${encodeURIComponent(clean)}`);
  };

  const navigateOption = (option: SuggestionOption) => {
    if (option.queryToRecord) {
      setRecentTerms(recordRecentSearch(option.queryToRecord));
    } else {
      setRecentTerms(recordRecentSearch(option.title));
    }
    setOpen(false);
    setActiveIndex(-1);
    void navigate(option.destinationRoute);
  };

  const options: SuggestionOption[] = [];
  if (normalized.length >= SUGGEST_QUERY_MIN_LENGTH && suggestionsQuery.data) {
    for (const item of suggestionsQuery.data) {
      options.push({
        key: `${item.entityType}-${item.entityId}`,
        title: item.title,
        subtitle: item.subtitle,
        badge: ENTITY_BADGE_LABELS[item.entityType],
        destinationRoute: item.destinationRoute,
      });
    }
  } else if (normalized.length === 0) {
    for (const term of recentTerms.slice(0, 5)) {
      options.push({
        key: `recent-${term}`,
        title: term,
        subtitle: "Recent search",
        destinationRoute: `${ROUTES.SEARCH}?q=${encodeURIComponent(term)}`,
        queryToRecord: term,
      });
    }
  }

  if (normalized.length > 0) {
    options.push({
      key: "view-all",
      title: `Search all results for "${normalized}"`,
      subtitle: "Open unified search workspace",
      destinationRoute: `${ROUTES.SEARCH}?q=${encodeURIComponent(normalized)}`,
      queryToRecord: normalized,
    });
  }

  const showDropdown =
    open &&
    (normalized.length > 0 || recentTerms.length > 0) &&
    (options.length > 0 || suggestionsQuery.isFetching || !configured);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      }
      if (options.length > 0) {
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      }
      if (options.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
      }
      return;
    }

    if (event.key === "Enter") {
      if (open && activeIndex >= 0) {
        const selected = options[activeIndex];
        if (selected) {
          event.preventDefault();
          navigateOption(selected);
          return;
        }
      }
      event.preventDefault();
      submitSearchPage(query);
    }
  };

  const activeDescendantId =
    open && activeIndex >= 0 && options[activeIndex]
      ? `${listboxId}-opt-${String(activeIndex)}`
      : undefined;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form
        role="search"
        onSubmit={(event: React.SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          submitSearchPage(query);
        }}
        className="relative flex items-center"
      >
        <Search
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          value={query}
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          aria-label="Global search"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          placeholder="Search concepts, domains, CVE..."
          onFocus={() => {
            setRecentTerms(getRecentSearches());
            setOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {query.length > 0 ? (
          <button
            type="button"
            aria-label="Clear global search"
            onClick={() => {
              setQuery("");
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
            className="absolute right-1.5 inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </form>

      {showDropdown ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute right-0 top-10 z-50 w-80 overflow-hidden rounded-md border border-border bg-card shadow-lg sm:w-96"
        >
          {!configured && normalized.length >= SUGGEST_QUERY_MIN_LENGTH ? (
            <div className="border-b border-border px-3 py-2 text-xs text-muted-foreground">
              Local Supabase is not configured for live suggestions.
            </div>
          ) : null}

          {suggestionsQuery.isFetching ? (
            <div className="border-b border-border px-3 py-2 text-xs text-muted-foreground">
              Searching suggestions...
            </div>
          ) : null}

          {normalized.length === 0 && recentTerms.length > 0 ? (
            <div className="flex items-center gap-1.5 border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
              <History className="h-3 w-3" aria-hidden="true" />
              <span>Recent searches</span>
            </div>
          ) : null}

          <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto">
            {options.map((option, index) => {
              const isSelected = index === activeIndex;
              return (
                <li
                  key={option.key}
                  id={`${listboxId}-opt-${String(index)}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    navigateOption(option);
                  }}
                  onMouseEnter={() => {
                    setActiveIndex(index);
                  }}
                  className={`flex cursor-pointer items-start justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                    isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground">{option.title}</div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {option.subtitle}
                    </div>
                  </div>
                  {option.badge ? (
                    <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {option.badge}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
