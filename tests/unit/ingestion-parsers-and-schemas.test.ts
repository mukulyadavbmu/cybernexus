import { describe, expect, it } from "vitest";
import {
  INGESTION_MAX_FILE_BYTES,
  ingestionFileUploadMetaSchema,
  urlSubmissionFormSchema,
} from "@/modules/ingestion/schemas/ingestion.schemas";
import { detectWithinBatchDuplicates } from "@/modules/ingestion/utilities/duplicateDetector";
import {
  parseIngestionCsvContent,
  parseIngestionJsonContent,
  parseRfc4180Csv,
} from "@/modules/ingestion/utilities/fileParsers";

describe("ingestion schemas, parsers, SSRF guards, and duplicate checks", () => {
  it("parses valid JSON concepts and isolates invalid SSRF resource rows without aborting batch", () => {
    const raw = JSON.stringify([
      {
        target_type: "concept",
        name: "Zero Trust Architecture",
        slug: "zero-trust-architecture",
        primary_domain_slug: "network-security",
        difficulty: "intermediate",
        estimated_minutes: 40,
        short_description: "Never trust, always verify.",
        aliases: ["ZTA"],
      },
      {
        target_type: "resource",
        title: "Blocked SSRF Metadata",
        slug: "blocked-ssrf-meta",
        url: "http://169.254.169.254/latest/meta-data/",
        resource_type_key: "article_blog",
      },
      {
        target_type: "resource",
        title: "Missing Domain / Bad Slug",
        slug: "Invalid Slug!",
        url: "https://example.org/resource",
        resource_type_key: "article_blog",
      },
    ]);

    const parsed = parseIngestionJsonContent(raw, "resource");
    expect(parsed.fatalError).toBeNull();
    expect(parsed.rows).toHaveLength(3);

    expect(parsed.rows[0]?.isValid).toBe(true);
    expect(parsed.rows[0]?.targetType).toBe("concept");
    expect(parsed.rows[1]?.isValid).toBe(false);
    expect(parsed.rows[1]?.validationErrors.join(" ")).toMatch(
      /cloud|metadata|link-local|SSRF|url/i
    );
    expect(parsed.rows[2]?.isValid).toBe(false);
  });

  it("rejects malformed JSON cleanly", () => {
    const parsed = parseIngestionJsonContent("{broken-json", "resource");
    expect(parsed.fatalError).toMatch(/Invalid JSON syntax/i);
    expect(parsed.rows).toHaveLength(0);
  });

  it("parses RFC 4180 CSV with quoted commas, escaped quotes, and formula prefix neutralization", () => {
    const csvText = [
      "title,slug,url,resource_type_key,concept_slugs,description",
      '"NIST ""Zero Trust"" Guide",nist-zta-guide,https://csrc.nist.gov/pubs/sp/800/207/final,standard_specification,"zero-trust|iam","=HYPERLINK(""evil"")"',
    ].join("\r\n");

    const rawMatrix = parseRfc4180Csv(csvText);
    expect(rawMatrix).toHaveLength(2);
    expect(rawMatrix[1]?.[0]).toBe('NIST "Zero Trust" Guide');

    const result = parseIngestionCsvContent(csvText, "resource");
    expect(result.fatalError).toBeNull();
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.isValid).toBe(true);
    expect(result.rows[0]?.normalizedPayload.description).not.toMatch(/^=/);
    expect(result.rows[0]?.normalizedPayload.concept_slugs).toEqual(["zero-trust", "iam"]);
  });

  it("flags within-batch duplicates including canonical URL normalization collisions", () => {
    const json = JSON.stringify([
      {
        target_type: "resource",
        title: "OWASP API Top 10",
        slug: "owasp-api-1",
        url: "https://owasp.org/API-Security/",
        resource_type_key: "standard_specification",
      },
      {
        target_type: "resource",
        title: "OWASP API Top 10 Mirror",
        slug: "owasp-api-2",
        url: "https://owasp.org/API-Security/?utm_source=newsletter",
        resource_type_key: "standard_specification",
      },
    ]);

    const parsed = parseIngestionJsonContent(json, "resource");
    const withDups = detectWithinBatchDuplicates(parsed.rows);

    expect(withDups[0]?.duplicateCandidates).toHaveLength(0);
    expect(withDups[1]?.duplicateCandidates).toHaveLength(1);
    expect(withDups[1]?.duplicateCandidates[0]?.match_reason).toBe("within_batch_url");
  });

  it("enforces file extension, MIME type, and 2 MiB size limits", () => {
    expect(
      ingestionFileUploadMetaSchema.safeParse({
        fileName: "concepts.json",
        mimeType: "application/json",
        sizeBytes: 1024,
      }).success
    ).toBe(true);

    expect(
      ingestionFileUploadMetaSchema.safeParse({
        fileName: "malware.exe",
        mimeType: "application/octet-stream",
        sizeBytes: 1024,
      }).success
    ).toBe(false);

    expect(
      ingestionFileUploadMetaSchema.safeParse({
        fileName: "huge.csv",
        mimeType: "text/csv",
        sizeBytes: INGESTION_MAX_FILE_BYTES + 1,
      }).success
    ).toBe(false);
  });

  it("blocks localhost, loopback, RFC1918, embedded credentials, and javascript URLs on controlled URL submission", () => {
    const blockedUrls = [
      "http://localhost:8080/internal",
      "http://127.0.0.1/admin",
      "http://10.0.0.5/secret",
      "http://192.168.1.1/router",
      "https://user:pass@example.org/docs",
      "javascript:alert(1)",
    ];

    for (const url of blockedUrls) {
      const check = urlSubmissionFormSchema.safeParse({
        url,
        title: "Unsafe Test",
        slug: "unsafe-test",
        resourceTypeKey: "article_blog",
      });
      expect(check.success).toBe(false);
    }

    const validCheck = urlSubmissionFormSchema.safeParse({
      url: "https://csrc.nist.gov/pubs/sp/800/207/final",
      title: "NIST SP 800-207",
      slug: "nist-sp-800-207",
      resourceTypeKey: "standard_specification",
      description: "Zero Trust standard specification.",
      accessType: "free",
    });
    expect(validCheck.success).toBe(true);
  });
});
