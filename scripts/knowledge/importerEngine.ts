import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types.ts";
import {
  buildDatasetChangeSummary,
  computeConceptPayloadHash,
  computeResourcePayloadHash,
  extractDatasetHashFromText,
  hasDatasetProvenanceMarker,
} from "./dataset.schemas.ts";
import {
  loadAndValidateDataset,
  type LoadedKnowledgeDataset,
  type ValidatedConceptRecord,
  type ValidatedResourceRecord,
} from "./datasetLoader.ts";

export interface ImportOptions {
  baseDir?: string;
  dryRun?: boolean;
  domainSlug?: string;
  wave?: "m12.1" | "m12.2" | "m12.3";
}

export interface ImportOperationFailure {
  entityType: "concept" | "relationship" | "resource" | "concept_resource" | "search_index";
  slug: string;
  stage: string;
  reason: string;
  recoveryHint: string;
}

export interface ImportConflictRecord {
  entityType: "concept" | "resource";
  slug: string;
  existingId: string;
  reason: string;
}

export interface DatasetImportReport {
  dryRun: boolean;
  milestone: string;
  datasetVersion: string;
  actorUserId: string;
  concepts: {
    evaluated: number;
    created: number;
    updated: number;
    skipped: number;
    conflictPreserved: number;
    rejected: number;
  };
  memberships: {
    inserted: number;
    skipped: number;
  };
  aliases: {
    inserted: number;
    skipped: number;
  };
  relationships: {
    evaluated: number;
    created: number;
    skipped: number;
    rejected: number;
  };
  resources: {
    evaluated: number;
    created: number;
    updated: number;
    verified: number;
    needsReview: number;
    unverified: number;
    skipped: number;
    conflictPreserved: number;
    rejected: number;
  };
  conceptResources: {
    upserted: number;
    skipped: number;
    rejected: number;
  };
  conflicts: ImportConflictRecord[];
  failures: ImportOperationFailure[];
}

const POSTGREST_BATCH_SIZE = 500;
const IN_CHUNK_SIZE = 100;

function chunkList<T>(items: readonly T[], size: number = IN_CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchAllPaginated<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await fetchPage(offset, offset + POSTGREST_BATCH_SIZE - 1);
    if (error) {
      throw new Error(error.message);
    }
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < POSTGREST_BATCH_SIZE) {
      break;
    }
    offset += POSTGREST_BATCH_SIZE;
  }
  return rows;
}

export async function verifyAuthenticatedAdmin(
  client: SupabaseClient<Database>
): Promise<{ userId: string }> {
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr !== null) {
    throw new Error(
      "Administrator session required. Provide valid admin credentials before importing."
    );
  }

  const { data: roleRow, error: roleErr } = await client
    .from("user_roles")
    .select("role_id, roles!inner(key)")
    .eq("user_id", userData.user.id)
    .eq("roles.key", "administrator")
    .maybeSingle();

  if (roleErr || !roleRow) {
    throw new Error(
      `Authenticated user ${userData.user.email ?? userData.user.id} does not hold the 'administrator' role.`
    );
  }

  return { userId: userData.user.id };
}

function shouldIncludeConcept(item: ValidatedConceptRecord, options: ImportOptions): boolean {
  if (options.wave && item.wave !== options.wave) return false;
  if (options.domainSlug && item.domainSlug !== options.domainSlug) return false;
  return true;
}

function shouldIncludeResource(item: ValidatedResourceRecord, options: ImportOptions): boolean {
  if (options.wave && item.wave !== options.wave) return false;
  if (options.domainSlug) {
    return true; // Resources referenced by scoped concepts or explicit runs are checked against resolvedConceptIds below
  }
  return true;
}

/**
 * Executes an idempotent, preservation-safe, governance-compliant dataset import
 * using an authenticated Supabase administrator client and canonical RPCs.
 */
