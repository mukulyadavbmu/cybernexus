import { describe, expect, it } from "vitest";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
import { EXTERNAL_TOOLS_CATALOG } from "@/modules/toolkit/data/externalToolsCatalog";
import { BUILT_IN_UTILITIES_CATALOG } from "@/modules/toolkit/data/utilitiesCatalog";
import { publicDomainSchema } from "@/modules/toolkit/schemas/toolkit.schemas";
import {
  listBuiltInUtilities,
  listExternalTools,
  searchToolkitCatalog,
} from "@/modules/toolkit/services/toolkitService";
import {
  decodeUtf8Base64,
  decryptAesGcmWithPassphrase,
  encodeUtf8Base64,
  encryptAesGcmWithPassphrase,
  generateBrowserDigest,
  generateBrowserHmac,
  identifyHashFormat,
} from "@/modules/toolkit/utilities/cryptoEngine";
import {
  calculateIpv4Subnet,
  convertIpAddress,
  parseDnsZoneLinesLocal,
} from "@/modules/toolkit/utilities/networkCalculators";
import {
  analyzeFileSignatureHex,
  buildSyntheticSamplePcap,
  estimatePasswordEntropy,
  hexBytesToText,
  parsePcapMetadata,
  textToAsciiTable,
} from "@/modules/toolkit/utilities/systemFileAnalyzers";
import {
  analyzeHttpSecurityHeaders,
  buildSafeHttpRequestPreview,
  decodeHtmlEntities,
  decodeJwtWithoutVerification,
  encodeDecodeUrl,
  encodeHtmlEntities,
  evaluateSafeRegex,
  formatAndInspectJson,
} from "@/modules/toolkit/utilities/webSecurityAnalyzers";

