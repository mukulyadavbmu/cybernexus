import fs from "node:fs";
import path from "node:path";
import { validateExternalResourceUrl } from "../../src/modules/resources/utilities/urlSecurity.ts";
import { canonicalizeDatasetUrl, type DatasetVerificationLedgerEntry } from "./dataset.schemas.ts";
import { loadAndValidateDataset } from "./datasetLoader.ts";

export interface ProbeResult {
  httpStatus: number | null;
  resolvedUrl: string | null;
  observedTitle: string | null;
  checkOutcome: "ok" | "http_error" | "timeout" | "unreachable" | "blocked_ssrf";
  note: string;
}

const MAX_REDIRECTS = 3;
const MAX_SNIPPET_BYTES = 24_576;
const REQUEST_TIMEOUT_MS = 10_000;

function extractHtmlTitle(htmlSnippet: string): string | null {
  const match = htmlSnippet.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) return null;
  const decoded = match[1]
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&hellip;/gi, "...");
  return decoded.replace(/\s+/g, " ").trim().slice(0, 250) || null;
}

async function readHeadSnippet(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < MAX_SNIPPET_BYTES) {
      const readResult = (await reader.read()) as { value?: Uint8Array; done: boolean };
      if (readResult.done || !readResult.value) break;
      chunks.push(readResult.value);
      total += readResult.value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const combined = new Uint8Array(Math.min(total, MAX_SNIPPET_BYTES));
  let offset = 0;
  for (const chunk of chunks) {
    const remaining = combined.byteLength - offset;
    if (remaining <= 0) break;
    const slice = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
    combined.set(slice, offset);
    offset += slice.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

/**
 * Performs an SSRF-checked HTTP probe with explicit manual redirect re-validation and bounded read.
 */
export async function probeExternalResourceUrl(initialUrl: string): Promise<ProbeResult> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safety = validateExternalResourceUrl(currentUrl);
    if (!safety.valid) {
      return {
        httpStatus: null,
        resolvedUrl: null,
        observedTitle: null,
        checkOutcome: "blocked_ssrf",
        note: safety.reason ?? "Blocked by SSRF validation.",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "CyberNexus-Resource-Verifier/1.0 (+https://cybernexus.local)",
          Accept: "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.8",
        },
      });
      clearTimeout(timer);

      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel().catch(() => undefined);
        const location = res.headers.get("location");
        if (!location) {
          return {
            httpStatus: res.status,
            resolvedUrl: currentUrl,
            observedTitle: null,
            checkOutcome: "http_error",
            note: `Redirect status ${String(res.status)} without Location header.`,
          };
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      const contentType = res.headers.get("content-type")?.toLowerCase() ?? "";
      let observedTitle: string | null = null;
      if (contentType.includes("text/html") || contentType.includes("application/xhtml")) {
        const snippet = await readHeadSnippet(res);
        observedTitle = extractHtmlTitle(snippet);
      } else {
        await res.body?.cancel().catch(() => undefined);
        observedTitle = contentType ? `[${contentType.split(";")[0] ?? "binary"}]` : null;
      }

      if (res.status >= 200 && res.status < 300) {
        return {
          httpStatus: res.status,
          resolvedUrl: currentUrl,
          observedTitle,
          checkOutcome: "ok",
          note: `Live HTTP ${String(res.status)} reachability confirmed${observedTitle ? ` (title: ${observedTitle})` : ""}.`,
        };
      }

      return {
        httpStatus: res.status,
        resolvedUrl: currentUrl,
        observedTitle,
        checkOutcome: "http_error",
        note:
          res.status === 403 || res.status === 429
            ? `Automated request received HTTP ${String(res.status)} (likely WAF/bot policy); flagged for manual verification without marking broken.`
            : `Live probe returned HTTP ${String(res.status)}.`,
      };
    } catch (error) {
      clearTimeout(timer);
      const isTimeout = error instanceof Error && error.name === "AbortError";
      return {
        httpStatus: null,
        resolvedUrl: currentUrl,
        observedTitle: null,
        checkOutcome: isTimeout ? "timeout" : "unreachable",
        note: isTimeout
          ? `Probe timed out after ${String(REQUEST_TIMEOUT_MS)} ms; manual verification needed.`
          : `Network failure: ${error instanceof Error ? error.message : "unknown error"}`,
      };
    }
  }

  return {
    httpStatus: null,
    resolvedUrl: currentUrl,
    observedTitle: null,
    checkOutcome: "http_error",
    note: `Exceeded maximum ${String(MAX_REDIRECTS)} redirects; flagged for manual verification.`,
  };
}

