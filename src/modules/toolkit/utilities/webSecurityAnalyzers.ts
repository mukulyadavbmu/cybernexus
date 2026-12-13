import {
  httpBuilderSchema,
  jwtInputSchema,
  regexInputSchema,
} from "@/modules/toolkit/schemas/toolkit.schemas";

export interface HeaderFinding {
  header: string;
  value: string | null;
  status: "present_strong" | "present_weak" | "missing" | "leak_warning";
  finding: string;
}

export function analyzeHttpSecurityHeaders(rawHeaders: string): HeaderFinding[] {
  const parsedMap = new Map<string, string[]>();
  for (const line of rawHeaders.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("HTTP/")) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx <= 0) continue;
    const name = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const val = trimmed.slice(colonIdx + 1).trim();
    const existing = parsedMap.get(name) ?? [];
    existing.push(val);
    parsedMap.set(name, existing);
  }

  const findings: HeaderFinding[] = [];
  const checkHeader = (
    name: string,
    evaluator: (values: string[]) => Omit<HeaderFinding, "header" | "value">
  ) => {
    const vals = parsedMap.get(name);
    if (!vals || vals.length === 0) {
      findings.push({
        header: name,
        value: null,
        ...evaluator([]),
      });
    } else {
      findings.push({
        header: name,
        value: vals.join(" | "),
        ...evaluator(vals),
      });
    }
  };

  checkHeader("strict-transport-security", (vals) => {
    if (vals.length === 0) {
      return {
        status: "missing",
        finding: "HSTS missing. Browsers are not forced to upgrade HTTP connections to HTTPS.",
      };
    }
    const v = (vals[0] ?? "").toLowerCase();
    const hasMaxAge = /max-age=\d{6,}/.test(v);
    return hasMaxAge
      ? { status: "present_strong", finding: "Strong HSTS max-age policy configured." }
      : {
          status: "present_weak",
          finding: "HSTS present but max-age may be short or missing `includeSubDomains`.",
        };
  });

  checkHeader("content-security-policy", (vals) => {
    if (vals.length === 0) {
      return {
        status: "missing",
        finding: "CSP missing. Define script-src, object-src 'none', and frame-ancestors.",
      };
    }
    const v = (vals[0] ?? "").toLowerCase();
    if (v.includes("unsafe-inline") || v.includes("unsafe-eval") || v.includes("*")) {
      return {
        status: "present_weak",
        finding:
          "CSP present but contains permissive directives ('unsafe-inline', 'unsafe-eval', or '*').",
      };
    }
    return { status: "present_strong", finding: "Restrictive CSP directive present." };
  });

  checkHeader("x-content-type-options", (vals) => {
    if (vals.length === 0) {
      return { status: "missing", finding: "Missing `nosniff` header; MIME confusion risk." };
    }
    const ok = (vals[0] ?? "").toLowerCase().includes("nosniff");
    return ok
      ? { status: "present_strong", finding: "MIME sniffing disabled (`nosniff`)." }
      : { status: "present_weak", finding: "Expected `nosniff` value." };
  });

  checkHeader("x-frame-options", (vals) => {
    const csp = (parsedMap.get("content-security-policy") ?? []).join(" ").toLowerCase();
    if (vals.length === 0 && !csp.includes("frame-ancestors")) {
      return {
        status: "missing",
        finding: "Neither X-Frame-Options nor CSP `frame-ancestors` set (clickjacking exposure).",
      };
    }
    return {
      status: "present_strong",
      finding: "Clickjacking protection active.",
    };
  });

  checkHeader("referrer-policy", (vals) =>
    vals.length > 0
      ? { status: "present_strong", finding: "Referrer leakage policy specified." }
      : {
          status: "missing",
          finding: "Referrer-Policy missing; consider `strict-origin-when-cross-origin`.",
        }
  );

  checkHeader("permissions-policy", (vals) =>
    vals.length > 0
      ? { status: "present_strong", finding: "Browser feature Permissions-Policy configured." }
      : {
          status: "missing",
          finding: "Permissions-Policy not set to restrict unused camera/mic/geolocation APIs.",
        }
  );

  for (const leakHeader of ["server", "x-powered-by", "x-aspnet-version"]) {
    const vals = parsedMap.get(leakHeader);
    if (vals && vals.length > 0) {
      findings.push({
        header: leakHeader,
        value: vals.join(" | "),
        status: "leak_warning",
        finding: "Information disclosure header reveals stack version fingerprints.",
      });
    }
  }

  const setCookies = parsedMap.get("set-cookie") ?? [];
  for (const cookieVal of setCookies) {
    const lower = cookieVal.toLowerCase();
    const missingFlags: string[] = [];
    if (!lower.includes("httponly")) missingFlags.push("HttpOnly");
    if (!lower.includes("secure")) missingFlags.push("Secure");
    if (!lower.includes("samesite=")) missingFlags.push("SameSite");
    findings.push({
      header: "set-cookie",
      value: cookieVal,
      status: missingFlags.length === 0 ? "present_strong" : "present_weak",
      finding:
        missingFlags.length === 0
          ? "Cookie includes HttpOnly, Secure, and SameSite flags."
          : `Cookie missing recommended security flag(s): ${missingFlags.join(", ")}.`,
    });
  }

  return findings;
}

