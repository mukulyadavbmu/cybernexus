export interface UrlSafetyValidationResult {
  valid: boolean;
  reason?: string;
}

const TRACKING_PARAM_KEYS = new Set(["fbclid", "gclid", "mc_cid", "mc_eid", "ref_src"]);
const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".arpa",
  ".home",
  ".lan",
  ".corp",
  ".localdomain",
];

const BLOCKED_EXACT_HOSTS = new Set([
  "localhost",
  "metadata.goog",
  "metadata.google.internal",
  "instance-data",
]);

function isBlockedIpv4(host: string): boolean {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return false;
  }
  const parts = host.split(".").map((segment) => Number.parseInt(segment, 10));
  if (
    parts.length !== 4 ||
    parts.some((octet) => Number.isNaN(octet) || octet < 0 || octet > 255)
  ) {
    return true;
  }
  const [o1 = 0, o2 = 0, o3 = 0] = parts;
  if (o1 === 0 || o1 === 10 || o1 === 127 || o1 >= 224) {
    return true;
  }
  if (o1 === 100 && o2 >= 64 && o2 <= 127) {
    return true;
  }
  if (o1 === 169 && o2 === 254) {
    return true;
  }
  if (o1 === 172 && o2 >= 16 && o2 <= 31) {
    return true;
  }
  if (o1 === 192 && o2 === 0 && (o3 === 0 || o3 === 2)) {
    return true;
  }
  if (o1 === 192 && o2 === 168) {
    return true;
  }
  if (o1 === 198 && (o2 === 18 || o2 === 19)) {
    return true;
  }
  if (o1 === 198 && o2 === 51 && o3 === 100) {
    return true;
  }
  if (o1 === 203 && o2 === 0 && o3 === 113) {
    return true;
  }
  return false;
}

function isBlockedIpv6(host: string): boolean {
  if (host.includes("%")) {
    return true;
  }
  const unbracketed =
    host.startsWith("[") && host.endsWith("]")
      ? host.slice(1, -1).toLowerCase()
      : host.toLowerCase();
  if (
    /^(0+:)*::?(0+:)*0*[01]?$/.test(unbracketed) ||
    /^(0{1,4}:){7}0{0,3}[01]$/.test(unbracketed)
  ) {
    return true;
  }
  if (
    /^(fc|fd|fe[89ab]|ff|2002:|2001:db8:|64:ff9b:|100::|::ffff:|(?:0+:)+ffff:)/i.test(unbracketed)
  ) {
    return true;
  }
  return false;
}

/**
 * Validates that a destination URL is a safe public HTTP/HTTPS external URL,
 * blocking loopback, private RFC1918/ULA, link-local cloud metadata, and embedded credentials.
 */
export function validateExternalResourceUrl(rawUrl: string): UrlSafetyValidationResult {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return { valid: false, reason: "Destination URL is required." };
  }
  if (trimmed.length > 2048) {
    return { valid: false, reason: "Destination URL must be 2048 characters or fewer." };
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed.charCodeAt(i) <= 0x20 || trimmed[i] === "\\") {
      return {
        valid: false,
        reason: "URL cannot contain control characters, spaces, or backslashes.",
      };
    }
  }

  // Reject raw shorthand or octal/hex IPv4 before WHATWG URL normalization can coerce them silently
  const rawAuthority = trimmed.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] ?? "";
  const rawHostOnly = rawAuthority.replace(/:(\d+)$/, "").toLowerCase();
  const rawLabels = rawHostOnly.split(".");
  if (
    rawLabels.length > 0 &&
    rawLabels.every((label) => /^(?:\d+|0x[0-9a-f]+)$/i.test(label)) &&
    (rawLabels.length !== 4 || rawLabels.some((label) => !/^(?:0|[1-9]\d{0,2})$/.test(label)))
  ) {
    return { valid: false, reason: "Shorthand, hex, and leading-zero IP hostnames are blocked." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Enter a valid HTTP or HTTPS URL." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { valid: false, reason: "Only HTTP and HTTPS external URLs are allowed." };
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    return { valid: false, reason: "Embedded credentials inside URLs are prohibited." };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (host.length === 0) {
    return { valid: false, reason: "URL hostname is required." };
  }

  if (parsed.hostname.startsWith("[")) {
    if (isBlockedIpv6(parsed.hostname)) {
      return { valid: false, reason: "Loopback, private, and link-local IPv6 hosts are blocked." };
    }
    return { valid: true };
  }

  if (
    BLOCKED_EXACT_HOSTS.has(host) ||
    !host.includes(".") ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return { valid: false, reason: "Internal or non-public hostnames are blocked." };
  }

  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host) || /^0[0-7]+\./.test(host)) {
    return { valid: false, reason: "Obfuscated IP hostnames are blocked." };
  }

  if (isBlockedIpv4(host)) {
    return {
      valid: false,
      reason:
        "Loopback, private RFC1918, CGNAT, and link-local metadata IPv4 addresses are blocked.",
    };
  }

  return { valid: true };
}

