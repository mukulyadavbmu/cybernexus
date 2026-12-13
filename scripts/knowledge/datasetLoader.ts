import fs from "node:fs";
import path from "node:path";
import {
  canonicalizeDatasetUrl,
  datasetConceptShardSchema,
  datasetManifestSchema,
  datasetRelationshipFileSchema,
  datasetResourceFileSchema,
  datasetVerificationLedgerFileSchema,
  normalizeDoiKey,
  normalizeIsbnKey,
  normalizeRepoIdentityKey,
  validateDatasetTypeMetadata,
  type DatasetConceptEntry,
  type DatasetManifest,
  type DatasetRelationshipEntry,
  type DatasetResourceEntry,
  type DatasetVerificationLedgerEntry,
} from "./dataset.schemas.ts";

export interface ValidatedConceptRecord {
  domainSlug: string;
  wave: "m12.1" | "m12.2" | "m12.3";
  sourceFile: string;
  concept: DatasetConceptEntry;
  depth: number;
}

export interface ValidatedRelationshipRecord {
  sourceFile: string;
  relationship: DatasetRelationshipEntry;
}

export interface ValidatedResourceRecord {
  sourceFile: string;
  wave: "m12.1" | "m12.2" | "m12.3";
  canonicalUrl: string;
  normalizedDoi: string | null;
  normalizedIsbn: string | null;
  normalizedRepoKey: string | null;
  cleanedTypeMetadata: Record<string, unknown>;
  resource: DatasetResourceEntry;
  ledgerEntry: DatasetVerificationLedgerEntry | null;
}

export interface DatasetValidationIssue {
  severity: "error" | "warning";
  file: string;
  recordId: string;
  code: string;
  message: string;
}

export interface LoadedKnowledgeDataset {
  baseDir: string;
  manifest: DatasetManifest;
  orderedConcepts: ValidatedConceptRecord[];
  relationships: ValidatedRelationshipRecord[];
  resources: ValidatedResourceRecord[];
  ledgerEntries: Map<string, DatasetVerificationLedgerEntry>;
  issues: DatasetValidationIssue[];
  stats: {
    domainCount: number;
    conceptCount: number;
    mainConceptCount: number;
    subConceptCount: number;
    maxDepth: number;
    relationshipCount: number;
    resourceCount: number;
    verifiedResourceCount: number;
    needsReviewResourceCount: number;
    unverifiedResourceCount: number;
    conceptsByDomain: Record<string, { main: number; sub: number; total: number }>;
    resourcesByCategory: Record<string, number>;
  };
}

function readJsonFile(
  fullPath: string,
  relPath: string,
  issues: DatasetValidationIssue[]
): unknown {
  if (!fs.existsSync(fullPath)) {
    issues.push({
      severity: "error",
      file: relPath,
      recordId: "file",
      code: "MISSING_FILE",
      message: `Referenced dataset file does not exist: ${relPath}`,
    });
    return null;
  }
  try {
    const raw = fs.readFileSync(fullPath, "utf8");
    return JSON.parse(raw) as unknown;
  } catch (error) {
    issues.push({
      severity: "error",
      file: relPath,
      recordId: "json",
      code: "INVALID_JSON",
      message: error instanceof Error ? error.message : "Failed to parse JSON.",
    });
    return null;
  }
}

