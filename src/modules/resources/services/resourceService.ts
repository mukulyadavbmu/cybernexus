import {
  getSupabaseClient,
  requireSupabaseClient,
  type ConceptResourceRow,
  type ConceptRow,
  type Json,
  type ResourceCategoryRow,
  type ResourceRow,
  type TypedSupabaseClient,
} from "@/lib/supabase";
import {
  conceptResourceAssociationSchema,
  resourceDiscoveryFilterSchema,
  resourceInputSchema,
  validateResourceTypeMetadata,
  verifyResourceInputSchema,
  type ConceptResourceAssociationInput,
  type DuplicateResolution,
  type ResourceDiscoveryFilter,
  type ResourceInput,
  type ResourceSortOption,
  type VerifyResourceInput,
} from "@/modules/resources/schemas/resource.schemas";
import type {
  AdminResourceDetailData,
  ConceptAttachedResource,
  DuplicateCandidateMatch,
  PaginatedResourcesResult,
  ResourceConceptLink,
  ResourceDetailData,
} from "@/modules/resources/types/resource.types";

function mapResourceError(message: string, fallback: string): Error {
  const lower = message.toLowerCase();
  if (lower.includes("duplicate key") || lower.includes("23505")) {
    if (lower.includes("normalized_doi")) {
      return new Error("A canonical resource with this DOI already exists.");
    }
    if (lower.includes("normalized_isbn")) {
      return new Error("A canonical resource with this ISBN already exists.");
    }
    if (lower.includes("normalized_repo_key")) {
      return new Error(
        "A canonical repository resource with this repository identity already exists."
      );
    }
    if (lower.includes("canonical_url")) {
      return new Error("A resource with this normalized canonical URL already exists.");
    }
    if (lower.includes("slug")) {
      return new Error("A resource with this slug already exists.");
    }
    return new Error("A duplicate resource or association record already exists.");
  }
  if (lower.includes("is_safe_external_url")) {
    return new Error(
      "URL rejected: only public HTTP/HTTPS external URLs without embedded credentials or internal hosts are allowed."
    );
  }
  return new Error(message || fallback);
}

export interface AdminResourceListFilter {
  resourceTypeKey?: string;
  status?: string;
  queueMode?: "all" | "unverified" | "needs_review" | "broken" | "overdue";
  sortBy?: ResourceSortOption;
  search?: string;
  page?: number;
  pageSize?: number;
}

const POSTGREST_SAFE_BATCH_SIZE = 500;
const MAX_ADMIN_RESOURCE_PAGE_SIZE = 100;

function escapePostgrestLike(input: string): string {
  return input.replace(/[%_\\,()]/g, "");
}

export interface DuplicateLookupParams {
  url: string;
  title?: string;
  doi?: string | null;
  isbn?: string | null;
  repoHost?: string | null;
  repoOwner?: string | null;
  repoName?: string | null;
  excludeResourceId?: string | null;
}

export interface ResourceService {
  listCategories: () => Promise<ResourceCategoryRow[]>;
  listVerifiedResources: (
    filter?: Partial<ResourceDiscoveryFilter>
  ) => Promise<PaginatedResourcesResult>;
  listResourcesForConcept: (conceptId: string) => Promise<ConceptAttachedResource[]>;
  listResourcesForDomain: (
    domainId: string,
    filter?: Partial<ResourceDiscoveryFilter>
  ) => Promise<PaginatedResourcesResult>;
  getVerifiedResourceBySlug: (slug: string) => Promise<ResourceDetailData | null>;
  listAdminResources: (filter?: AdminResourceListFilter) => Promise<ResourceRow[]>;
  listAdminResourcesPaginated: (
    filter?: AdminResourceListFilter
  ) => Promise<PaginatedResourcesResult>;
  getAdminResourceDetail: (resourceId: string) => Promise<AdminResourceDetailData | null>;
  findDuplicateCandidates: (params: DuplicateLookupParams) => Promise<DuplicateCandidateMatch[]>;
  createResource: (input: ResourceInput) => Promise<ResourceRow>;
  updateResourceMetadata: (resourceId: string, input: ResourceInput) => Promise<ResourceRow>;
  verifyResource: (input: VerifyResourceInput) => Promise<ResourceRow>;
  associateConcept: (input: ConceptResourceAssociationInput) => Promise<void>;
  removeConceptAssociation: (conceptId: string, resourceId: string) => Promise<void>;
  logDuplicateResolution: (
    resourceId: string,
    candidateResourceId: string,
    resolution: DuplicateResolution,
    notes?: string
  ) => Promise<void>;
}