/**
 * Conservatively normalizes an external HTTP/HTTPS URL for canonical deduplication:
 * lowercases scheme & hostname, omits default ports, normalizes non-root trailing slashes,
 * and drops known analytics tracking query params while preserving all identifying query params.
 */
export function normalizeCanonicalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return "";
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  const scheme = parsed.protocol.toLowerCase();
  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  const port =
    (scheme === "http:" && parsed.port === "80") || (scheme === "https:" && parsed.port === "443")
      ? ""
      : parsed.port
        ? `:${parsed.port}`
        : "";

  let path = parsed.pathname.replace(/\/{2,}/g, "/");
  if (path.length > 1) {
    path = path.replace(/\/+$/, "");
  }
  if (!path) {
    path = "/";
  }

  const keptPairs: string[] = [];
  if (parsed.search.length > 1) {
    const rawParams = parsed.search.slice(1).split("&");
    for (const pair of rawParams) {
      if (!pair) continue;
      const eqIdx = pair.indexOf("=");
      const key = (eqIdx >= 0 ? pair.slice(0, eqIdx) : pair).toLowerCase();
      if (key.startsWith("utm_") || TRACKING_PARAM_KEYS.has(key)) {
        continue;
      }
      keptPairs.push(pair);
    }
    keptPairs.sort((a, b) => a.localeCompare(b));
  }

  const queryPart = keptPairs.length > 0 ? `?${keptPairs.join("&")}` : "";
  const fragmentPart = parsed.hash.length > 1 ? parsed.hash : "";

  return `${scheme}//${rawHost}${port}${path}${queryPart}${fragmentPart}`;
}

/**
 * Normalizes a DOI reference by stripping resolver URLs or `doi:` prefixes.
 */
export function normalizeDoi(rawDoi: string | null | undefined): string | null {
  if (!rawDoi) return null;
  const cleaned = rawDoi
    .trim()
    .replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "")
    .toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Normalizes an ISBN-10 or ISBN-13 string by removing formatting hyphens and spaces.
 */
export function normalizeIsbn(rawIsbn: string | null | undefined): string | null {
  if (!rawIsbn) return null;
  const cleaned = rawIsbn.replace(/[^0-9xX]/g, "").toUpperCase();
  if (cleaned.length === 0) return null;
  return cleaned;
}

/**
 * Extracts canonical `<host>/<owner>/<repo>` identity for supported source code hosts.
 */
export function extractRepositoryIdentity(
  rawUrl: string,
  meta?: { host?: string | null; owner?: string | null; repository_name?: string | null }
): string | null {
  const host = meta?.host?.trim().toLowerCase();
  const owner = meta?.owner?.trim().toLowerCase();
  const repo = meta?.repository_name
    ?.trim()
    .toLowerCase()
    .replace(/\.git$/i, "");
  if (host && owner && repo) {
    return `${host}/${owner}/${repo}`;
  }

  const match =
    /^https?:\/\/(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)\/([^/?#]+)\/([^/?#]+)/i.exec(
      rawUrl.trim()
    );
  if (match && match[1] && match[2] && match[3]) {
    return `${match[1].toLowerCase()}/${match[2].toLowerCase()}/${match[3].toLowerCase().replace(/\.git$/i, "")}`;
  }

  return null;
}
