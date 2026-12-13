import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveSafeRedirectPath } from "@/modules/auth/services/authService";
import { parseIngestionJsonContent } from "@/modules/ingestion/utilities/fileParsers";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";

describe("Phase 12 security hardening: SSRF, open redirects, prototype pollution, and deployment headers", () => {
  it("blocks all shorthand, hex, octal, IPv6 zero-padded, metadata, and backslash SSRF vectors", () => {
    const blockedUrls = [
      "http://localhost:54321/",
      "http://127.0.0.1/",
      "http://127.1/admin",
      "http://10.1/internal",
      "http://192.168.1/router",
      "http://0x7f.0.0.1/",
      "http://0177.0.0.1/",
      "http://127.000.000.001/",
      "http://2130706433/",
      "http://[0000::1]/",
      "http://[0:0::1]/",
      "http://[::ffff:7f00:1]/",
      "http://[fd00:ec2::254]/latest/meta-data/",
      "http://[ff02::1]/",
      "http://[fe80::1]/",
      "http://[fe80::1%25eth0]/",
      "http://metadata.goog/computeMetadata/v1/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://100.100.100.200/latest",
      "http://198.18.0.1/bench",
      "https://example.com\\@127.0.0.1/",
      "https://user:pass@owasp.org/",
      "javascript:alert(1)",
      "file:///etc/passwd",
    ];

    for (const candidate of blockedUrls) {
      const result = validateExternalResourceUrl(candidate);
      expect(result.valid, `Expected SSRF block for: ${candidate}`).toBe(false);
    }

    expect(validateExternalResourceUrl("https://datatracker.ietf.org/doc/html/rfc8446").valid).toBe(
      true
    );
    expect(validateExternalResourceUrl("https://[2606:4700:4700::1111]/").valid).toBe(true);
  });

  it("blocks open-redirect payloads while allowing safe relative app paths", () => {
    expect(resolveSafeRedirectPath("https://attacker.example/phish", "/")).toBe("/");
    expect(resolveSafeRedirectPath("//attacker.example/phish", "/")).toBe("/");
    expect(resolveSafeRedirectPath("/\\attacker.example/phish", "/")).toBe("/");
    expect(resolveSafeRedirectPath("javascript:alert(1)", "/")).toBe("/");
    expect(resolveSafeRedirectPath("/learning/plans", "/")).toBe("/learning/plans");
  });

  it("strips __proto__, constructor, and prototype keys cleanly in ingestion JSON parsing", () => {
    const maliciousJson = JSON.stringify([
      {
        target_type: "resource",
        title: "OWASP API Top 10",
        url: "https://owasp.org/API-Security/",
        resource_type_key: "documentation",
        access_type: "free",
        __proto__: { polluted: true },
        constructor: { prototype: { admin: true } },
        prototype: { injected: true },
      },
    ]);

    const parsed = parseIngestionJsonContent(maliciousJson, "resource");
    expect(parsed.fatalError).toBeNull();
    expect(parsed.rows).toHaveLength(1);
    const prototypeCheck = ({} as Record<string, unknown>).polluted;
    expect(prototypeCheck).toBeUndefined();
    const rowPayload = parsed.rows[0]?.normalizedPayload ?? {};
    expect(Object.hasOwn(rowPayload, "__proto__")).toBe(false);
    expect(Object.hasOwn(rowPayload, "constructor")).toBe(false);
    expect(Object.hasOwn(rowPayload, "prototype")).toBe(false);
  });

  it("ships production Cloudflare Pages _headers security policy and SW no-cache directives", () => {
    const headersPath = path.resolve(process.cwd(), "public/_headers");
    const headersContent = fs.readFileSync(headersPath, "utf8");

    expect(headersContent).toContain("X-Frame-Options: DENY");
    expect(headersContent).toContain("X-Content-Type-Options: nosniff");
    expect(headersContent).toContain("Referrer-Policy: strict-origin-when-cross-origin");
    expect(headersContent).toContain("Content-Security-Policy:");
    expect(headersContent).toContain("frame-ancestors 'none'");
    expect(headersContent).toContain("/sw.js");
    expect(headersContent).toContain("no-cache");
  });
});