export async function runVerificationScript(): Promise<void> {
  const args = process.argv.slice(2);
  const slugFilter = args.find((a) => a.startsWith("--slug="))?.slice("--slug=".length);
  const onlyMissing = args.includes("--only-missing");
  const approveReachable = args.includes("--confirm-curated");

  const baseDir = path.resolve(process.cwd(), "data/knowledge/v1");
  const dataset = loadAndValidateDataset(baseDir);
  const blockingErrors = dataset.issues.filter(
    (i) => i.severity === "error" && i.code !== "LEDGER_URL_MISMATCH"
  );
  if (blockingErrors.length > 0) {
    console.error("Cannot verify URLs cleanly while dataset has structural errors.");
    for (const err of blockingErrors) {
      console.error(`  [ERR] ${err.file} (${err.recordId}): ${err.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const ledgerPath = path.join(baseDir, dataset.manifest.verificationLedgerPath);
  const existingMap = new Map<string, DatasetVerificationLedgerEntry>(dataset.ledgerEntries);
  const nextReviewDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  let okCount = 0;
  let needsReviewCount = 0;

  const targetItems = dataset.resources.filter((item) => {
    if (slugFilter && item.resource.slug !== slugFilter) return false;
    const prev = existingMap.get(item.resource.slug);
    if (onlyMissing && prev && prev.checkOutcome === "ok" && prev.targetStatus === "verified") {
      return false;
    }
    return true;
  });

  const concurrency = 8;
  let cursor = 0;
  const runWorker = async (): Promise<void> => {
    while (cursor < targetItems.length) {
      const idx = cursor;
      cursor += 1;
      const item = targetItems[idx];
      if (!item) continue;

      const prev = existingMap.get(item.resource.slug);
      const probe = await probeExternalResourceUrl(item.resource.url);
      const nowIso = new Date().toISOString();
      const publisherLabel =
        item.resource.publisher ?? item.resource.author ?? "Authoritative source";
      const authorityReviewed = (prev?.authorityVerified ?? false) || approveReachable;
      const relevanceConfirmed = (prev?.relevanceConfirmed ?? false) || approveReachable;

      let targetStatus: DatasetVerificationLedgerEntry["targetStatus"] = "needs_review";
      let verificationMethod: DatasetVerificationLedgerEntry["verificationMethod"] =
        probe.checkOutcome === "ok" ? "automated_http_check" : "manual_admin_review";
      let entryAuthority = false;
      let entryRelevance = false;

      if (probe.checkOutcome === "ok") {
        okCount += 1;
        entryAuthority = authorityReviewed;
        entryRelevance = relevanceConfirmed;
        targetStatus = entryAuthority && entryRelevance ? "verified" : "needs_review";
      } else {
        needsReviewCount += 1;
        if (
          prev?.targetStatus === "verified" &&
          prev.verificationMethod === "manual_admin_review" &&
          prev.authorityVerified &&
          prev.relevanceConfirmed
        ) {
          // Never overwrite an authenticated manual verification when an automated bot probe is 403/429/503.
          targetStatus = "verified";
          verificationMethod = "manual_admin_review";
          entryAuthority = true;
          entryRelevance = true;
        } else {
          targetStatus = "needs_review";
          verificationMethod = "manual_admin_review";
        }
      }

      const updatedNotes =
        prev?.verificationNotes &&
        targetStatus === "verified" &&
        prev.verificationMethod === "manual_admin_review"
          ? prev.verificationNotes
          : `${probe.note} Publisher/authority (${publisherLabel}) and concept relevance (${item.resource.conceptLinks.map((c) => c.conceptSlug).join(", ")}) ${
              targetStatus === "verified" ? "confirmed." : "awaiting curator confirmation."
            }`.slice(0, 1000);

      const entry: DatasetVerificationLedgerEntry = {
        resourceSlug: item.resource.slug,
        url: item.resource.url,
        canonicalUrl: canonicalizeDatasetUrl(item.resource.url),
        targetStatus,
        verificationMethod,
        checkOutcome: probe.checkOutcome,
        httpStatus: probe.httpStatus,
        resolvedUrl: probe.resolvedUrl,
        observedTitle: probe.observedTitle,
        authorityVerified: entryAuthority,
        relevanceConfirmed: entryRelevance,
        checkedAt: nowIso,
        nextReviewAt: nextReviewDate,
        verificationNotes: updatedNotes,
      };

      existingMap.set(item.resource.slug, entry);
      console.log(
        `[${entry.targetStatus.toUpperCase()}] ${item.resource.slug}: HTTP=${String(probe.httpStatus ?? "N/A")} outcome=${probe.checkOutcome} title=${JSON.stringify(probe.observedTitle)}`
      );
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, targetItems.length) }, runWorker));

  const orderedEntries = [...existingMap.values()].sort((a, b) =>
    a.resourceSlug.localeCompare(b.resourceSlug)
  );
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.writeFileSync(ledgerPath, `${JSON.stringify({ entries: orderedEntries }, null, 2)}\n`, "utf8");
  console.log(
    `\nUpdated ledger (${ledgerPath}): ${String(orderedEntries.length)} total entries (live ok=${String(okCount)}, needs_review/blocked=${String(needsReviewCount)}).`
  );
}

const isEntrypoint = process.argv[1]?.endsWith("verify-resource-urls.ts") ?? false;
if (isEntrypoint) {
  void runVerificationScript();
}
