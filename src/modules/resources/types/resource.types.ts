import type {
  ConceptResourceRow,
  ConceptRow,
  ResourceAccessType,
  ResourceCategoryRow,
  ResourceDifficulty,
  ResourceRevisionRow,
  ResourceRow,
  ResourceStatus,
  ResourceVerificationRow,
} from "@/lib/supabase";
import type {
  ResourceAssociationType,
  ResourceSortOption,
} from "@/modules/resources/schemas/resource.schemas";

export interface ResourceConceptLink {
  association: ConceptResourceRow;
  concept: Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">;
}

export interface ResourceDetailData {
  resource: ResourceRow;
  category: ResourceCategoryRow | null;
  concepts: ResourceConceptLink[];
}

export interface AdminResourceDetailData {
  resource: ResourceRow;
  category: ResourceCategoryRow | null;
  revisions: ResourceRevisionRow[];
  verifications: ResourceVerificationRow[];
  concepts: ResourceConceptLink[];
}

export interface ConceptAttachedResource {
  association: ConceptResourceRow;
  resource: ResourceRow;
  categoryLabel: string | null;
}

export interface PaginatedResourcesResult {
  items: ResourceRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DuplicateCandidateMatch {
  resource_id: string;
  slug: string;
  title: string;
  url: string;
  canonical_url: string;
  status: string;
  resource_type_key: string;
  match_reason: string;
}

export type {
  ConceptResourceRow,
  ResourceAccessType,
  ResourceCategoryRow,
  ResourceDifficulty,
  ResourceRevisionRow,
  ResourceRow,
  ResourceSortOption,
  ResourceStatus,
  ResourceVerificationRow,
  ResourceAssociationType,
};