export async function runDatasetImport(
  client: SupabaseClient<Database>,
  options: ImportOptions = {},
  preloadedDataset?: LoadedKnowledgeDataset
): Promise<DatasetImportReport> {
  const dryRun = Boolean(options.dryRun);
  const { userId } = await verifyAuthenticatedAdmin(client);

  const dataset = preloadedDataset ?? loadAndValidateDataset(options.baseDir);
  const blockingErrors = dataset.issues.filter((i) => i.severity === "error");
  if (blockingErrors.length > 0) {
    const sample = blockingErrors[0];
    throw new Error(
      `Dataset validation failed with ${String(blockingErrors.length)} error(s). First error in ${sample?.file ?? "unknown"} (${sample?.recordId ?? ""}): ${sample?.message ?? ""}`
    );
  }

  const report: DatasetImportReport = {
    dryRun,
    milestone: dataset.manifest.milestone,
    datasetVersion: dataset.manifest.datasetVersion,
    actorUserId: userId,
    concepts: {
      evaluated: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      conflictPreserved: 0,
      rejected: 0,
    },
    memberships: { inserted: 0, skipped: 0 },
    aliases: { inserted: 0, skipped: 0 },
    relationships: { evaluated: 0, created: 0, skipped: 0, rejected: 0 },
    resources: {
      evaluated: 0,
      created: 0,
      updated: 0,
      verified: 0,
      needsReview: 0,
      unverified: 0,
      skipped: 0,
      conflictPreserved: 0,
      rejected: 0,
    },
    conceptResources: { upserted: 0, skipped: 0, rejected: 0 },
    conflicts: [],
    failures: [],
  };

  // 1. Resolve all existing domains without altering them
  const existingDomains = await fetchAllPaginated((from, to) =>
    client.from("domains").select("id, slug, name, status").range(from, to)
  );
  const domainBySlug = new Map(existingDomains.map((d) => [d.slug, d]));

  for (const manifestDomain of dataset.manifest.domains) {
    if (!domainBySlug.has(manifestDomain.slug)) {
      throw new Error(
        `Required existing domain '${manifestDomain.slug}' was not found in database.`
      );
    }
  }

  // 2. Load existing concepts, latest revisions, memberships, and aliases safely
  const existingConcepts = await fetchAllPaginated((from, to) =>
    client.from("concepts").select("*").order("created_at", { ascending: true }).range(from, to)
  );
  const conceptBySlug = new Map(existingConcepts.map((c) => [c.slug, c]));
  const conceptByCanonicalId = new Map(existingConcepts.map((c) => [c.canonical_id, c]));

  const latestRevisionByConcept = new Map<
    string,
    Database["public"]["Tables"]["concept_revisions"]["Row"]
  >();
  if (existingConcepts.length > 0) {
    for (const idChunk of chunkList(existingConcepts.map((c) => c.id))) {
      const { data: revRows, error: revErr } = await client
        .from("concept_revisions")
        .select("*")
        .in("concept_id", idChunk)
        .order("revision_number", { ascending: false });
      if (revErr) {
        throw new Error(`Failed to inspect existing concept revisions: ${revErr.message}`);
      }
      for (const rev of revRows) {
        if (!latestRevisionByConcept.has(rev.concept_id)) {
          latestRevisionByConcept.set(rev.concept_id, rev);
        }
      }
    }
  }

  const existingMemberships = await fetchAllPaginated((from, to) =>
    client
      .from("concept_domain_memberships")
      .select("concept_id, domain_id, membership_type")
      .range(from, to)
  );
  const membershipSet = new Set(existingMemberships.map((m) => `${m.concept_id}|${m.domain_id}`));

  const existingAliases = await fetchAllPaginated((from, to) =>
    client.from("concept_aliases").select("concept_id, normalized_alias").range(from, to)
  );
  const aliasSet = new Set(
    existingAliases.map((a) => `${a.concept_id}|${a.normalized_alias ?? ""}`)
  );

  const resolvedConceptIds = new Map<string, string>();
  for (const c of existingConcepts) {
    resolvedConceptIds.set(c.slug, c.id);
  }

  // 3. Process concepts in strict topological parent-first order
  const failedConceptSlugs = new Set<string>();
  const conceptsInScope = dataset.orderedConcepts.filter((item) =>
    shouldIncludeConcept(item, options)
  );

  for (const item of conceptsInScope) {
    report.concepts.evaluated += 1;
    const { concept } = item;

    if (concept.parentSlug && failedConceptSlugs.has(concept.parentSlug)) {
      report.concepts.rejected += 1;
      failedConceptSlugs.add(concept.slug);
      report.failures.push({
        entityType: "concept",
        slug: concept.slug,
        stage: "parent_dependency",
        reason: `Skipped because parent concept '${concept.parentSlug}' failed or was rejected.`,
        recoveryHint: `Resolve failure on parent '${concept.parentSlug}' and re-run npm run dataset:import.`,
      });
      continue;
    }

    const primaryDomain = domainBySlug.get(item.domainSlug);
    if (!primaryDomain) {
      report.concepts.rejected += 1;
      failedConceptSlugs.add(concept.slug);
      report.failures.push({
        entityType: "concept",
        slug: concept.slug,
        stage: "domain_lookup",
        reason: `Primary domain '${item.domainSlug}' missing in database.`,
        recoveryHint: "Verify migrations seeded all 30 domains.",
      });
      continue;
    }

    const parentId =
      concept.parentSlug !== null ? (resolvedConceptIds.get(concept.parentSlug) ?? null) : null;
    if (concept.parentSlug !== null && !parentId) {
      report.concepts.rejected += 1;
      failedConceptSlugs.add(concept.slug);
      report.failures.push({
        entityType: "concept",
        slug: concept.slug,
        stage: "parent_lookup",
        reason: `Parent slug '${concept.parentSlug}' is not present in database yet (check --domain or --wave filter scope).`,
        recoveryHint: "Import parent domain/wave first or run without narrow filters.",
      });
      continue;
    }

    const bySlug = conceptBySlug.get(concept.slug);
    const byCanon = conceptByCanonicalId.get(concept.canonicalId);

    // Check cross-entity identity collisions (slug belongs to A, canonicalId belongs to B, or admin pre-existing record)
    if (
      (bySlug && bySlug.canonical_id !== concept.canonicalId) ||
      (byCanon && byCanon.slug !== concept.slug)
    ) {
      const blocker = bySlug ?? byCanon;
      if (blocker) {
        report.concepts.conflictPreserved += 1;
        report.conflicts.push({
          entityType: "concept",
          slug: concept.slug,
          existingId: blocker.id,
          reason: `Existing concept identity mismatch (existing slug='${blocker.slug}', canonical_id='${blocker.canonical_id}'). Preserved untouched.`,
        });
      }
      continue;
    }

    const existing = bySlug ?? byCanon ?? null;
    const targetHash = computeConceptPayloadHash(concept);
    const targetChangeSummary = buildDatasetChangeSummary(
      concept.revision.changeSummary,
      targetHash
    );

    if (existing) {
      const latestRev = latestRevisionByConcept.get(existing.id);
      const isDatasetManaged =
        latestRev !== undefined && hasDatasetProvenanceMarker(latestRev.change_summary);

      if (!isDatasetManaged) {
        report.concepts.conflictPreserved += 1;
        report.conflicts.push({
          entityType: "concept",
          slug: concept.slug,
          existingId: existing.id,
          reason:
            "Existing administrator-managed concept or revision detected (missing dataset provenance tag). Preserved without overwriting.",
        });
        resolvedConceptIds.set(concept.slug, existing.id);
        continue;
      }

      const existingHash = extractDatasetHashFromText(latestRev.change_summary);
      const structuralMatches =
        existing.primary_domain_id === primaryDomain.id &&
        existing.parent_concept_id === parentId &&
        existing.name === concept.name &&
        existing.short_description === concept.shortDescription &&
        existing.difficulty === concept.difficulty &&
        existing.estimated_minutes === concept.estimatedMinutes &&
        existing.status === "published" &&
        existing.published_revision_id === latestRev.id;

      if (existingHash === targetHash && structuralMatches) {
        report.concepts.skipped += 1;
      } else if (dryRun) {
        report.concepts.updated += 1;
      } else {
        try {
          if (!structuralMatches) {
            const { error: updErr } = await client
              .from("concepts")
              .update({
                name: concept.name,
                short_description: concept.shortDescription,
                parent_concept_id: parentId,
                primary_domain_id: primaryDomain.id,
                difficulty: concept.difficulty,
                estimated_minutes: concept.estimatedMinutes,
              })
              .eq("id", existing.id);
            if (updErr) throw new Error(updErr.message);
          }

          if (existingHash !== targetHash || existing.status !== "published") {
            const { data: revData, error: revErr } = await client.rpc("create_concept_revision", {
              p_concept_id: existing.id,
              p_title: concept.revision.title,
              p_summary: concept.revision.summary,
              p_body_markdown: concept.revision.bodyMarkdown,
              p_sections: concept.revision.sections,
              p_learning_objectives: concept.revision.learningObjectives,
              p_examples: concept.revision.examples,
              p_difficulty: concept.difficulty,
              p_estimated_minutes: concept.estimatedMinutes,
              p_change_summary: targetChangeSummary,
              p_based_on_revision_id: existing.published_revision_id ?? undefined,
            });
            if (revErr) throw new Error(revErr.message);

            const { error: tr1 } = await client.rpc("transition_revision_status", {
              p_revision_id: revData.id,
              p_target_status: "under_review",
              p_comment: "Dataset validation & automated schema verification passed.",
            });
            if (tr1) throw new Error(tr1.message);

            const { error: tr2 } = await client.rpc("transition_revision_status", {
              p_revision_id: revData.id,
              p_target_status: "verified",
              p_comment: "Curated dataset update verified by authorized importer session.",
            });
            if (tr2) throw new Error(tr2.message);

            const { error: pubErr } = await client.rpc("publish_concept_revision", {
              p_revision_id: revData.id,
              p_comment: "Published via idempotent CyberNexus dataset importer.",
            });
            if (pubErr) throw new Error(pubErr.message);
          }
          report.concepts.updated += 1;
        } catch (error) {
          report.concepts.rejected += 1;
          failedConceptSlugs.add(concept.slug);
          report.failures.push({
            entityType: "concept",
            slug: concept.slug,
            stage: "update_and_publish",
            reason: error instanceof Error ? error.message : "Failed to update concept.",
            recoveryHint: `Inspect concept '${concept.slug}' in /admin and re-run npm run dataset:import.`,
          });
          continue;
        }
      }

      resolvedConceptIds.set(concept.slug, existing.id);
    } else {
      if (dryRun) {
        report.concepts.created += 1;
        resolvedConceptIds.set(concept.slug, `dry-run:${concept.slug}`);
      } else {
        try {
          const { data: createdConcept, error: createErr } = await client
            .from("concepts")
            .insert({
              canonical_id: concept.canonicalId,
              slug: concept.slug,
              name: concept.name,
              short_description: concept.shortDescription,
              parent_concept_id: parentId,
              primary_domain_id: primaryDomain.id,
              difficulty: concept.difficulty,
              estimated_minutes: concept.estimatedMinutes,
              status: "draft",
            })
            .select("*")
            .single();

          if (createErr) throw new Error(createErr.message);

          const { data: revData, error: revErr } = await client.rpc("create_concept_revision", {
            p_concept_id: createdConcept.id,
            p_title: concept.revision.title,
            p_summary: concept.revision.summary,
            p_body_markdown: concept.revision.bodyMarkdown,
            p_sections: concept.revision.sections,
            p_learning_objectives: concept.revision.learningObjectives,
            p_examples: concept.revision.examples,
            p_difficulty: concept.difficulty,
            p_estimated_minutes: concept.estimatedMinutes,
            p_change_summary: targetChangeSummary,
          });
          if (revErr) throw new Error(revErr.message);

          const { error: tr1 } = await client.rpc("transition_revision_status", {
            p_revision_id: revData.id,
            p_target_status: "under_review",
            p_comment: "Dataset validation & automated schema verification passed.",
          });
          if (tr1) throw new Error(tr1.message);

          const { error: tr2 } = await client.rpc("transition_revision_status", {
            p_revision_id: revData.id,
            p_target_status: "verified",
            p_comment: "Curated dataset content verified by authorized administrator importer.",
          });
          if (tr2) throw new Error(tr2.message);

          const { error: pubErr } = await client.rpc("publish_concept_revision", {
            p_revision_id: revData.id,
            p_comment: "Published via CyberNexus dataset importer.",
          });
          if (pubErr) throw new Error(pubErr.message);

          resolvedConceptIds.set(concept.slug, createdConcept.id);
          report.concepts.created += 1;
        } catch (error) {
          report.concepts.rejected += 1;
          failedConceptSlugs.add(concept.slug);
          report.failures.push({
            entityType: "concept",
            slug: concept.slug,
            stage: "create_and_publish",
            reason: error instanceof Error ? error.message : "Failed to create/publish concept.",
            recoveryHint: `Resolve failure on '${concept.slug}' (if draft exists without published_revision, importer updates cleanly on retry).`,
          });
          continue;
        }
      }
    }

    // Additive secondary domain memberships & aliases
    const targetConceptId = resolvedConceptIds.get(concept.slug);
    if (targetConceptId) {
      membershipSet.add(`${targetConceptId}|${primaryDomain.id}`);
      for (const secSlug of concept.secondaryDomainSlugs) {
        const secDom = domainBySlug.get(secSlug);
        if (!secDom) continue;
        const memKey = `${targetConceptId}|${secDom.id}`;
        if (membershipSet.has(memKey)) {
          report.memberships.skipped += 1;
        } else if (dryRun) {
          report.memberships.inserted += 1;
        } else {
          const { error: memErr } = await client.from("concept_domain_memberships").insert({
            concept_id: targetConceptId,
            domain_id: secDom.id,
            membership_type: "secondary",
          });
          if (memErr) {
            report.failures.push({
              entityType: "concept",
              slug: concept.slug,
              stage: "secondary_membership",
              reason: memErr.message,
              recoveryHint: `Re-run importer after resolving secondary domain '${secSlug}'.`,
            });
          } else {
            membershipSet.add(memKey);
            report.memberships.inserted += 1;
          }
        }
      }

      for (const aliasObj of concept.aliases) {
        const normAlias = aliasObj.alias.trim().toLowerCase();
        const alKey = `${targetConceptId}|${normAlias}`;
        if (aliasSet.has(alKey)) {
          report.aliases.skipped += 1;
        } else if (dryRun) {
          report.aliases.inserted += 1;
        } else {
          const { error: alErr } = await client.from("concept_aliases").insert({
            concept_id: targetConceptId,
            alias: aliasObj.alias.trim(),
            alias_type: aliasObj.aliasType,
          });
          if (alErr) {
            report.failures.push({
              entityType: "concept",
              slug: concept.slug,
              stage: "concept_alias",
              reason: alErr.message,
              recoveryHint: `Check alias '${aliasObj.alias}' uniqueness on '${concept.slug}'.`,
            });
          } else {
            aliasSet.add(alKey);
            report.aliases.inserted += 1;
          }
        }
      }
    }
  }

  // 4. Sync typed concept_relationships additively
  const existingRelationships = await fetchAllPaginated((from, to) =>
    client
      .from("concept_relationships")
      .select("source_concept_id, target_concept_id, relationship_type")
      .range(from, to)
  );
  const relSet = new Set(
    existingRelationships.map(
      (r) => `${r.source_concept_id}|${r.target_concept_id}|${r.relationship_type}`
    )
  );

  for (const relItem of dataset.relationships) {
    const { relationship } = relItem;
    if (options.wave && relationship.wave && relationship.wave !== options.wave) continue;

    const sourceId = resolvedConceptIds.get(relationship.sourceSlug);
    const targetId = resolvedConceptIds.get(relationship.targetSlug);
    if (!sourceId || !targetId) continue;

    report.relationships.evaluated += 1;
    const key = `${sourceId}|${targetId}|${relationship.relationshipType}`;
    if (relSet.has(key)) {
      report.relationships.skipped += 1;
      continue;
    }

    if (dryRun) {
      report.relationships.created += 1;
      continue;
    }

    const { error: relErr } = await client.from("concept_relationships").insert({
      source_concept_id: sourceId,
      target_concept_id: targetId,
      relationship_type: relationship.relationshipType,
      description: relationship.description,
    });
    if (relErr) {
      report.relationships.rejected += 1;
      report.failures.push({
        entityType: "relationship",
        slug: `${relationship.sourceSlug}->${relationship.targetSlug}`,
        stage: "insert_relationship",
        reason: relErr.message,
        recoveryHint: "Check relationship endpoints and DAG constraint before retrying.",
      });
    } else {
      relSet.add(key);
      report.relationships.created += 1;
    }
  }

  // 5. Sync resources, immutable revisions, verification workflow & concept_resources
  const existingResources = await fetchAllPaginated((from, to) =>
    client.from("resources").select("*").order("created_at", { ascending: true }).range(from, to)
  );
  const resourceBySlug = new Map(existingResources.map((r) => [r.slug, r]));
  const resourceByCanonicalUrl = new Map(existingResources.map((r) => [r.canonical_url, r]));
  const resourceByDoi = new Map(
    existingResources
      .filter((r): r is typeof r & { normalized_doi: string } => Boolean(r.normalized_doi))
      .map((r) => [r.normalized_doi, r])
  );
  const resourceByIsbn = new Map(
    existingResources
      .filter((r): r is typeof r & { normalized_isbn: string } => Boolean(r.normalized_isbn))
      .map((r) => [r.normalized_isbn, r])
  );
  const resourceByRepo = new Map(
    existingResources
      .filter((r): r is typeof r & { normalized_repo_key: string } =>
        Boolean(r.normalized_repo_key)
      )
      .map((r) => [r.normalized_repo_key, r])
  );

  const latestResRevMap = new Map<string, string>();
  const latestResVerifyNoteMap = new Map<string, string>();
  if (existingResources.length > 0) {
    for (const idChunk of chunkList(existingResources.map((r) => r.id))) {
      const [{ data: revRows }, { data: verRows }] = await Promise.all([
        client
          .from("resource_revisions")
          .select("resource_id, change_summary")
          .in("resource_id", idChunk)
          .order("revision_number", { ascending: false }),
        client
          .from("resource_verifications")
          .select("resource_id, verification_notes")
          .in("resource_id", idChunk)
          .order("checked_at", { ascending: false }),
      ]);
      for (const r of revRows ?? []) {
        if (!latestResRevMap.has(r.resource_id)) {
          latestResRevMap.set(r.resource_id, r.change_summary);
        }
      }
      for (const v of verRows ?? []) {
        if (!latestResVerifyNoteMap.has(v.resource_id)) {
          latestResVerifyNoteMap.set(v.resource_id, v.verification_notes);
        }
      }
    }
  }

  const existingConceptResources = await fetchAllPaginated((from, to) =>
    client
      .from("concept_resources")
      .select("concept_id, resource_id, association_type, relevance_description, display_order")
      .range(from, to)
  );
  const crMap = new Map(
    existingConceptResources.map((cr) => [`${cr.concept_id}|${cr.resource_id}`, cr])
  );

  for (const resItem of dataset.resources) {
    if (!shouldIncludeResource(resItem, options)) continue;

    const { resource, ledgerEntry } = resItem;
    const validConceptLinks = resource.conceptLinks.filter((l) =>
      resolvedConceptIds.has(l.conceptSlug)
    );
    if (options.domainSlug && validConceptLinks.length === 0) {
      continue;
    }

    report.resources.evaluated += 1;

    const matchCandidates = [
      resourceBySlug.get(resource.slug),
      resourceByCanonicalUrl.get(resItem.canonicalUrl),
      resItem.normalizedDoi ? resourceByDoi.get(resItem.normalizedDoi) : undefined,
      resItem.normalizedIsbn ? resourceByIsbn.get(resItem.normalizedIsbn) : undefined,
      resItem.normalizedRepoKey ? resourceByRepo.get(resItem.normalizedRepoKey) : undefined,
    ].filter((x): x is NonNullable<typeof x> => Boolean(x));

    const uniqueMatches = new Map(matchCandidates.map((m) => [m.id, m]));
    const firstMatch = matchCandidates[0] ?? null;

    if (
      uniqueMatches.size > 1 ||
      (firstMatch && firstMatch.slug !== resource.slug) ||
      (firstMatch && firstMatch.canonical_url !== resItem.canonicalUrl)
    ) {
      if (firstMatch) {
        report.resources.conflictPreserved += 1;
        report.conflicts.push({
          entityType: "resource",
          slug: resource.slug,
          existingId: firstMatch.id,
          reason: `Existing resource duplicate/identity collision with '${firstMatch.slug}' (${firstMatch.canonical_url}). Preserved untouched.`,
        });
      }
      continue;
    }

    const resHash = computeResourcePayloadHash(resource);
    let activeResourceId: string | null = firstMatch?.id ?? null;

    if (firstMatch) {
      const latestNote =
        latestResVerifyNoteMap.get(firstMatch.id) ?? firstMatch.last_verification_notes;
      const latestRevSummary = latestResRevMap.get(firstMatch.id) ?? "";
      const hasVerifyMarker = hasDatasetProvenanceMarker(latestNote);
      const hasRevMarker =
        latestRevSummary === "Initial resource creation" ||
        hasDatasetProvenanceMarker(latestRevSummary);
      const isDatasetManaged = hasVerifyMarker && hasRevMarker;

      if (!isDatasetManaged) {
        report.resources.conflictPreserved += 1;
        report.conflicts.push({
          entityType: "resource",
          slug: resource.slug,
          existingId: firstMatch.id,
          reason:
            "Existing administrator-managed resource or manual verification detected. Preserved without overwriting.",
        });
        continue;
      }

      const existingResHash =
        extractDatasetHashFromText(latestRevSummary) ?? extractDatasetHashFromText(latestNote);
      const desiredStatus = ledgerEntry?.targetStatus ?? "unverified";
      const statusAlreadySynced =
        firstMatch.status === desiredStatus ||
        (desiredStatus === "unverified" && firstMatch.status === "unverified");

      if (existingResHash === resHash && statusAlreadySynced) {
        report.resources.skipped += 1;
      } else if (dryRun) {
        report.resources.updated += 1;
      } else {
        try {
          if (existingResHash !== resHash) {
            const { error: updErr } = await client.rpc("update_resource_metadata", {
              p_resource_id: firstMatch.id,
              p_slug: resource.slug,
              p_url: resource.url,
              p_resource_type_key: resource.resourceTypeKey,
              p_title: resource.title,
              p_description: resource.description,
              p_publisher: resource.publisher ?? undefined,
              p_author: resource.author ?? undefined,
              p_difficulty: resource.difficulty ?? undefined,
              p_access_type: resource.accessType,
              p_language: resource.language,
              p_estimated_minutes: resource.estimatedMinutes ?? undefined,
              p_publication_date: resource.publicationDate ?? undefined,
              p_source_updated_at: resource.sourceUpdatedAt ?? undefined,
              p_license: resource.license ?? undefined,
              p_thumbnail_url: resource.thumbnailUrl ?? undefined,
              p_type_metadata:
                resItem.cleanedTypeMetadata as Database["public"]["Functions"]["update_resource_metadata"]["Args"]["p_type_metadata"],
              p_change_summary: buildDatasetChangeSummary(
                "Updated curated resource metadata",
                resHash
              ),
            });
            if (updErr) throw new Error(updErr.message);
          }

          if (
            !statusAlreadySynced &&
            ledgerEntry &&
            (ledgerEntry.targetStatus === "verified" || ledgerEntry.targetStatus === "needs_review")
          ) {
            const { error: verErr } = await client.rpc("verify_resource", {
              p_resource_id: firstMatch.id,
              p_target_status: ledgerEntry.targetStatus,
              p_verification_method: ledgerEntry.verificationMethod,
              p_verification_notes: buildDatasetChangeSummary(
                ledgerEntry.verificationNotes,
                resHash
              ),
              p_http_status: ledgerEntry.httpStatus ?? undefined,
              p_check_outcome: ledgerEntry.checkOutcome,
              p_next_review_at: ledgerEntry.nextReviewAt
                ? `${ledgerEntry.nextReviewAt}T00:00:00Z`
                : undefined,
            });
            if (verErr) throw new Error(verErr.message);
          }
          report.resources.updated += 1;
        } catch (error) {
          report.resources.rejected += 1;
          report.failures.push({
            entityType: "resource",
            slug: resource.slug,
            stage: "update_or_verify",
            reason: error instanceof Error ? error.message : "Failed to update resource.",
            recoveryHint: `Inspect resource '${resource.slug}' in /admin and re-run npm run dataset:import.`,
          });
          continue;
        }
      }
    } else {
      if (dryRun) {
        report.resources.created += 1;
        if (ledgerEntry?.targetStatus === "verified") report.resources.verified += 1;
        else if (ledgerEntry?.targetStatus === "needs_review") report.resources.needsReview += 1;
        else report.resources.unverified += 1;
        activeResourceId = `dry-run:${resource.slug}`;
      } else {
        try {
          const { data: dupMatches, error: dupErr } = await client.rpc(
            "find_resource_duplicate_candidates",
            {
              p_url: resource.url,
              p_title: resource.title,
              p_doi: resItem.normalizedDoi ?? undefined,
              p_isbn: resItem.normalizedIsbn ?? undefined,
              p_repo_host:
                typeof resItem.cleanedTypeMetadata.host === "string"
                  ? resItem.cleanedTypeMetadata.host
                  : undefined,
              p_repo_owner:
                typeof resItem.cleanedTypeMetadata.owner === "string"
                  ? resItem.cleanedTypeMetadata.owner
                  : undefined,
              p_repo_name:
                typeof resItem.cleanedTypeMetadata.repository_name === "string"
                  ? resItem.cleanedTypeMetadata.repository_name
                  : undefined,
            }
          );
          if (dupErr) throw new Error(dupErr.message);

          const strictDup = dupMatches.find(
            (m) =>
              m.match_reason === "same_canonical_url" ||
              m.match_reason === "same_doi" ||
              m.match_reason === "same_isbn" ||
              m.match_reason === "same_repo"
          );
          if (strictDup) {
            report.resources.conflictPreserved += 1;
            report.conflicts.push({
              entityType: "resource",
              slug: resource.slug,
              existingId: strictDup.resource_id,
              reason: `DB duplicate check matched existing '${strictDup.slug}' (${strictDup.match_reason}). Preserved untouched.`,
            });
            continue;
          }

          const { data: createdRes, error: createErr } = await client.rpc("create_resource", {
            p_slug: resource.slug,
            p_url: resource.url,
            p_resource_type_key: resource.resourceTypeKey,
            p_title: resource.title,
            p_description: resource.description,
            p_publisher: resource.publisher ?? undefined,
            p_author: resource.author ?? undefined,
            p_difficulty: resource.difficulty ?? undefined,
            p_access_type: resource.accessType,
            p_language: resource.language,
            p_estimated_minutes: resource.estimatedMinutes ?? undefined,
            p_publication_date: resource.publicationDate ?? undefined,
            p_source_updated_at: resource.sourceUpdatedAt ?? undefined,
            p_license: resource.license ?? undefined,
            p_thumbnail_url: resource.thumbnailUrl ?? undefined,
            p_type_metadata:
              resItem.cleanedTypeMetadata as Database["public"]["Functions"]["create_resource"]["Args"]["p_type_metadata"],
            p_concept_ids: validConceptLinks
              .map((l) => resolvedConceptIds.get(l.conceptSlug))
              .filter((id): id is string => Boolean(id)),
          });
          if (createErr) throw new Error(createErr.message);

          activeResourceId = createdRes.id;
          report.resources.created += 1;

          if (ledgerEntry?.targetStatus === "verified") {
            const { error: verErr } = await client.rpc("verify_resource", {
              p_resource_id: createdRes.id,
              p_target_status: "verified",
              p_verification_method: ledgerEntry.verificationMethod,
              p_verification_notes: buildDatasetChangeSummary(
                ledgerEntry.verificationNotes,
                resHash
              ),
              p_http_status: ledgerEntry.httpStatus ?? undefined,
              p_check_outcome: ledgerEntry.checkOutcome,
              p_next_review_at: ledgerEntry.nextReviewAt
                ? `${ledgerEntry.nextReviewAt}T00:00:00Z`
                : undefined,
            });
            if (verErr) throw new Error(verErr.message);
            report.resources.verified += 1;
          } else {
            const noteText = ledgerEntry
              ? ledgerEntry.verificationNotes
              : "Awaiting administrator and live reachability verification before publishing.";
            const { error: revQueueErr } = await client.rpc("verify_resource", {
              p_resource_id: createdRes.id,
              p_target_status: "needs_review",
              p_verification_method: ledgerEntry?.verificationMethod ?? "manual_admin_review",
              p_verification_notes: buildDatasetChangeSummary(noteText, resHash),
              p_http_status: ledgerEntry?.httpStatus ?? undefined,
              p_check_outcome: ledgerEntry?.checkOutcome ?? "manual",
              p_next_review_at: ledgerEntry?.nextReviewAt
                ? `${ledgerEntry.nextReviewAt}T00:00:00Z`
                : undefined,
            });
            if (revQueueErr) throw new Error(revQueueErr.message);
            report.resources.needsReview += 1;
          }
        } catch (error) {
          report.resources.rejected += 1;
          report.failures.push({
            entityType: "resource",
            slug: resource.slug,
            stage: "create_and_verify",
            reason: error instanceof Error ? error.message : "Failed to create/verify resource.",
            recoveryHint: `Inspect resource '${resource.slug}' in /admin and re-run npm run dataset:import.`,
          });
          continue;
        }
      }
    }

    // Sync rich concept_resources metadata (association_type, relevance_description, display_order)
    if (activeResourceId) {
      for (const link of validConceptLinks) {
        const conceptId = resolvedConceptIds.get(link.conceptSlug);
        if (!conceptId) continue;
        const crKey = `${conceptId}|${activeResourceId}`;
        const prevCr = crMap.get(crKey);
        if (
          prevCr &&
          prevCr.association_type === link.associationType &&
          prevCr.relevance_description === link.relevanceDescription &&
          prevCr.display_order === link.displayOrder
        ) {
          report.conceptResources.skipped += 1;
          continue;
        }
        if (dryRun) {
          report.conceptResources.upserted += 1;
          continue;
        }
        const { error: crErr } = await client.from("concept_resources").upsert(
          {
            concept_id: conceptId,
            resource_id: activeResourceId,
            association_type: link.associationType,
            relevance_description: link.relevanceDescription,
            display_order: link.displayOrder,
            created_by: userId,
          },
          { onConflict: "concept_id,resource_id" }
        );
        if (crErr) {
          report.conceptResources.rejected += 1;
          report.failures.push({
            entityType: "concept_resource",
            slug: `${link.conceptSlug}<->${resource.slug}`,
            stage: "upsert_association",
            reason: crErr.message,
            recoveryHint: "Re-run importer after checking concept/resource association.",
          });
        } else {
          crMap.set(crKey, {
            concept_id: conceptId,
            resource_id: activeResourceId,
            association_type: link.associationType,
            relevance_description: link.relevanceDescription,
            display_order: link.displayOrder,
          });
          report.conceptResources.upserted += 1;
        }
      }
    }
  }

  // 6. Trigger unified search index refresh when live mutations occurred
  if (
    !dryRun &&
    (report.concepts.created > 0 ||
      report.concepts.updated > 0 ||
      report.resources.created > 0 ||
      report.resources.updated > 0 ||
      report.aliases.inserted > 0 ||
      report.memberships.inserted > 0)
  ) {
    const { error: rebuildErr } = await client.rpc("rebuild_search_documents");
    if (rebuildErr) {
      report.failures.push({
        entityType: "search_index",
        slug: "search_documents",
        stage: "rebuild_search_documents",
        reason: rebuildErr.message,
        recoveryHint: "Run rebuild_search_documents() from /admin -> Search Index tab.",
      });
    }
  }

  return report;
}
