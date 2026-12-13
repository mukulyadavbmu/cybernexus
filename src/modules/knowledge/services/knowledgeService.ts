import type { TablesUpdate } from "@/lib/supabase/database.types";
import {
  getSupabaseClient,
  requireSupabaseClient,
  type AliasType,
  type ConceptAliasRow,
  type ConceptRelationshipRow,
  type ConceptRevisionRow,
  type ConceptRow,
  type DomainRow,
  type MembershipType,
  type TypedSupabaseClient,
} from "@/lib/supabase";
import {
  aliasInputSchema,
  conceptInputSchema,
  domainInputSchema,
  relationshipInputSchema,
  type AliasInput,
  type ConceptInput,
  type DomainInput,
  type RelationshipInput,
} from "@/modules/knowledge/schemas/knowledge.schemas";
import type {
  AdminConceptDetail,
  AdminConceptListFilter,
  ConceptAncestorNode,
  ConceptDetailData,
  ConceptDomainEntry,
  ConceptRelationshipEntry,
  ConceptTreeNode,
  OverviewMetrics,
  PaginatedConceptsResult,
  ResolvedAliasMatch,
} from "@/modules/knowledge/types/knowledge.types";

const POSTGREST_SAFE_BATCH_SIZE = 500;
const POSTGREST_IN_CHUNK_SIZE = 100;
const MAX_ADMIN_PAGE_SIZE = 100;