export function loadAndValidateDataset(
  baseDir: string = path.resolve(process.cwd(), "data/knowledge/v1"),
  options: { requireAllVerified?: boolean } = {}
): LoadedKnowledgeDataset {
  const issues: DatasetValidationIssue[] = [];
  const manifestPath = path.join(baseDir, "manifest.json");
  const rawManifest = readJsonFile(manifestPath, "manifest.json", issues);

  const emptyResult = (manifest: DatasetManifest): LoadedKnowledgeDataset => ({
    baseDir,
    manifest,
    orderedConcepts: [],
    relationships: [],
    resources: [],
    ledgerEntries: new Map(),
    issues,
    stats: {
      domainCount: manifest.domains.length,
      conceptCount: 0,
      mainConceptCount: 0,
      subConceptCount: 0,
      maxDepth: 0,
      relationshipCount: 0,
      resourceCount: 0,
      verifiedResourceCount: 0,
      needsReviewResourceCount: 0,
      unverifiedResourceCount: 0,
      conceptsByDomain: {},
      resourcesByCategory: {},
    },
  });

  if (!rawManifest) {
    return emptyResult({
      datasetVersion: "0.0.0",
      schemaVersion: 1,
      milestone: "invalid",
      domains: [],
      conceptFiles: [],
      relationshipFiles: [],
      resourceFiles: [],
      verificationLedgerPath: "verifications/verified-ledger.json",
    });
  }

  const parsedManifest = datasetManifestSchema.safeParse(rawManifest);
  if (!parsedManifest.success) {
    for (const issue of parsedManifest.error.issues) {
      issues.push({
        severity: "error",
        file: "manifest.json",
        recordId: issue.path.join(".") || "manifest",
        code: "SCHEMA_ERROR",
        message: issue.message,
      });
    }
    return emptyResult({
      datasetVersion: "0.0.0",
      schemaVersion: 1,
      milestone: "invalid",
      domains: [],
      conceptFiles: [],
      relationshipFiles: [],
      resourceFiles: [],
      verificationLedgerPath: "verifications/verified-ledger.json",
    });
  }

  const manifest = parsedManifest.data;
  const domainMap = new Map<string, DatasetManifest["domains"][number]>();
  for (const dom of manifest.domains) {
    if (domainMap.has(dom.slug)) {
      issues.push({
        severity: "error",
        file: "manifest.json",
        recordId: dom.slug,
        code: "DUPLICATE_DOMAIN_IN_MANIFEST",
        message: `Duplicate domain slug '${dom.slug}' in manifest.`,
      });
    } else {
      domainMap.set(dom.slug, dom);
    }
  }

  // 1. Parse concept shards
  const rawConceptEntries: Omit<ValidatedConceptRecord, "depth">[] = [];
  const conceptBySlug = new Map<string, Omit<ValidatedConceptRecord, "depth">>();
  const seenCanonicalIds = new Map<string, string>();

  for (const relFile of manifest.conceptFiles) {
    const full = path.join(baseDir, relFile);
    const json = readJsonFile(full, relFile, issues);
    if (!json) continue;

    const shardParsed = datasetConceptShardSchema.safeParse(json);
    if (!shardParsed.success) {
      for (const issue of shardParsed.error.issues) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: issue.path.join(".") || "shard",
          code: "CONCEPT_SCHEMA_ERROR",
          message: issue.message,
        });
      }
      continue;
    }

    const shard = shardParsed.data;
    if (!domainMap.has(shard.domainSlug)) {
      issues.push({
        severity: "error",
        file: relFile,
        recordId: shard.domainSlug,
        code: "UNKNOWN_DOMAIN",
        message: `Shard domainSlug '${shard.domainSlug}' is not registered in manifest domains.`,
      });
    }

    for (const c of shard.concepts) {
      if (conceptBySlug.has(c.slug)) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: c.slug,
          code: "DUPLICATE_CONCEPT_SLUG",
          message: `Duplicate concept slug '${c.slug}' (previously seen in ${conceptBySlug.get(c.slug)?.sourceFile ?? "unknown"}).`,
        });
      }
      if (seenCanonicalIds.has(c.canonicalId)) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: c.canonicalId,
          code: "DUPLICATE_CANONICAL_ID",
          message: `Duplicate canonicalId '${c.canonicalId}' (previously seen in ${seenCanonicalIds.get(c.canonicalId) ?? "unknown"}).`,
        });
      } else {
        seenCanonicalIds.set(c.canonicalId, relFile);
      }

      if (c.secondaryDomainSlugs.includes(shard.domainSlug)) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: c.slug,
          code: "REDUNDANT_SECONDARY_DOMAIN",
          message: `Concept '${c.slug}' repeats its primary domain '${shard.domainSlug}' in secondaryDomainSlugs.`,
        });
      }
      const seenSecondary = new Set<string>();
      for (const secSlug of c.secondaryDomainSlugs) {
        if (!domainMap.has(secSlug)) {
          issues.push({
            severity: "error",
            file: relFile,
            recordId: c.slug,
            code: "UNKNOWN_SECONDARY_DOMAIN",
            message: `Concept '${c.slug}' references unknown secondary domain '${secSlug}'.`,
          });
        }
        if (seenSecondary.has(secSlug)) {
          issues.push({
            severity: "error",
            file: relFile,
            recordId: c.slug,
            code: "DUPLICATE_SECONDARY_DOMAIN",
            message: `Concept '${c.slug}' repeats secondary domain '${secSlug}'.`,
          });
        }
        seenSecondary.add(secSlug);
      }

      const seenAliases = new Set<string>();
      for (const al of c.aliases) {
        const norm = al.alias.trim().toLowerCase();
        if (seenAliases.has(norm)) {
          issues.push({
            severity: "error",
            file: relFile,
            recordId: c.slug,
            code: "DUPLICATE_ALIAS",
            message: `Concept '${c.slug}' has duplicate normalized alias '${norm}'.`,
          });
        }
        seenAliases.add(norm);
      }

      const rec: Omit<ValidatedConceptRecord, "depth"> = {
        domainSlug: shard.domainSlug,
        wave: shard.wave,
        sourceFile: relFile,
        concept: c,
      };
      conceptBySlug.set(c.slug, rec);
      rawConceptEntries.push(rec);
    }
  }

  // 2. Topological parent ordering & hierarchy cycle check
  const orderedConcepts: ValidatedConceptRecord[] = [];
  const depthMap = new Map<string, number>();
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visitConcept = (slug: string, stack: string[]): number => {
    if (visited.has(slug)) {
      return depthMap.get(slug) ?? 0;
    }
    const entry = conceptBySlug.get(slug);
    if (!entry) return 0;

    if (visiting.has(slug)) {
      issues.push({
        severity: "error",
        file: entry.sourceFile,
        recordId: slug,
        code: "HIERARCHY_CYCLE",
        message: `Parent concept cycle detected: ${[...stack, slug].join(" -> ")}`,
      });
      return 0;
    }

    visiting.add(slug);
    let depth = 0;
    const parentSlug = entry.concept.parentSlug;
    if (parentSlug !== null) {
      if (parentSlug === slug) {
        issues.push({
          severity: "error",
          file: entry.sourceFile,
          recordId: slug,
          code: "SELF_PARENT",
          message: `Concept '${slug}' cannot have itself as parentSlug.`,
        });
      } else if (!conceptBySlug.has(parentSlug)) {
        issues.push({
          severity: "error",
          file: entry.sourceFile,
          recordId: slug,
          code: "MISSING_PARENT_CONCEPT",
          message: `Concept '${slug}' references missing parentSlug '${parentSlug}'.`,
        });
      } else {
        depth = visitConcept(parentSlug, [...stack, slug]) + 1;
      }
    }

    visiting.delete(slug);
    visited.add(slug);
    depthMap.set(slug, depth);
    orderedConcepts.push({ ...entry, depth });
    return depth;
  };

  for (const item of rawConceptEntries) {
    visitConcept(item.concept.slug, []);
  }

  // 3. Parse relationships and detect prerequisite / depends_on DAG cycles
  const relationships: ValidatedRelationshipRecord[] = [];
  const relKeys = new Set<string>();
  const dagAdj = new Map<string, string[]>();

  for (const relFile of manifest.relationshipFiles) {
    const full = path.join(baseDir, relFile);
    const json = readJsonFile(full, relFile, issues);
    if (!json) continue;

    const relParsed = datasetRelationshipFileSchema.safeParse(json);
    if (!relParsed.success) {
      for (const issue of relParsed.error.issues) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: issue.path.join(".") || "relationships",
          code: "RELATIONSHIP_SCHEMA_ERROR",
          message: issue.message,
        });
      }
      continue;
    }

    for (const rel of relParsed.data.relationships) {
      if (!conceptBySlug.has(rel.sourceSlug)) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: `${rel.sourceSlug}->${rel.targetSlug}`,
          code: "MISSING_REL_SOURCE",
          message: `Relationship sourceSlug '${rel.sourceSlug}' does not exist in concept shards.`,
        });
      }
      if (!conceptBySlug.has(rel.targetSlug)) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: `${rel.sourceSlug}->${rel.targetSlug}`,
          code: "MISSING_REL_TARGET",
          message: `Relationship targetSlug '${rel.targetSlug}' does not exist in concept shards.`,
        });
      }
      const key = `${rel.sourceSlug}|${rel.targetSlug}|${rel.relationshipType}`;
      if (relKeys.has(key)) {
        issues.push({
          severity: "error",
          file: relFile,
          recordId: key,
          code: "DUPLICATE_RELATIONSHIP",
          message: `Duplicate relationship (${rel.sourceSlug} -[${rel.relationshipType}]-> ${rel.targetSlug}).`,
        });
      } else {
        relKeys.add(key);
        relationships.push({ sourceFile: relFile, relationship: rel });
      }

      if (rel.relationshipType === "prerequisite" || rel.relationshipType === "depends_on") {
        const list = dagAdj.get(rel.sourceSlug) ?? [];
        list.push(rel.targetSlug);
        dagAdj.set(rel.sourceSlug, list);
      }
    }
  }

  // Cycle detection on prerequisite + depends_on graph (matches DB trigger prevent_relationship_cycle)
  const relColor = new Map<string, "gray" | "black">();
  const checkRelCycle = (node: string, pathStack: string[]): void => {
    const color = relColor.get(node);
    if (color === "black") return;
    if (color === "gray") {
      issues.push({
        severity: "error",
        file: manifest.relationshipFiles[0] ?? "relationships",
        recordId: node,
        code: "PREREQUISITE_CYCLE",
        message: `Cycle in prerequisite/depends_on graph: ${[...pathStack, node].join(" -> ")}`,
      });
      return;
    }
    relColor.set(node, "gray");
    for (const next of dagAdj.get(node) ?? []) {
      checkRelCycle(next, [...pathStack, node]);
    }
    relColor.set(node, "black");
  };

  for (const node of dagAdj.keys()) {
    if (!relColor.has(node)) {
      checkRelCycle(node, []);
    }
  }

  // 4. Parse Verification Ledger
  const ledgerEntries = new Map<string, DatasetVerificationLedgerEntry>();
  const ledgerFull = path.join(baseDir, manifest.verificationLedgerPath);
  if (fs.existsSync(ledgerFull)) {
    const json = readJsonFile(ledgerFull, manifest.verificationLedgerPath, issues);
    if (json) {
      const ledgerParsed = datasetVerificationLedgerFileSchema.safeParse(json);
      if (!ledgerParsed.success) {
        for (const issue of ledgerParsed.error.issues) {
          issues.push({
            severity: "error",
            file: manifest.verificationLedgerPath,
            recordId: issue.path.join(".") || "ledger",
            code: "LEDGER_SCHEMA_ERROR",
            message: issue.message,
          });
        }
      } else {
        for (const entry of ledgerParsed.data.entries) {
          if (ledgerEntries.has(entry.resourceSlug)) {
            issues.push({
              severity: "error",
              file: manifest.verificationLedgerPath,
              recordId: entry.resourceSlug,
              code: "DUPLICATE_LEDGER_ENTRY",
              message: `Duplicate ledger entry for resource '${entry.resourceSlug}'.`,
            });
          } else {
            ledgerEntries.set(entry.resourceSlug, entry);
          }
        }
      }
    }
  }

  // 5. Parse Resources, validate deduplication invariants & concept links
  const resources: ValidatedResourceRecord[] = [];
  const seenResourceSlugs = new Set<string>();
  const seenCanonicalUrls = new Map<string, string>();
  const seenDois = new Map<string, string>();
  const seenIsbns = new Map<string, string>();
  const seenRepos = new Map<string, string>();

  let verifiedResourceCount = 0;
  let needsReviewResourceCount = 0;
  let unverifiedResourceCount = 0;
  const resourcesByCategory: Record<string, number> = {};

  for (const resFile of manifest.resourceFiles) {
    const full = path.join(baseDir, resFile);
    const json = readJsonFile(full, resFile, issues);
    if (!json) continue;

    const parsedResFile = datasetResourceFileSchema.safeParse(json);
    if (!parsedResFile.success) {
      for (const issue of parsedResFile.error.issues) {
        issues.push({
          severity: "error",
          file: resFile,
          recordId: issue.path.join(".") || "resources",
          code: "RESOURCE_SCHEMA_ERROR",
          message: issue.message,
        });
      }
      continue;
    }

    for (const res of parsedResFile.data.resources) {
      if (seenResourceSlugs.has(res.slug)) {
        issues.push({
          severity: "error",
          file: resFile,
          recordId: res.slug,
          code: "DUPLICATE_RESOURCE_SLUG",
          message: `Duplicate resource slug '${res.slug}'.`,
        });
      }
      seenResourceSlugs.add(res.slug);

      const canonicalUrl = canonicalizeDatasetUrl(res.url);
      if (seenCanonicalUrls.has(canonicalUrl)) {
        issues.push({
          severity: "error",
          file: resFile,
          recordId: res.slug,
          code: "DUPLICATE_CANONICAL_URL",
          message: `Resource '${res.slug}' collides canonical URL '${canonicalUrl}' with '${seenCanonicalUrls.get(canonicalUrl) ?? ""}'.`,
        });
      } else {
        seenCanonicalUrls.set(canonicalUrl, res.slug);
      }

      const cleanedTypeMetadata = validateDatasetTypeMetadata(
        res.resourceTypeKey,
        res.typeMetadata
      );
      const normalizedDoi =
        res.resourceTypeKey === "research_paper" ? normalizeDoiKey(cleanedTypeMetadata.doi) : null;
      const normalizedIsbn =
        res.resourceTypeKey === "book" ? normalizeIsbnKey(cleanedTypeMetadata.isbn) : null;
      const normalizedRepoKey =
        res.resourceTypeKey === "repository"
          ? normalizeRepoIdentityKey(res.url, cleanedTypeMetadata)
          : null;

      if (normalizedDoi) {
        if (seenDois.has(normalizedDoi)) {
          issues.push({
            severity: "error",
            file: resFile,
            recordId: res.slug,
            code: "DUPLICATE_DOI",
            message: `Duplicate DOI '${normalizedDoi}' already used by '${seenDois.get(normalizedDoi) ?? ""}'.`,
          });
        } else {
          seenDois.set(normalizedDoi, res.slug);
        }
      }
      if (normalizedIsbn) {
        if (seenIsbns.has(normalizedIsbn)) {
          issues.push({
            severity: "error",
            file: resFile,
            recordId: res.slug,
            code: "DUPLICATE_ISBN",
            message: `Duplicate ISBN '${normalizedIsbn}' already used by '${seenIsbns.get(normalizedIsbn) ?? ""}'.`,
          });
        } else {
          seenIsbns.set(normalizedIsbn, res.slug);
        }
      }
      if (normalizedRepoKey) {
        if (seenRepos.has(normalizedRepoKey)) {
          issues.push({
            severity: "error",
            file: resFile,
            recordId: res.slug,
            code: "DUPLICATE_REPO_KEY",
            message: `Duplicate repository identity '${normalizedRepoKey}' already used by '${seenRepos.get(normalizedRepoKey) ?? ""}'.`,
          });
        } else {
          seenRepos.set(normalizedRepoKey, res.slug);
        }
      }

      const linkedConcepts = new Set<string>();
      for (const link of res.conceptLinks) {
        if (!conceptBySlug.has(link.conceptSlug)) {
          issues.push({
            severity: "error",
            file: resFile,
            recordId: res.slug,
            code: "MISSING_RESOURCE_CONCEPT_LINK",
            message: `Resource '${res.slug}' references unknown conceptSlug '${link.conceptSlug}'.`,
          });
        }
        if (linkedConcepts.has(link.conceptSlug)) {
          issues.push({
            severity: "error",
            file: resFile,
            recordId: res.slug,
            code: "DUPLICATE_CONCEPT_LINK",
            message: `Resource '${res.slug}' lists duplicate concept link '${link.conceptSlug}'.`,
          });
        }
        linkedConcepts.add(link.conceptSlug);
      }

      const ledgerEntry = ledgerEntries.get(res.slug) ?? null;
      if (!ledgerEntry) {
        issues.push({
          severity: options.requireAllVerified ? "error" : "warning",
          file: resFile,
          recordId: res.slug,
          code: "MISSING_VERIFICATION_LEDGER",
          message: `Resource '${res.slug}' has no verification entry in ${manifest.verificationLedgerPath}; importer will keep it unverified.`,
        });
        unverifiedResourceCount += 1;
      } else {
        if (canonicalizeDatasetUrl(ledgerEntry.url) !== canonicalUrl) {
          issues.push({
            severity: "error",
            file: manifest.verificationLedgerPath,
            recordId: res.slug,
            code: "LEDGER_URL_MISMATCH",
            message: `Ledger URL for '${res.slug}' differs from resource URL (ledger requires re-verification).`,
          });
        }
        if (ledgerEntry.targetStatus === "verified") {
          verifiedResourceCount += 1;
        } else if (ledgerEntry.targetStatus === "needs_review") {
          needsReviewResourceCount += 1;
        } else {
          unverifiedResourceCount += 1;
        }
      }

      resourcesByCategory[res.resourceTypeKey] =
        (resourcesByCategory[res.resourceTypeKey] ?? 0) + 1;

      const wave =
        res.wave ??
        (res.conceptLinks[0]
          ? (conceptBySlug.get(res.conceptLinks[0].conceptSlug)?.wave ?? "m12.1")
          : "m12.1");

      resources.push({
        sourceFile: resFile,
        wave,
        canonicalUrl,
        normalizedDoi,
        normalizedIsbn,
        normalizedRepoKey,
        cleanedTypeMetadata,
        resource: res,
        ledgerEntry,
      });
    }
  }

  for (const [slug] of ledgerEntries.entries()) {
    if (!seenResourceSlugs.has(slug)) {
      issues.push({
        severity: "warning",
        file: manifest.verificationLedgerPath,
        recordId: slug,
        code: "ORPHAN_LEDGER_ENTRY",
        message: `Verification ledger entry '${slug}' does not match any resource in resourceFiles.`,
      });
    }
  }

  const conceptsByDomain: Record<string, { main: number; sub: number; total: number }> = {};
  let mainConceptCount = 0;
  let subConceptCount = 0;
  let maxDepth = 0;

  for (const item of orderedConcepts) {
    maxDepth = Math.max(maxDepth, item.depth);
    const bucket = conceptsByDomain[item.domainSlug] ?? { main: 0, sub: 0, total: 0 };
    if (item.depth === 0) {
      bucket.main += 1;
      mainConceptCount += 1;
    } else {
      bucket.sub += 1;
      subConceptCount += 1;
    }
    bucket.total += 1;
    conceptsByDomain[item.domainSlug] = bucket;
  }

  return {
    baseDir,
    manifest,
    orderedConcepts,
    relationships,
    resources,
    ledgerEntries,
    issues,
    stats: {
      domainCount: manifest.domains.length,
      conceptCount: orderedConcepts.length,
      mainConceptCount,
      subConceptCount,
      maxDepth,
      relationshipCount: relationships.length,
      resourceCount: resources.length,
      verifiedResourceCount,
      needsReviewResourceCount,
      unverifiedResourceCount,
      conceptsByDomain,
      resourcesByCategory,
    },
  };
}
