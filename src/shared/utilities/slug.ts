/**
 * Normalizes a human-readable string into a valid lowercase hyphenated slug.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Formats estimated duration in minutes into a concise readable string.
 */
export function formatEstimatedMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return "Unestimated";
  }
  if (minutes < 60) {
    return `${String(minutes)} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(rem)}m`;
}