export interface DecodedJwtResult {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureSegment: string;
  warnings: string[];
  formattedTimestamps: { claim: string; iso: string; expired: boolean | null }[];
}

function decodeBase64UrlToUtf8(segment: string): string {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Decodes JWT Base64URL header & payload strictly for inspection WITHOUT verifying signature validity.
 */
export function decodeJwtWithoutVerification(rawToken: string): DecodedJwtResult {
  const checked = jwtInputSchema.safeParse(rawToken);
  if (!checked.success) {
    throw new Error(checked.error.issues[0]?.message ?? "Invalid JWT format.");
  }

  const parts = checked.data.split(".");
  const headerRaw = parts[0] ?? "";
  const payloadRaw = parts[1] ?? "";
  const sigRaw = parts[2] ?? "";

  let headerObj: unknown;
  let payloadObj: unknown;
  try {
    headerObj = JSON.parse(decodeBase64UrlToUtf8(headerRaw));
    payloadObj = JSON.parse(decodeBase64UrlToUtf8(payloadRaw));
  } catch {
    throw new Error("JWT header or payload could not be Base64URL/JSON decoded.");
  }

  if (
    !headerObj ||
    typeof headerObj !== "object" ||
    Array.isArray(headerObj) ||
    !payloadObj ||
    typeof payloadObj !== "object" ||
    Array.isArray(payloadObj)
  ) {
    throw new Error("Decoded JWT header and payload must be JSON objects.");
  }

  const header = headerObj as Record<string, unknown>;
  const payload = payloadObj as Record<string, unknown>;
  const warnings: string[] = [
    "Signature is NOT verified by this browser decoder. Do not trust unverified claims.",
  ];

  if (typeof header.alg === "string" && header.alg.toLowerCase() === "none") {
    warnings.push("CRITICAL: Header uses `alg: none` (unsigned JWT vulnerability risk).");
  }
  if (!sigRaw) {
    warnings.push("Token has an empty signature segment.");
  }
  if (typeof payload.exp !== "number") {
    warnings.push("Payload omits standard `exp` expiration timestamp claim.");
  }

  const nowEpochSec = Math.floor(Date.now() / 1000);
  const formattedTimestamps: { claim: string; iso: string; expired: boolean | null }[] = [];
  for (const claim of ["iat", "nbf", "exp"] as const) {
    const val = payload[claim];
    if (typeof val === "number" && Number.isFinite(val)) {
      formattedTimestamps.push({
        claim,
        iso: new Date(val * 1000).toISOString(),
        expired: claim === "exp" ? val < nowEpochSec : null,
      });
    }
  }

  return {
    header,
    payload,
    signatureSegment: sigRaw,
    warnings,
    formattedTimestamps,
  };
}

export function encodeDecodeUrl(
  value: string,
  mode: "encode_component" | "decode_component" | "encode_uri" | "decode_uri"
): string {
  switch (mode) {
    case "encode_component":
      return encodeURIComponent(value);
    case "encode_uri":
      return encodeURI(value);
    case "decode_component":
      try {
        return decodeURIComponent(value);
      } catch {
        throw new Error("Malformed percent-encoded sequence for decodeURIComponent.");
      }
    case "decode_uri":
      try {
        return decodeURI(value);
      } catch {
        throw new Error("Malformed percent-encoded URI sequence.");
      }
  }
}

export function encodeHtmlEntities(input: string, numericHex = false): string {
  if (numericHex) {
    return input.replace(/[&<>"'/]/g, (ch) => `&#x${ch.charCodeAt(0).toString(16)};`);
  }
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&#x27;": "'",
    "&#x2f;": "/",
    "&apos;": "'",
    "&nbsp;": " ",
  };

  return input
    .replace(/&(amp|lt|gt|quot|apos|nbsp);|&#x27;|&#39;|&#x2f;/gi, (m) => {
      const lower = m.toLowerCase();
      return named[lower] ?? m;
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _;
    });
}

export interface BuiltHttpRequestPreview {
  rawHttp: string;
  curlCommand: string;
  fetchSnippet: string;
  securityWarnings: string[];
}

function shellEscapeSingleQuotes(str: string): string {
  return str.replace(/'/g, "'\\''");
}

export function buildSafeHttpRequestPreview(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS",
  url: string,
  headersText: string,
  bodyText: string
): BuiltHttpRequestPreview {
  const parsed = httpBuilderSchema.safeParse({ method, url, headersText, bodyText });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid HTTP request parameters.");
  }

  const target = new URL(parsed.data.url);
  const warnings: string[] = [];

  if (target.protocol === "http:") {
    warnings.push("Plaintext HTTP selected; credentials or tokens would travel unencrypted.");
  }
  if (/token|key|secret|password|auth/i.test(target.search)) {
    warnings.push("Sensitive-looking query parameter detected in URL (prefer headers/body).");
  }

  const headerLines: [string, string][] = [];
  for (const line of parsed.data.headersText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(":");
    if (idx <= 0) {
      throw new Error(`Invalid header syntax: "${trimmed}" (expected Key: Value).`);
    }
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    headerLines.push([key, val]);
  }

  const pathAndQuery = `${target.pathname || "/"}${target.search}`;
  const rawLines = [
    `${parsed.data.method} ${pathAndQuery} HTTP/1.1`,
    `Host: ${target.host}`,
    ...headerLines.map(([k, v]) => `${k}: ${v}`),
  ];
  if (parsed.data.bodyText.trim().length > 0 && !["GET", "HEAD"].includes(parsed.data.method)) {
    rawLines.push("", parsed.data.bodyText);
  }

  const curlParts = [`curl -X ${parsed.data.method} '${shellEscapeSingleQuotes(parsed.data.url)}'`];
  for (const [k, v] of headerLines) {
    curlParts.push(`  -H '${shellEscapeSingleQuotes(`${k}: ${v}`)}'`);
  }
  if (parsed.data.bodyText.trim().length > 0 && !["GET", "HEAD"].includes(parsed.data.method)) {
    curlParts.push(`  --data '${shellEscapeSingleQuotes(parsed.data.bodyText)}'`);
  }

  const headerObj: Record<string, string> = {};
  for (const [k, v] of headerLines) {
    headerObj[k] = v;
  }

  const fetchOptions: Record<string, unknown> = {
    method: parsed.data.method,
    ...(Object.keys(headerObj).length > 0 ? { headers: headerObj } : {}),
    ...(parsed.data.bodyText.trim().length > 0 && !["GET", "HEAD"].includes(parsed.data.method)
      ? { body: parsed.data.bodyText }
      : {}),
  };

  const fetchSnippet = `await fetch(${JSON.stringify(parsed.data.url)}, ${JSON.stringify(
    fetchOptions,
    null,
    2
  )});`;

  return {
    rawHttp: rawLines.join("\r\n"),
    curlCommand: curlParts.join(" \\\n"),
    fetchSnippet,
    securityWarnings: warnings,
  };
}

export interface JsonAnalysisResult {
  formatted: string;
  minified: string;
  byteLength: number;
  maxDepth: number;
  dangerousKeys: string[];
}

function inspectJsonStructure(value: unknown, depth = 1, dangerous = new Set<string>()): number {
  if (!value || typeof value !== "object") {
    return depth;
  }
  if (Array.isArray(value)) {
    let maxChild = depth;
    for (const item of value) {
      maxChild = Math.max(maxChild, inspectJsonStructure(item, depth + 1, dangerous));
    }
    return maxChild;
  }
  let maxChild = depth;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") {
      dangerous.add(k);
    }
    maxChild = Math.max(maxChild, inspectJsonStructure(v, depth + 1, dangerous));
  }
  return maxChild;
}

