import { createPostgresSearchProvider } from "@/modules/search/services/postgresSearchProvider";
import type { SearchProvider } from "@/modules/search/types/search.types";

const defaultPostgresProvider: SearchProvider = createPostgresSearchProvider();
let activeSearchProvider: SearchProvider = defaultPostgresProvider;

/**
 * Returns the configured SearchProvider implementation.
 * Core consumers depend strictly on this abstraction rather than SQL/RPC specifics,
 * keeping PostgreSQL FTS + pg_trgm swappable for a future dedicated engine.
 */
export function getSearchProvider(): SearchProvider {
  return activeSearchProvider;
}

/**
 * Replaces the active SearchProvider implementation (primarily for dependency injection,
 * testing, or future engine migration).
 */
export function setSearchProvider(provider: SearchProvider): void {
  activeSearchProvider = provider;
}

/**
 * Restores the default PostgreSQL FTS + pg_trgm SearchProvider implementation.
 */
export function resetSearchProvider(): void {
  activeSearchProvider = defaultPostgresProvider;
}
