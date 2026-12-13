import { z } from "zod";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
import type {
  BuiltInUtilityCategory,
  ExternalToolCategory,
  ToolkitExecutionType,
} from "@/modules/toolkit/types/toolkit.types";

export const BUILTIN_UTILITY_CATEGORY_LABELS: Record<BuiltInUtilityCategory, string> = {
  networking: "Networking",
  web_api: "Web & API Security",
  cryptography: "Cryptography & Encoding",
  system_analysis: "System & File Analysis",
  security_analysis: "Security Analysis",
};

export const EXTERNAL_TOOL_CATEGORY_LABELS: Record<ExternalToolCategory, string> = {
  web_application: "Web & Application Security",
  network_analysis: "Network Analysis",
  reverse_engineering_forensics: "Reverse Engineering & Digital Forensics",
  malware_analysis: "Malware Analysis",
  cloud_container: "Cloud & Container Security",
  active_directory_identity: "Active Directory & Identity Security",
  cryptography: "Cryptography",
};

export const EXECUTION_TYPE_LABELS: Record<ToolkitExecutionType, string> = {
  browser_utility: "Browser Utility (Local Only)",
  browser_with_explicit_network: "Browser + Explicit Public Query",
  external_tool: "External Tool (Install Separately)",
};

export const cidrInputSchema = z.object({
  cidr: z
    .string()
    .trim()
    .min(7, { error: "Enter an IPv4 CIDR block such as 192.168.10.42/24." })
    .max(32)
    .regex(
      /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\/(?:3[0-2]|[12]?\d)$/,
      { error: "Use valid IPv4 CIDR notation (x.x.x.x/0-32)." }
    ),
});

export const publicDomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, { error: "Enter a public domain name such as example.com." })
  .max(253)
  .refine(
    (domain) =>
      domain !== "localhost" &&
      !domain.endsWith(".localhost") &&
      !domain.endsWith(".local") &&
      !domain.endsWith(".internal") &&
      !domain.endsWith(".arpa") &&
      !/^\d+(?:\.\d+){3}$/.test(domain) &&
      !/^[0-9a-f:]+$/i.test(domain) &&
      /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain),
    { error: "Only valid public FQDNs are allowed; local/private/IP targets are blocked." }
  );

export const dnsRecordTypes = ["A", "AAAA", "MX", "TXT", "NS", "CNAME", "CAA", "SOA"] as const;
export type DnsRecordType = (typeof dnsRecordTypes)[number];

export const jwtInputSchema = z
  .string()
  .trim()
  .min(5, { error: "Paste a compact JWT string (header.payload.signature)." })
  .max(32_768, { error: "JWT input exceeds 32 KB safety limit." })
  .refine((val) => val.split(".").length === 3, {
    error: "A compact JWS/JWT must contain exactly three dot-separated segments.",
  });

export const httpBuilderSchema = z.object({
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  url: z
    .string()
    .trim()
    .min(1, { error: "Target URL is required." })
    .superRefine((val, ctx) => {
      const safety = validateExternalResourceUrl(val);
      if (!safety.valid) {
        ctx.addIssue({
          code: "custom",
          message: safety.reason ?? "URL rejected by SSRF safety validation.",
        });
      }
    }),
  headersText: z.string().max(16_384).default(""),
  bodyText: z.string().max(65_536).default(""),
});

export const regexInputSchema = z.object({
  pattern: z.string().min(1, { error: "Enter a regular expression pattern." }).max(500),
  flags: z
    .string()
    .max(10)
    .regex(/^[gimsuyd]*$/, { error: "Flags may only include g, i, m, s, u, y, d." })
    .default("g"),
  sampleText: z.string().max(20_000, { error: "Sample text capped at 20,000 chars." }),
});

export const hashAlgorithmSchema = z.enum(["SHA-256", "SHA-384", "SHA-512", "SHA-1"]);
export type SupportedHashAlgorithm = z.infer<typeof hashAlgorithmSchema>;

export const hmacAlgorithmSchema = z.enum(["SHA-256", "SHA-384", "SHA-512"]);
export type SupportedHmacAlgorithm = z.infer<typeof hmacAlgorithmSchema>;

export const hexMagicBytesSchema = z
  .string()
  .trim()
  .min(4, { error: "Provide at least 2 bytes (4 hex characters)." })
  .max(256)
  .transform((val) => val.replace(/[\s:-]/g, "").toUpperCase())
  .refine((val) => /^[0-9A-F]+$/.test(val) && val.length % 2 === 0, {
    error: "Enter valid hexadecimal bytes (even number of 0-9 / A-F digits).",
  });