export function formatAndInspectJson(raw: string, indent = 2): JsonAnalysisResult {
  if (!raw.trim()) {
    throw new Error("Enter JSON text to validate and format.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "Invalid JSON syntax.");
  }

  const dangerous = new Set<string>();
  const maxDepth = inspectJsonStructure(parsed, 1, dangerous);

  return {
    formatted: JSON.stringify(parsed, null, indent),
    minified: JSON.stringify(parsed),
    byteLength: new TextEncoder().encode(raw).byteLength,
    maxDepth,
    dangerousKeys: Array.from(dangerous),
  };
}

export interface RegexMatchItem {
  index: number;
  end: number;
  match: string;
  groups: string[];
}

export interface RegexEvaluationResult {
  matches: RegexMatchItem[];
  redosWarning: string | null;
}

export function evaluateSafeRegex(
  pattern: string,
  flags: string,
  sampleText: string
): RegexEvaluationResult {
  const checked = regexInputSchema.safeParse({ pattern, flags, sampleText });
  if (!checked.success) {
    throw new Error(checked.error.issues[0]?.message ?? "Invalid regular expression inputs.");
  }

  // Heuristic ReDoS check for nested quantifiers like (a+)+, (.*)*, ([a-z]+)*
  const redosWarning = /\([^)]*[+*][^)]*\)[+*?]|\([^)]*\|[^)]*\)[+*]/.test(checked.data.pattern)
    ? "Nested quantifier detected; catastrophic backtracking (ReDoS) may occur on untrusted inputs in production."
    : null;

  let re: RegExp;
  try {
    re = new RegExp(checked.data.pattern, checked.data.flags);
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "Invalid regular expression syntax.");
  }

  const matches: RegexMatchItem[] = [];
  const MAX_MATCHES = 200;

  if (re.global) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(checked.data.sampleText)) !== null && matches.length < MAX_MATCHES) {
      const text = m[0];
      matches.push({
        index: m.index,
        end: m.index + text.length,
        match: text,
        groups: m.slice(1).map((g) => g || ""),
      });
      if (text.length === 0) {
        re.lastIndex += 1;
      }
    }
  } else {
    const m = re.exec(checked.data.sampleText);
    if (m) {
      const text = m[0];
      matches.push({
        index: m.index,
        end: m.index + text.length,
        match: text,
        groups: m.slice(1).map((g) => g || ""),
      });
    }
  }

  return { matches, redosWarning };
}
