import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SafeMarkdownViewProps {
  markdown: string;
  className?: string;
}

function isSafeExternalUrl(rawUrl: string): boolean {
  if (rawUrl.includes("\\")) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username.length > 0 || parsed.password.length > 0) {
      return false;
    }
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function renderInlineSegments(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    keyCounter += 1;
    const key = `inline-${String(keyCounter)}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      tokens.push(
        <code key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-primary">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1] ?? "";
        const href = linkMatch[2] ?? "";
        if (isSafeExternalUrl(href)) {
          tokens.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2 hover:text-primary/80"
            >
              {label}
            </a>
          );
        } else {
          tokens.push(<span key={key}>{label}</span>);
        }
      } else {
        tokens.push(token);
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

/**
 * Renders untrusted Markdown into pure React elements without raw HTML injection.
 * Rejects javascript:, data:, and other unsafe URL schemes by construction.
 */
export function SafeMarkdownView({
  markdown,
  className,
}: SafeMarkdownViewProps): React.JSX.Element {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    blockKey += 1;
    const key = `block-${String(blockKey)}`;

    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={key}
          className="overflow-x-auto rounded-md border border-border bg-background/80 p-3.5 font-mono text-xs leading-relaxed text-foreground"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={key} className="pt-2 text-base font-semibold text-foreground">
          {renderInlineSegments(trimmed.slice(4))}
        </h4>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3 key={key} className="pt-3 text-lg font-semibold text-foreground">
          {renderInlineSegments(trimmed.slice(3))}
        </h3>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("# ")) {
      blocks.push(
        <h2 key={key} className="pt-3 text-xl font-semibold text-foreground">
          {renderInlineSegments(trimmed.slice(2))}
        </h2>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={key}
          className="border-l-2 border-primary/50 pl-3 text-sm italic text-muted-foreground"
        >
          {renderInlineSegments(trimmed.slice(2))}
        </blockquote>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const listItems: string[] = [];
      while (
        i < lines.length &&
        ((lines[i] ?? "").trim().startsWith("- ") || (lines[i] ?? "").trim().startsWith("* "))
      ) {
        listItems.push((lines[i] ?? "").trim().slice(2));
        i += 1;
      }
      blocks.push(
        <ul key={key} className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {listItems.map((item, idx) => (
            <li key={`${key}-li-${String(idx)}`}>{renderInlineSegments(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    const paragraphLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = (lines[i] ?? "").trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith("```") ||
        next.startsWith("- ") ||
        next.startsWith("* ") ||
        next.startsWith("> ")
      ) {
        break;
      }
      paragraphLines.push(next);
      i += 1;
    }
    blocks.push(
      <p key={key} className="text-sm leading-relaxed text-muted-foreground">
        {renderInlineSegments(paragraphLines.join(" "))}
      </p>
    );
  }

  if (blocks.length === 0) {
    return <p className="text-sm text-muted-foreground">No detailed explanation recorded yet.</p>;
  }

  return <div className={cn("space-y-3", className)}>{blocks}</div>;
}
