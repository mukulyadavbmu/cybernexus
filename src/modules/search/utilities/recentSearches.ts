import {
  normalizeSearchText,
  SEARCH_QUERY_MAX_LENGTH,
} from "@/modules/search/schemas/search.schemas";

const RECENT_SEARCHES_STORAGE_KEY = "cybernexus.search.recent.v1";
const MAX_RECENT_SEARCHES = 8;

function readStorage(): Storage | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getRecentSearches(): string[] {
  const storage = readStorage();
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map(normalizeSearchText)
      .filter((item) => item.length > 0 && item.length <= SEARCH_QUERY_MAX_LENGTH)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function recordRecentSearch(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (normalized.length === 0 || normalized.length > SEARCH_QUERY_MAX_LENGTH) {
    return getRecentSearches();
  }

  const existing = getRecentSearches();
  const next = [
    normalized,
    ...existing.filter((item) => item.toLowerCase() !== normalized.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);

  const storage = readStorage();
  if (storage) {
    try {
      storage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or restricted context errors gracefully
    }
  }
  return next;
}

export function removeRecentSearch(query: string): string[] {
  const normalized = normalizeSearchText(query).toLowerCase();
  const next = getRecentSearches().filter((item) => item.toLowerCase() !== normalized);
  const storage = readStorage();
  if (storage) {
    try {
      if (next.length === 0) {
        storage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
      } else {
        storage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return next;
}

export function clearRecentSearches(): string[] {
  const storage = readStorage();
  if (storage) {
    try {
      storage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return [];
}