function chunkItems<T>(items: readonly T[], size: number = POSTGREST_IN_CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchAllBatchedRows<T>(
  fetchBatch: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const collected: T[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await fetchBatch(offset, offset + POSTGREST_SAFE_BATCH_SIZE - 1);
    if (error) {
      throw mapKnowledgeError(error.message, "Failed to load paginated knowledge records.");
    }
    const batch = data ?? [];
    collected.push(...batch);
    if (batch.length < POSTGREST_SAFE_BATCH_SIZE) {
      break;
    }
    offset += POSTGREST_SAFE_BATCH_SIZE;
  }
  return collected;
}

function escapePostgrestLike(input: string): string {
  return input.replace(/[%_\\,()]/g, "");
}

function mapKnowledgeError(message: string, fallback: string): Error {
  const lower = message.toLowerCase();
  if (lower.includes("hierarchy cycle")) {
    return new Error("Cannot set parent: this would create a cycle in the concept hierarchy.");
  }
  if (lower.includes("cycle detected")) {
    return new Error(
      "Cannot create relationship: this would introduce a prerequisite/dependency cycle."
    );
  }
  if (lower.includes("duplicate key")) {
    return new Error(
      "A record with this slug, canonical ID, alias, or relationship already exists."
    );
  }
  if (lower.includes("primary domain membership")) {
    return new Error(
      "Primary domain membership cannot be removed directly; change the primary domain instead."
    );
  }
  return new Error(message || fallback);
}

/**
 * Builds an arbitrary-depth recursive concept tree from a flat concept list.
 * Any concept whose parent is absent from the input slice is promoted as a root node.
 */
export function buildConceptTree(
  concepts: readonly ConceptRow[],
  membershipTypes?: ReadonlyMap<string, MembershipType>
): ConceptTreeNode[] {
  const byId = new Map<string, ConceptRow>();
  const childrenMap = new Map<string, ConceptRow[]>();

  for (const concept of concepts) {
    byId.set(concept.id, concept);
  }

  const roots: ConceptRow[] = [];
  for (const concept of concepts) {
    if (concept.parent_concept_id && byId.has(concept.parent_concept_id)) {
      const siblings = childrenMap.get(concept.parent_concept_id) ?? [];
      siblings.push(concept);
      childrenMap.set(concept.parent_concept_id, siblings);
    } else {
      roots.push(concept);
    }
  }

  const sortByName = (a: ConceptRow, b: ConceptRow) => a.name.localeCompare(b.name);
  roots.sort(sortByName);
  for (const list of childrenMap.values()) {
    list.sort(sortByName);
  }

  const visited = new Set<string>();

  const toNode = (concept: ConceptRow, depth: number): ConceptTreeNode => {
    visited.add(concept.id);
    const childRows = childrenMap.get(concept.id) ?? [];
    const childNodes: ConceptTreeNode[] = [];
    for (const child of childRows) {
      if (!visited.has(child.id)) {
        childNodes.push(toNode(child, depth + 1));
      }
    }
    return {
      concept,
      membershipType: membershipTypes?.get(concept.id) ?? null,
      children: childNodes,
      depth,
    };
  };

  return roots.map((root) => toNode(root, 0));
}

export interface KnowledgeService {
  listPublishedDomains: () => Promise<DomainRow[]>;
  getDomainBySlug: (slug: string) => Promise<DomainRow | null>;
  listConceptsForDomain: (
    domainId: string
  ) => Promise<{ tree: ConceptTreeNode[]; totalCount: number }>;
  getConceptDetailBySlug: (slug: string) => Promise<ConceptDetailData | null>;
  resolveConceptsByAlias: (aliasQuery: string) => Promise<ResolvedAliasMatch[]>;

  listAllDomains: () => Promise<DomainRow[]>;
  createDomain: (input: DomainInput) => Promise<DomainRow>;
  updateDomain: (domainId: string, input: Partial<DomainInput>) => Promise<DomainRow>;

  listAllConcepts: () => Promise<ConceptRow[]>;
  listAdminConceptsPaginated: (filter?: AdminConceptListFilter) => Promise<PaginatedConceptsResult>;
  getOverviewMetrics: () => Promise<OverviewMetrics>;
  getAdminConceptDetail: (conceptId: string) => Promise<AdminConceptDetail | null>;
  createConcept: (input: ConceptInput) => Promise<ConceptRow>;
  updateConcept: (conceptId: string, input: Partial<ConceptInput>) => Promise<ConceptRow>;

  addDomainMembership: (conceptId: string, domainId: string) => Promise<void>;
  removeDomainMembership: (conceptId: string, domainId: string) => Promise<void>;
  addConceptAlias: (input: AliasInput) => Promise<ConceptAliasRow>;
  removeConceptAlias: (aliasId: string) => Promise<void>;
  addConceptRelationship: (input: RelationshipInput) => Promise<ConceptRelationshipRow>;
  removeConceptRelationship: (relationshipId: string) => Promise<void>;
}

export function createKnowledgeService(
  getClient: () => TypedSupabaseClient | null = getSupabaseClient
): KnowledgeService {
  const requireClient = (): TypedSupabaseClient => {
    const client = getClient();
    return client ?? requireSupabaseClient();
  };

  return {
    async listPublishedDomains(): Promise<DomainRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("domains")
        .select("*")
        .eq("status", "published")
        .order("display_order", { ascending: true })
        .order("name", { ascending: true });

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to load domains.");
      }
      return data;
    },

    async getDomainBySlug(slug: string): Promise<DomainRow | null> {
      const client = requireClient();
      const { data, error } = await client
        .from("domains")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to load domain.");
      }
      return data;
    },

    async listConceptsForDomain(
      domainId: string
    ): Promise<{ tree: ConceptTreeNode[]; totalCount: number }> {
      const client = requireClient();
      const memberships = await fetchAllBatchedRows((from, to) =>
        client
          .from("concept_domain_memberships")
          .select("concept_id, membership_type")
          .eq("domain_id", domainId)
          .order("concept_id", { ascending: true })
          .range(from, to)
      );

      if (memberships.length === 0) {
        return { tree: [], totalCount: 0 };
      }

      const membershipMap = new Map<string, MembershipType>();
      const conceptIds: string[] = [];
      for (const row of memberships) {
        if (!membershipMap.has(row.concept_id)) {
          conceptIds.push(row.concept_id);
        }
        membershipMap.set(
          row.concept_id,
          row.membership_type === "primary" ? "primary" : "secondary"
        );
      }

      const conceptChunks = await Promise.all(
        chunkItems(conceptIds, POSTGREST_IN_CHUNK_SIZE).map(async (idChunk) => {
          const { data, error } = await client
            .from("concepts")
            .select("*")
            .in("id", idChunk)
            .eq("status", "published")
            .not("published_revision_id", "is", null);

          if (error) {
            throw mapKnowledgeError(error.message, "Failed to load concepts.");
          }
          return data;
        })
      );

      const concepts = conceptChunks.flat().sort((a, b) => a.name.localeCompare(b.name));

      return {
        tree: buildConceptTree(concepts, membershipMap),
        totalCount: concepts.length,
      };
    },

    async getConceptDetailBySlug(slug: string): Promise<ConceptDetailData | null> {
      const client = requireClient();
      const { data: concept, error: conceptError } = await client
        .from("concepts")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .not("published_revision_id", "is", null)
        .maybeSingle();

      if (conceptError) {
        throw mapKnowledgeError(conceptError.message, "Failed to load concept.");
      }
      if (!concept) {
        return null;
      }

      const [
        revisionRes,
        ancestorsRes,
        childrenRes,
        membershipsRes,
        aliasesRes,
        outgoingRes,
        incomingRes,
      ] = await Promise.all([
        concept.published_revision_id
          ? client
              .from("concept_revisions")
              .select("*")
              .eq("id", concept.published_revision_id)
              .eq("status", "published")
              .maybeSingle()
          : Promise.resolve({ data: null as ConceptRevisionRow | null, error: null }),
        client.rpc("get_concept_ancestors", { p_concept_id: concept.id }),
        client
          .from("concepts")
          .select("*")
          .eq("parent_concept_id", concept.id)
          .eq("status", "published")
          .not("published_revision_id", "is", null)
          .order("name", { ascending: true }),
        client
          .from("concept_domain_memberships")
          .select("membership_type, domains(*)")
          .eq("concept_id", concept.id),
        client
          .from("concept_aliases")
          .select("*")
          .eq("concept_id", concept.id)
          .order("alias", { ascending: true }),
        client
          .from("concept_relationships")
          .select("*")
          .eq("source_concept_id", concept.id)
          .order("relationship_type", { ascending: true }),
        client
          .from("concept_relationships")
          .select("*")
          .eq("target_concept_id", concept.id)
          .order("relationship_type", { ascending: true }),
      ]);

      if (revisionRes.error) {
        throw mapKnowledgeError(revisionRes.error.message, "Failed to load concept revision.");
      }

      const domains: ConceptDomainEntry[] = [];
      if (membershipsRes.data) {
        for (const item of membershipsRes.data) {
          domains.push({
            domain: item.domains,
            membershipType: item.membership_type === "primary" ? "primary" : "secondary",
          });
        }
      }

      const relatedIds = new Set<string>();
      for (const rel of outgoingRes.data ?? []) {
        relatedIds.add(rel.target_concept_id);
      }
      for (const rel of incomingRes.data ?? []) {
        relatedIds.add(rel.source_concept_id);
      }

      const relatedConceptMap = new Map<
        string,
        Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">
      >();

      if (relatedIds.size > 0) {
        const relatedChunks = await Promise.all(
          chunkItems([...relatedIds], POSTGREST_IN_CHUNK_SIZE).map(async (idChunk) => {
            const { data: relatedRows } = await client
              .from("concepts")
              .select("id, slug, name, short_description, status")
              .in("id", idChunk)
              .eq("status", "published");
            return relatedRows ?? [];
          })
        );

        for (const row of relatedChunks.flat()) {
          relatedConceptMap.set(row.id, row);
        }
      }

      const relationships: ConceptRelationshipEntry[] = [];
      for (const rel of outgoingRes.data ?? []) {
        const target = relatedConceptMap.get(rel.target_concept_id);
        if (target) {
          relationships.push({
            relationship: rel,
            relatedConcept: target,
            direction: "outgoing",
          });
        }
      }
      for (const rel of incomingRes.data ?? []) {
        const source = relatedConceptMap.get(rel.source_concept_id);
        if (source) {
          relationships.push({
            relationship: rel,
            relatedConcept: source,
            direction: "incoming",
          });
        }
      }

      const ancestors: ConceptAncestorNode[] = (ancestorsRes.data ?? []).map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        parent_concept_id: row.parent_concept_id,
        status: row.status,
        depth: row.depth,
      }));

      return {
        concept,
        publishedRevision: revisionRes.data,
        ancestors,
        children: childrenRes.data ?? [],
        domains,
        aliases: aliasesRes.data ?? [],
        relationships,
      };
    },

    async resolveConceptsByAlias(aliasQuery: string): Promise<ResolvedAliasMatch[]> {
      const trimmed = aliasQuery.trim();
      if (!trimmed) {
        return [];
      }
      const client = requireClient();
      const { data, error } = await client.rpc("resolve_concept_by_alias", {
        p_alias: trimmed,
      });

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to resolve alias.");
      }

      return data.map((row) => ({
        concept_id: row.concept_id,
        slug: row.slug,
        name: row.name,
        alias: row.alias,
        alias_type: row.alias_type as AliasType,
      }));
    },

    async listAllDomains(): Promise<DomainRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("domains")
        .select("*")
        .order("display_order", { ascending: true })
        .order("name", { ascending: true });

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to load domains.");
      }
      return data;
    },

    async createDomain(input: DomainInput): Promise<DomainRow> {
      const parsed = domainInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client
        .from("domains")
        .insert({
          name: parsed.name,
          slug: parsed.slug,
          description: parsed.description,
          icon: parsed.icon,
          display_order: parsed.displayOrder,
          status: parsed.status,
        })
        .select("*")
        .single();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to create domain.");
      }
      return data;
    },

    async updateDomain(domainId: string, input: Partial<DomainInput>): Promise<DomainRow> {
      const client = requireClient();
      const payload: TablesUpdate<"domains"> = {};
      if (input.name !== undefined) payload.name = input.name.trim();
      if (input.slug !== undefined) payload.slug = input.slug.trim();
      if (input.description !== undefined) payload.description = input.description.trim();
      if (input.icon !== undefined) payload.icon = input.icon;
      if (input.displayOrder !== undefined) payload.display_order = input.displayOrder;
      if (input.status !== undefined) payload.status = input.status;

      const { data, error } = await client
        .from("domains")
        .update(payload)
        .eq("id", domainId)
        .select("*")
        .single();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to update domain.");
      }
      return data;
    },

    async listAllConcepts(): Promise<ConceptRow[]> {
      const client = requireClient();
      return fetchAllBatchedRows((from, to) =>
        client
          .from("concepts")
          .select("*")
          .order("name", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to)
      );
    },

    async listAdminConceptsPaginated(
      filter: AdminConceptListFilter = {}
    ): Promise<PaginatedConceptsResult> {
      const client = requireClient();
      const page = Math.max(1, Math.floor(filter.page ?? 1));
      const pageSize = Math.min(
        MAX_ADMIN_PAGE_SIZE,
        Math.max(1, Math.floor(filter.pageSize ?? 25))
      );
      const offset = (page - 1) * pageSize;

      let query = client.from("concepts").select("*", { count: "exact" });

      if (filter.domainId) {
        query = query.eq("primary_domain_id", filter.domainId);
      }
      if (filter.status) {
        query = query.eq("status", filter.status);
      }
      const trimmedSearch = filter.search ? escapePostgrestLike(filter.search.trim()) : "";
      if (trimmedSearch.length > 0) {
        query = query.or(
          `name.ilike.%${trimmedSearch}%,slug.ilike.%${trimmedSearch}%,canonical_id.ilike.%${trimmedSearch}%`
        );
      }

      const { data, count, error } = await query
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to load concepts.");
      }

      const totalCount = count ?? data.length;
      return {
        items: data,
        totalCount,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      };
    },

    async getOverviewMetrics(): Promise<OverviewMetrics> {
      const client = requireClient();
      const [domainsCountRes, conceptsCountRes, resourcesCountRes, featuredRes] = await Promise.all(
        [
          client
            .from("domains")
            .select("id", { count: "exact", head: true })
            .eq("status", "published"),
          client
            .from("concepts")
            .select("id", { count: "exact", head: true })
            .eq("status", "published")
            .not("published_revision_id", "is", null),
          client
            .from("resources")
            .select("id", { count: "exact", head: true })
            .eq("status", "verified"),
          client
            .from("domains")
            .select("*")
            .eq("status", "published")
            .order("display_order", { ascending: true })
            .limit(6),
        ]
      );

      if (domainsCountRes.error) {
        throw mapKnowledgeError(domainsCountRes.error.message, "Failed to load domain metrics.");
      }
      if (conceptsCountRes.error) {
        throw mapKnowledgeError(conceptsCountRes.error.message, "Failed to load concept metrics.");
      }
      if (resourcesCountRes.error) {
        throw mapKnowledgeError(
          resourcesCountRes.error.message,
          "Failed to load resource metrics."
        );
      }

      return {
        publishedDomains: domainsCountRes.count ?? 0,
        publishedConcepts: conceptsCountRes.count ?? 0,
        verifiedResources: resourcesCountRes.count ?? 0,
        featuredDomains: featuredRes.data ?? [],
      };
    },

    async getAdminConceptDetail(conceptId: string): Promise<AdminConceptDetail | null> {
      const client = requireClient();
      const { data: concept, error: conceptError } = await client
        .from("concepts")
        .select("*")
        .eq("id", conceptId)
        .maybeSingle();

      if (conceptError) {
        throw mapKnowledgeError(conceptError.message, "Failed to load concept.");
      }
      if (!concept) {
        return null;
      }

      const [membershipsRes, aliasesRes, outgoingRes, incomingRes] = await Promise.all([
        client
          .from("concept_domain_memberships")
          .select("*")
          .eq("concept_id", conceptId)
          .order("membership_type", { ascending: true }),
        client
          .from("concept_aliases")
          .select("*")
          .eq("concept_id", conceptId)
          .order("alias", { ascending: true }),
        client
          .from("concept_relationships")
          .select("*")
          .eq("source_concept_id", conceptId)
          .order("relationship_type", { ascending: true }),
        client
          .from("concept_relationships")
          .select("*")
          .eq("target_concept_id", conceptId)
          .order("relationship_type", { ascending: true }),
      ]);

      const relatedIds = [
        ...new Set([
          ...(outgoingRes.data ?? []).map((rel) => rel.target_concept_id),
          ...(incomingRes.data ?? []).map((rel) => rel.source_concept_id),
        ]),
      ];

      const relatedConceptNames: Record<string, string> = {};
      if (relatedIds.length > 0) {
        const chunks = await Promise.all(
          chunkItems(relatedIds, POSTGREST_IN_CHUNK_SIZE).map(async (idChunk) => {
            const { data: rows } = await client
              .from("concepts")
              .select("id, name")
              .in("id", idChunk);
            return rows ?? [];
          })
        );
        for (const row of chunks.flat()) {
          relatedConceptNames[row.id] = row.name;
        }
      }

      return {
        concept,
        memberships: membershipsRes.data ?? [],
        aliases: aliasesRes.data ?? [],
        outgoingRelationships: outgoingRes.data ?? [],
        incomingRelationships: incomingRes.data ?? [],
        relatedConceptNames,
      };
    },

    async createConcept(input: ConceptInput): Promise<ConceptRow> {
      const parsed = conceptInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client
        .from("concepts")
        .insert({
          canonical_id: parsed.canonicalId,
          slug: parsed.slug,
          name: parsed.name,
          short_description: parsed.shortDescription,
          parent_concept_id: parsed.parentConceptId,
          primary_domain_id: parsed.primaryDomainId,
          difficulty: parsed.difficulty,
          estimated_minutes: parsed.estimatedMinutes,
          status: parsed.status === "published" ? "draft" : parsed.status,
        })
        .select("*")
        .single();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to create concept.");
      }
      return data;
    },

    async updateConcept(conceptId: string, input: Partial<ConceptInput>): Promise<ConceptRow> {
      const client = requireClient();
      const payload: TablesUpdate<"concepts"> = {};
      if (input.canonicalId !== undefined) payload.canonical_id = input.canonicalId.trim();
      if (input.slug !== undefined) payload.slug = input.slug.trim();
      if (input.name !== undefined) payload.name = input.name.trim();
      if (input.shortDescription !== undefined) {
        payload.short_description = input.shortDescription.trim();
      }
      if (input.parentConceptId !== undefined) {
        payload.parent_concept_id = input.parentConceptId || null;
      }
      if (input.primaryDomainId !== undefined) {
        payload.primary_domain_id = input.primaryDomainId;
      }
      if (input.difficulty !== undefined) payload.difficulty = input.difficulty;
      if (input.estimatedMinutes !== undefined) payload.estimated_minutes = input.estimatedMinutes;
      if (input.status !== undefined) payload.status = input.status;

      const { data, error } = await client
        .from("concepts")
        .update(payload)
        .eq("id", conceptId)
        .select("*")
        .single();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to update concept.");
      }
      return data;
    },

    async addDomainMembership(conceptId: string, domainId: string): Promise<void> {
      const client = requireClient();
      const { error } = await client.from("concept_domain_memberships").insert({
        concept_id: conceptId,
        domain_id: domainId,
        membership_type: "secondary",
      });
      if (error) {
        throw mapKnowledgeError(error.message, "Failed to add domain membership.");
      }
    },

    async removeDomainMembership(conceptId: string, domainId: string): Promise<void> {
      const client = requireClient();
      const { error } = await client
        .from("concept_domain_memberships")
        .delete()
        .eq("concept_id", conceptId)
        .eq("domain_id", domainId);
      if (error) {
        throw mapKnowledgeError(error.message, "Failed to remove domain membership.");
      }
    },

    async addConceptAlias(input: AliasInput): Promise<ConceptAliasRow> {
      const parsed = aliasInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client
        .from("concept_aliases")
        .insert({
          concept_id: parsed.conceptId,
          alias: parsed.alias,
          alias_type: parsed.aliasType,
        })
        .select("*")
        .single();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to add alias.");
      }
      return data;
    },

    async removeConceptAlias(aliasId: string): Promise<void> {
      const client = requireClient();
      const { error } = await client.from("concept_aliases").delete().eq("id", aliasId);
      if (error) {
        throw mapKnowledgeError(error.message, "Failed to remove alias.");
      }
    },

    async addConceptRelationship(input: RelationshipInput): Promise<ConceptRelationshipRow> {
      const parsed = relationshipInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client
        .from("concept_relationships")
        .insert({
          source_concept_id: parsed.sourceConceptId,
          target_concept_id: parsed.targetConceptId,
          relationship_type: parsed.relationshipType,
          description: parsed.description,
        })
        .select("*")
        .single();

      if (error) {
        throw mapKnowledgeError(error.message, "Failed to add relationship.");
      }
      return data;
    },

    async removeConceptRelationship(relationshipId: string): Promise<void> {
      const client = requireClient();
      const { error } = await client
        .from("concept_relationships")
        .delete()
        .eq("id", relationshipId);
      if (error) {
        throw mapKnowledgeError(error.message, "Failed to remove relationship.");
      }
    },
  };
}

export const knowledgeService: KnowledgeService = createKnowledgeService();