describe("Phase 9 Practical Toolkit catalog integrity & security invariants", () => {
  it("contains all 20 built-in utilities and 26 external directory tools with valid official URLs", () => {
    expect(BUILT_IN_UTILITIES_CATALOG).toHaveLength(20);
    expect(EXTERNAL_TOOLS_CATALOG).toHaveLength(26);

    for (const tool of EXTERNAL_TOOLS_CATALOG) {
      expect(validateExternalResourceUrl(tool.officialWebsiteUrl).valid).toBe(true);
      expect(validateExternalResourceUrl(tool.officialDocsUrl).valid).toBe(true);
      expect(tool.executionType).toBe("external_tool");
      expect(tool.supportedOperatingSystems.length).toBeGreaterThan(0);
      expect(tool.installationGuidance.length).toBeGreaterThan(0);
    }
  });

  it("calculates IPv4 CIDR subnets accurately including /31 and rejects bad CIDR", () => {
    const slash24 = calculateIpv4Subnet("192.168.10.42/24");
    expect(slash24.networkAddress).toBe("192.168.10.0");
    expect(slash24.broadcastAddress).toBe("192.168.10.255");
    expect(slash24.firstUsableHost).toBe("192.168.10.1");
    expect(slash24.lastUsableHost).toBe("192.168.10.254");
    expect(slash24.usableHosts).toBe(254);

    const slash31 = calculateIpv4Subnet("172.16.5.2/31");
    expect(slash31.usableHosts).toBe(2);
    expect(slash31.firstUsableHost).toBe("172.16.5.2");
    expect(slash31.lastUsableHost).toBe("172.16.5.3");

    expect(() => calculateIpv4Subnet("999.0.0.1/24")).toThrow();
  });

  it("converts IPv4 dotted, hex, and compressed IPv6 addresses cleanly", () => {
    const metaIp = convertIpAddress("169.254.169.254");
    expect(metaIp.family).toBe("IPv4");
    expect(metaIp.scopeNote).toMatch(/Link-Local/i);
    expect(metaIp.compressedOrMapped).toBe("::ffff:169.254.169.254");

    const ipv6 = convertIpAddress("2001:db8::1");
    expect(ipv6.family).toBe("IPv6");
    expect(ipv6.expandedOrDotted).toBe("2001:0db8:0000:0000:0000:0000:0000:0001");
    expect(ipv6.compressedOrMapped).toBe("2001:db8::1");
  });

  it("blocks internal hostnames on DNS public lookup and parses DNS zone records offline", () => {
    expect(publicDomainSchema.safeParse("ietf.org").success).toBe(true);
    expect(publicDomainSchema.safeParse("localhost").success).toBe(false);
    expect(publicDomainSchema.safeParse("db.internal").success).toBe(false);
    expect(publicDomainSchema.safeParse("127.0.0.1").success).toBe(false);

    const parsed = parseDnsZoneLinesLocal('example.com. 300 IN TXT "v=spf1 -all"');
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.type).toBe("TXT");
  });

  it("analyzes HTTP security headers, decodes JWT without claiming verification, and runs URL/HTML codecs", () => {
    const headers = analyzeHttpSecurityHeaders(
      "X-Powered-By: Express\nSet-Cookie: sid=xyz; Path=/"
    );
    expect(
      headers.some((h) => h.header === "strict-transport-security" && h.status === "missing")
    ).toBe(true);
    expect(headers.some((h) => h.header === "x-powered-by" && h.status === "leak_warning")).toBe(
      true
    );
    expect(headers.some((h) => h.header === "set-cookie" && h.status === "present_weak")).toBe(
      true
    );

    const jwt = decodeJwtWithoutVerification(
      "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJ1c2VyLTEifQ."
    );
    expect(jwt.header.alg).toBe("none");
    expect(jwt.warnings.some((w) => /NOT verified/i.test(w))).toBe(true);
    expect(jwt.warnings.some((w) => /alg: none/i.test(w))).toBe(true);

    expect(encodeDecodeUrl("a b&c", "encode_component")).toBe("a%20b%26c");
    expect(encodeHtmlEntities('<img src="x">')).toBe("&lt;img src=&quot;x&quot;&gt;");
    expect(decodeHtmlEntities("&lt;b&gt;ok&lt;/b&gt;")).toBe("<b>ok</b>");
  });

  it("guards HTTP Request Builder against SSRF URLs and flags plaintext/query secrets", () => {
    expect(() => buildSafeHttpRequestPreview("GET", "http://127.0.0.1/admin", "", "")).toThrow(
      /loopback|blocked|not allowed/i
    );

    const preview = buildSafeHttpRequestPreview(
      "POST",
      "http://api.example.org/login?token=leak",
      "Content-Type: application/json",
      '{"ok":true}'
    );
    expect(preview.securityWarnings.length).toBeGreaterThanOrEqual(2);
    expect(preview.curlCommand).toContain("curl -X POST");
  });

  it("inspects JSON prototype pollution keys and catches nested quantifier ReDoS patterns", () => {
    const jsonRes = formatAndInspectJson('{"user":"a","__proto__":{"admin":true}}');
    expect(jsonRes.dangerousKeys).toContain("__proto__");
    expect(jsonRes.maxDepth).toBe(3);

    const regexRes = evaluateSafeRegex("(a+)+$", "g", "aaaaab");
    expect(regexRes.redosWarning).toMatch(/backtracking|ReDoS/i);
  });

  it("computes Web Crypto SHA-256 digests, Base64/Base64URL, HMAC, and AES-256-GCM encryption cleanly", async () => {
    const digest = await generateBrowserDigest("hello", "SHA-256");
    expect(digest.hex).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");

    expect(identifyHashFormat(digest.hex).some((c) => c.format === "SHA-256")).toBe(true);
    expect(
      identifyHashFormat("$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW").some((c) =>
        /bcrypt/i.test(c.format)
      )
    ).toBe(true);

    const b64 = encodeUtf8Base64("CyberNexus+?", true);
    expect(b64).not.toMatch(/[+/=]/);
    expect(decodeUtf8Base64(b64, true).text).toBe("CyberNexus+?");

    const hmac = await generateBrowserHmac("msg", "super-secret", "SHA-256");
    const hmacVerify = await generateBrowserHmac("msg", "super-secret", "SHA-256", hmac.hex);
    expect(hmacVerify.matchesExpected).toBe(true);

    const encrypted = await encryptAesGcmWithPassphrase("Zero Trust Note", "lab-passphrase-123");
    const decrypted = await decryptAesGcmWithPassphrase(
      encrypted.packedPayload,
      "lab-passphrase-123"
    );
    expect(decrypted).toBe("Zero Trust Note");
    await expect(
      decryptAesGcmWithPassphrase(encrypted.packedPayload, "wrong-passphrase")
    ).rejects.toThrow();
  });

  it("analyzes ASCII bytes, magic-byte file extension spoofing, password entropy, and synthetic PCAP headers", () => {
    const ascii = textToAsciiTable("MZ");
    expect(ascii[0]?.hex).toBe("4D");
    expect(hexBytesToText("4D 5A")).toBe("MZ");

    const spoof = analyzeFileSignatureHex("4D 5A 90 00", "invoice.pdf");
    expect(spoof.matches[0]?.formatName).toMatch(/PE/i);
    expect(spoof.extensionMismatchWarning).toMatch(/mismatch|spoofing/i);

    const weakEntropy = estimatePasswordEntropy("password123");
    expect(weakEntropy.warnings.length).toBeGreaterThan(0);
    expect(weakEntropy.disclaimer).toMatch(/do not guarantee/i);

    const pcap = parsePcapMetadata(buildSyntheticSamplePcap());
    expect(pcap.packetCount).toBe(2);
    expect(pcap.samplePackets[0]?.protocolSummary).toMatch(/TCP/);
    expect(pcap.samplePackets[1]?.protocolSummary).toMatch(/UDP/);
  });

  it("filters and searches across built-in utilities and external directory cleanly", () => {
    expect(listBuiltInUtilities("networking")).toHaveLength(4);
    expect(listExternalTools("cloud_container")).toHaveLength(4);

    const matches = searchToolkitCatalog("wireshark", 6);
    expect(matches.some((m) => m.slug === "wireshark" && m.kind === "external_tool")).toBe(true);
  });
});
