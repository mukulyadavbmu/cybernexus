import { Fragment } from "react";
import { parseHighlightedSegments } from "@/modules/search/utilities/snippetParser";

export interface HighlightedSnippetProps {
  snippet: string;
  fallback?: string;
  className?: string;
}

/**
 * Renders server-generated search highlights (`<<HL>>...<</HL>>`) safely into React text nodes
 * and `<mark>` elements without HTML injection or `dangerouslySetInnerHTML`.
 */
export function HighlightedSnippet({
  snippet,
  fallback = "",
  className,
}: HighlightedSnippetProps): React.JSX.Element {
  const source = snippet.trim().length > 0 ? snippet : fallback;
  const segments = parseHighlightedSegments(source);

  if (segments.length === 0) {
    return <span className={className}>No description preview available.</span>;
  }

  return (
    <span className={className}>
      {segments.map((segment, index) => (
        <Fragment key={`${String(index)}-${segment.highlighted ? "hl" : "txt"}`}>
          {segment.highlighted ? (
            <mark className="rounded bg-primary/20 px-0.5 font-medium text-foreground">
              {segment.text}
            </mark>
          ) : (
            segment.text
          )}
        </Fragment>
      ))}
    </span>
  );
}