/**
 * Creates a boundary-isolated service for canonical learning resources, verification history,
 * duplicate detection, and concept-resource associations.
 */
export function createResourceService(
  getClient: () => TypedSupabaseClient | null = getSupabaseClient
): ResourceService {
  const requireClient = (): TypedSupabaseClient => {
    const client = getClient();
    return client ?? requireSupabaseClient();
  };

  return {
    async listCategories(): Promise<ResourceCategoryRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("resource_categories")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (error) {
        throw mapResourceError(error.message, "Failed to load resource categories.");
      }
      return data;
    },

    async listVerifiedResources(
      rawFilter: Partial<ResourceDiscoveryFilter> = {}
    ): Promise<PaginatedResourcesResult> {
      const filter = resourceDiscoveryFilterSchema.parse(rawFilter);
      const client = requireClient();

      let query = client.from("resources").select("*", { count: "exact" }).eq("status", "verified");

      if (filter.resourceTypeKey) {
        query = query.eq("resource_type_key", filter.resourceTypeKey);
      }
      if (filter.difficulty) {
        query = query.eq("difficulty", filter.difficulty);
      }
      if (filter.accessType) {
        query = query.eq("access_type", filter.accessType);
      }

      switch (filter.sortBy) {
        case "title_desc":
          query = query.order("title", { ascending: false });
          break;
        case "newest":
          query = query.order("created_at", { ascending: false });
          break;
        case "verified_recent":
          query = query.order("last_verified_at", { ascending: false, nullsFirst: false });
          break;
        default:
          query = query.order("title", { ascending: true });
      }

      const from = (filter.page - 1) * filter.pageSize;
      const to = from + filter.pageSize - 1;
      const { data, count, error } = await query.range(from, to);

      if (error) {
        throw mapResourceError(error.message, "Failed to load learning resources.");
      }

      const totalCount = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(totalCount / filter.pageSize));

      return {
        items: data,
        totalCount,
        page: filter.page,
        pageSize: filter.pageSize,
        totalPages,
      };
    },

    async listResourcesForConcept(conceptId: string): Promise<ConceptAttachedResource[]> {
      const client = requireClient();
      const [linksRes, catsRes] = await Promise.all([
        client
          .from("concept_resources")
          .select(
            "concept_id, resource_id, association_type, relevance_description, display_order, created_by, created_at, resources(*)"
          )
          .eq("concept_id", conceptId)
          .order("display_order", { ascending: true }),
        client.from("resource_categories").select("key, label").eq("is_active", true),
      ]);

      if (linksRes.error) {
        throw mapResourceError(linksRes.error.message, "Failed to load concept resources.");
      }

      const categoryMap = new Map<string, string>();
      for (const cat of catsRes.data ?? []) {
        categoryMap.set(cat.key, cat.label);
      }

      const attached: ConceptAttachedResource[] = [];
      for (const row of linksRes.data) {
        const resObj = row.resources;
        if (!Array.isArray(resObj) && resObj.status === "verified") {
          const association: ConceptResourceRow = {
            concept_id: row.concept_id,
            resource_id: row.resource_id,
            association_type: row.association_type,
            relevance_description: row.relevance_description,
            display_order: row.display_order,
            created_by: row.created_by,
            created_at: row.created_at,
          };
          attached.push({
            association,
            resource: resObj,
            categoryLabel: categoryMap.get(resObj.resource_type_key) ?? resObj.resource_type_key,
          });
        }
      }
      return attached;
    },

    async listResourcesForDomain(
      domainId: string,
      rawFilter: Partial<ResourceDiscoveryFilter> = {}
    ): Promise<PaginatedResourcesResult> {
      const filter = resourceDiscoveryFilterSchema.parse(rawFilter);
      const client = requireClient();
      const offset = (filter.page - 1) * filter.pageSize;

      const { data, error } = await client.rpc("list_domain_resources", {
        p_domain_id: domainId,
        p_resource_type: filter.resourceTypeKey ?? undefined,
        p_difficulty: filter.difficulty ?? undefined,
        p_access_type: filter.accessType ?? undefined,
        p_limit: filter.pageSize,
        p_offset: offset,
      });

      if (error) {
        throw mapResourceError(error.message, "Failed to load domain resources.");
      }

      const totalCount = data[0]?.total_count ?? 0;
      const items: ResourceRow[] = data.map((row) => ({
        id: row.id,
        slug: row.slug,
        url: row.url,
        canonical_url: row.canonical_url,
        resource_type_key: row.resource_type_key,
        current_revision_id: null,
        title: row.title,
        description: row.description,
        publisher: row.publisher,
        author: row.author,
        difficulty: row.difficulty,
        access_type: row.access_type,
        language: row.language,
        estimated_minutes: row.estimated_minutes,
        publication_date: null,
        source_updated_at: null,
        license: null,
        thumbnail_url: null,
        type_metadata: {},
        normalized_doi: null,
        normalized_isbn: null,
        normalized_repo_key: null,
        status: row.status,
        last_verified_at: row.last_verified_at,
        last_verified_by: null,
        last_verification_method: null,
        last_verification_notes: "",
        last_http_status: null,
        next_review_at: null,
        created_by: null,
        updated_by: null,
        created_at: row.updated_at,
        updated_at: row.updated_at,
      }));

      return {
        items,
        totalCount,
        page: filter.page,
        pageSize: filter.pageSize,
        totalPages: Math.max(1, Math.ceil(totalCount / filter.pageSize)),
      };
    },

    async getVerifiedResourceBySlug(slug: string): Promise<ResourceDetailData | null> {
      const client = requireClient();
      const { data: resource, error } = await client
        .from("resources")
        .select("*")
        .eq("slug", slug)
        .eq("status", "verified")
        .maybeSingle();

      if (error) {
        throw mapResourceError(error.message, "Failed to load resource detail.");
      }
      if (!resource) {
        return null;
      }

      const [categoryRes, linksRes] = await Promise.all([
        client
          .from("resource_categories")
          .select("*")
          .eq("key", resource.resource_type_key)
          .maybeSingle(),
        client
          .from("concept_resources")
          .select(
            "concept_id, resource_id, association_type, relevance_description, display_order, created_by, created_at, concepts(id, slug, name, short_description, status)"
          )
          .eq("resource_id", resource.id)
          .order("display_order", { ascending: true }),
      ]);

      const concepts: ResourceConceptLink[] = [];
      for (const linkRow of linksRes.data ?? []) {
        const conceptObj = linkRow.concepts as
          | Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">
          | Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">[]
          | null;
        if (conceptObj && !Array.isArray(conceptObj) && conceptObj.status === "published") {
          concepts.push({
            association: {
              concept_id: linkRow.concept_id,
              resource_id: linkRow.resource_id,
              association_type: linkRow.association_type,
              relevance_description: linkRow.relevance_description,
              display_order: linkRow.display_order,
              created_by: linkRow.created_by,
              created_at: linkRow.created_at,
            },
            concept: conceptObj,
          });
        }
      }

      return {
        resource,
        category: categoryRes.data ?? null,
        concepts,
      };
    },

    async listAdminResources(filter: AdminResourceListFilter = {}): Promise<ResourceRow[]> {
      const client = requireClient();
      const buildQuery = () => {
        let query = client.from("resources").select("*");

        if (filter.resourceTypeKey) {
          query = query.eq("resource_type_key", filter.resourceTypeKey);
        }

        if (filter.queueMode && filter.queueMode !== "all") {
          if (filter.queueMode === "overdue") {
            query = query
              .in("status", ["verified", "needs_review"])
              .lte("next_review_at", new Date().toISOString());
          } else {
            query = query.eq("status", filter.queueMode);
          }
        } else if (filter.status) {
          query = query.eq("status", filter.status);
        }

        const trimmedSearch = filter.search ? escapePostgrestLike(filter.search.trim()) : "";
        if (trimmedSearch.length > 0) {
          query = query.or(
            `title.ilike.%${trimmedSearch}%,slug.ilike.%${trimmedSearch}%,canonical_url.ilike.%${trimmedSearch}%`
          );
        }

        switch (filter.sortBy) {
          case "title_desc":
            query = query.order("title", { ascending: false });
            break;
          case "newest":
            query = query.order("created_at", { ascending: false });
            break;
          case "verified_recent":
            query = query.order("last_verified_at", { ascending: false, nullsFirst: false });
            break;
          default:
            query = query.order("title", { ascending: true });
        }
        return query.order("id", { ascending: true });
      };

      const rows: ResourceRow[] = [];
      let offset = 0;
      for (;;) {
        const { data, error } = await buildQuery().range(
          offset,
          offset + POSTGREST_SAFE_BATCH_SIZE - 1
        );
        if (error) {
          throw mapResourceError(error.message, "Failed to load administrative resource list.");
        }
        rows.push(...data);
        if (data.length < POSTGREST_SAFE_BATCH_SIZE) {
          break;
        }
        offset += POSTGREST_SAFE_BATCH_SIZE;
      }
      return rows;
    },

    async listAdminResourcesPaginated(
      filter: AdminResourceListFilter = {}
    ): Promise<PaginatedResourcesResult> {
      const client = requireClient();
      const page = Math.max(1, Math.floor(filter.page ?? 1));
      const pageSize = Math.min(
        MAX_ADMIN_RESOURCE_PAGE_SIZE,
        Math.max(1, Math.floor(filter.pageSize ?? 25))
      );
      const offset = (page - 1) * pageSize;

      let query = client.from("resources").select("*", { count: "exact" });

      if (filter.resourceTypeKey) {
        query = query.eq("resource_type_key", filter.resourceTypeKey);
      }

      if (filter.queueMode && filter.queueMode !== "all") {
        if (filter.queueMode === "overdue") {
          query = query
            .in("status", ["verified", "needs_review"])
            .lte("next_review_at", new Date().toISOString());
        } else {
          query = query.eq("status", filter.queueMode);
        }
      } else if (filter.status) {
        query = query.eq("status", filter.status);
      }

      const trimmedSearch = filter.search ? escapePostgrestLike(filter.search.trim()) : "";
      if (trimmedSearch.length > 0) {
        query = query.or(
          `title.ilike.%${trimmedSearch}%,slug.ilike.%${trimmedSearch}%,canonical_url.ilike.%${trimmedSearch}%`
        );
      }

      switch (filter.sortBy) {
        case "title_desc":
          query = query.order("title", { ascending: false });
          break;
        case "newest":
          query = query.order("created_at", { ascending: false });
          break;
        case "verified_recent":
          query = query.order("last_verified_at", { ascending: false, nullsFirst: false });
          break;
        default:
          query = query.order("title", { ascending: true });
      }

      const { data, count, error } = await query
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) {
        throw mapResourceError(error.message, "Failed to load administrative resource list.");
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

    async getAdminResourceDetail(resourceId: string): Promise<AdminResourceDetailData | null> {
      const client = requireClient();
      const { data: resource, error } = await client
        .from("resources")
        .select("*")
        .eq("id", resourceId)
        .maybeSingle();

      if (error) {
        throw mapResourceError(error.message, "Failed to load resource details.");
      }
      if (!resource) {
        return null;
      }

      const [categoryRes, revisionsRes, verificationsRes, linksRes] = await Promise.all([
        client
          .from("resource_categories")
          .select("*")
          .eq("key", resource.resource_type_key)
          .maybeSingle(),
        client
          .from("resource_revisions")
          .select("*")
          .eq("resource_id", resourceId)
          .order("revision_number", { ascending: false }),
        client
          .from("resource_verifications")
          .select("*")
          .eq("resource_id", resourceId)
          .order("checked_at", { ascending: false }),
        client
          .from("concept_resources")
          .select(
            "concept_id, resource_id, association_type, relevance_description, display_order, created_by, created_at, concepts(id, slug, name, short_description, status)"
          )
          .eq("resource_id", resourceId)
          .order("display_order", { ascending: true }),
      ]);

      const concepts: ResourceConceptLink[] = [];
      for (const row of linksRes.data ?? []) {
        const conceptObj = row.concepts as
          | Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">
          | Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">[]
          | null;
        if (conceptObj && !Array.isArray(conceptObj)) {
          concepts.push({
            association: {
              concept_id: row.concept_id,
              resource_id: row.resource_id,
              association_type: row.association_type,
              relevance_description: row.relevance_description,
              display_order: row.display_order,
              created_by: row.created_by,
              created_at: row.created_at,
            },
            concept: conceptObj,
          });
        }
      }

      return {
        resource,
        category: categoryRes.data ?? null,
        revisions: revisionsRes.data ?? [],
        verifications: verificationsRes.data ?? [],
        concepts,
      };
    },

    async findDuplicateCandidates(
      params: DuplicateLookupParams
    ): Promise<DuplicateCandidateMatch[]> {
      const client = requireClient();
      const { data, error } = await client.rpc("find_resource_duplicate_candidates", {
        p_url: params.url,
        p_title: params.title ?? "",
        p_doi: params.doi ?? undefined,
        p_isbn: params.isbn ?? undefined,
        p_repo_host: params.repoHost ?? undefined,
        p_repo_owner: params.repoOwner ?? undefined,
        p_repo_name: params.repoName ?? undefined,
        p_exclude_resource_id: params.excludeResourceId ?? undefined,
      });

      if (error) {
        throw mapResourceError(error.message, "Failed to inspect duplicate candidates.");
      }
      return data;
    },

    async createResource(input: ResourceInput): Promise<ResourceRow> {
      const parsed = resourceInputSchema.parse(input);
      const validatedMeta = validateResourceTypeMetadata(
        parsed.resourceTypeKey,
        parsed.typeMetadata
      );
      const client = requireClient();

      const { data, error } = await client.rpc("create_resource", {
        p_slug: parsed.slug,
        p_url: parsed.url,
        p_resource_type_key: parsed.resourceTypeKey,
        p_title: parsed.title,
        p_description: parsed.description,
        p_publisher: parsed.publisher ?? undefined,
        p_author: parsed.author ?? undefined,
        p_difficulty: parsed.difficulty ?? undefined,
        p_access_type: parsed.accessType,
        p_language: parsed.language ?? undefined,
        p_estimated_minutes: parsed.estimatedMinutes ?? undefined,
        p_publication_date: parsed.publicationDate ?? undefined,
        p_source_updated_at: parsed.sourceUpdatedAt ?? undefined,
        p_license: parsed.license ?? undefined,
        p_thumbnail_url: parsed.thumbnailUrl ?? undefined,
        p_type_metadata: validatedMeta as Json,
        p_concept_ids: parsed.conceptIds,
      });

      if (error) {
        throw mapResourceError(error.message, "Failed to create resource.");
      }
      return data;
    },

    async updateResourceMetadata(resourceId: string, input: ResourceInput): Promise<ResourceRow> {
      const parsed = resourceInputSchema.parse(input);
      const validatedMeta = validateResourceTypeMetadata(
        parsed.resourceTypeKey,
        parsed.typeMetadata
      );
      const client = requireClient();

      const { data, error } = await client.rpc("update_resource_metadata", {
        p_resource_id: resourceId,
        p_slug: parsed.slug,
        p_url: parsed.url,
        p_resource_type_key: parsed.resourceTypeKey,
        p_title: parsed.title,
        p_description: parsed.description,
        p_publisher: parsed.publisher ?? undefined,
        p_author: parsed.author ?? undefined,
        p_difficulty: parsed.difficulty ?? undefined,
        p_access_type: parsed.accessType,
        p_language: parsed.language ?? undefined,
        p_estimated_minutes: parsed.estimatedMinutes ?? undefined,
        p_publication_date: parsed.publicationDate ?? undefined,
        p_source_updated_at: parsed.sourceUpdatedAt ?? undefined,
        p_license: parsed.license ?? undefined,
        p_thumbnail_url: parsed.thumbnailUrl ?? undefined,
        p_type_metadata: validatedMeta as Json,
        p_change_summary: parsed.changeSummary || "Metadata updated",
      });

      if (error) {
        throw mapResourceError(error.message, "Failed to update resource metadata.");
      }
      return data;
    },

    async verifyResource(input: VerifyResourceInput): Promise<ResourceRow> {
      const parsed = verifyResourceInputSchema.parse(input);
      const client = requireClient();

      const { data, error } = await client.rpc("verify_resource", {
        p_resource_id: parsed.resourceId,
        p_target_status: parsed.targetStatus,
        p_verification_method: parsed.verificationMethod,
        p_verification_notes: parsed.verificationNotes,
        p_http_status: parsed.httpStatus ?? undefined,
        p_check_outcome: parsed.checkOutcome,
        p_next_review_at: parsed.nextReviewAt ?? undefined,
      });

      if (error) {
        throw mapResourceError(error.message, "Failed to update verification status.");
      }
      return data;
    },

    async associateConcept(input: ConceptResourceAssociationInput): Promise<void> {
      const parsed = conceptResourceAssociationSchema.parse(input);
      const client = requireClient();
      const { error } = await client.from("concept_resources").upsert(
        {
          concept_id: parsed.conceptId,
          resource_id: parsed.resourceId,
          association_type: parsed.associationType,
          relevance_description: parsed.relevanceDescription,
          display_order: parsed.displayOrder,
        },
        { onConflict: "concept_id,resource_id" }
      );

      if (error) {
        throw mapResourceError(error.message, "Failed to associate resource with concept.");
      }
    },

    async removeConceptAssociation(conceptId: string, resourceId: string): Promise<void> {
      const client = requireClient();
      const { error } = await client
        .from("concept_resources")
        .delete()
        .eq("concept_id", conceptId)
        .eq("resource_id", resourceId);

      if (error) {
        throw mapResourceError(error.message, "Failed to remove concept association.");
      }
    },

    async logDuplicateResolution(
      resourceId: string,
      candidateResourceId: string,
      resolution: DuplicateResolution,
      notes = ""
    ): Promise<void> {
      const client = requireClient();
      const { error } = await client.rpc("log_resource_duplicate_resolution", {
        p_resource_id: resourceId,
        p_candidate_resource_id: candidateResourceId,
        p_resolution: resolution,
        p_notes: notes,
      });

      if (error) {
        throw mapResourceError(error.message, "Failed to record duplicate resolution.");
      }
    },
  };
}

export const resourceService = createResourceService();
