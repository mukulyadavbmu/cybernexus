import type {
  AliasType,
  ConceptAliasRow,
  ConceptDomainMembershipRow,
  ConceptRelationshipRow,
  ConceptRevisionRow,
  ConceptRow,
  DomainRow,
  MembershipType,
  RelationshipType,
} from "@/lib/supabase";

export interface ConceptTreeNode {
  concept: ConceptRow;
  membershipType: MembershipType | null;
  children: ConceptTreeNode[];
  depth: number;
}

export interface ConceptAncestorNode {
  id: string;
  slug: string;
  name: string;
  parent_concept_id: string | null;
  status: string;
  depth: number;
}

export interface ConceptDomainEntry {
  domain: DomainRow;
  membershipType: MembershipType;
}

export interface ConceptRelationshipEntry {
  relationship: ConceptRelationshipRow;
  relatedConcept: Pick<ConceptRow, "id" | "slug" | "name" | "short_description" | "status">;
  direction: "outgoing" | "incoming";
}

export interface ConceptDetailData {
  concept: ConceptRow;
  publishedRevision: ConceptRevisionRow | null;
  ancestors: ConceptAncestorNode[];
  children: ConceptRow[];
  domains: ConceptDomainEntry[];
  aliases: ConceptAliasRow[];
  relationships: ConceptRelationshipEntry[];
}

export interface ResolvedAliasMatch {
  concept_id: string;
  slug: string;
  name: string;
  alias: string;
  alias_type: AliasType;
}

export interface AdminConceptDetail {
  concept: ConceptRow;
  memberships: ConceptDomainMembershipRow[];
  aliases: ConceptAliasRow[];
  outgoingRelationships: ConceptRelationshipRow[];
  incomingRelationships: ConceptRelationshipRow[];
  relatedConceptNames?: Record<string, string>;
}

export interface AdminConceptListFilter {
  search?: string;
  domainId?: string;
  status?: ConceptRow["status"];
  page?: number;
  pageSize?: number;
}

export interface PaginatedConceptsResult {
  items: ConceptRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OverviewMetrics {
  publishedDomains: number;
  publishedConcepts: number;
  verifiedResources: number;
  featuredDomains: DomainRow[];
}

export type { ConceptRow, DomainRow, RelationshipType };
