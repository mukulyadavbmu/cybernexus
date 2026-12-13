export interface SnippetSegment {
  text: string;
  highlighted: boolean;
}

const HL_OPEN = "<<HL>>";
const HL_CLOSE = "<</HL>>";

/**
 * Splits server-generated `<<HL>>...<</HL>>` highlight delimiters into safe
 * text segments so React renders text nodes and `<mark>` elements without HTML parsing.
 */
export function parseHighlightedSegments(rawText: string): SnippetSegment[] {
  const segments: SnippetSegment[] = [];
  let cursor = 0;

  while (cursor < rawText.length) {
    const startIdx = rawText.indexOf(HL_OPEN, cursor);
    if (startIdx === -1) {
      const tail = rawText.slice(cursor).replaceAll(HL_CLOSE, "");
      if (tail.length > 0) {
        segments.push({ text: tail, highlighted: false });
      }
      break;
    }

    if (startIdx > cursor) {
      const before = rawText.slice(cursor, startIdx).replaceAll(HL_CLOSE, "");
      if (before.length > 0) {
        segments.push({ text: before, highlighted: false });
      }
    }

    const contentStart = startIdx + HL_OPEN.length;
    const endIdx = rawText.indexOf(HL_CLOSE, contentStart);
    if (endIdx === -1) {
      const rest = rawText.slice(contentStart).replaceAll(HL_OPEN, "");
      if (rest.length > 0) {
        segments.push({ text: rest, highlighted: false });
      }
      break;
    }

    const highlightedText = rawText.slice(contentStart, endIdx);
    if (highlightedText.length > 0) {
      segments.push({ text: highlightedText, highlighted: true });
    }
    cursor = endIdx + HL_CLOSE.length;
  }

  return segments;
}
