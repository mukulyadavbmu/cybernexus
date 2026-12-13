import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase";
import type {
  AliasInput,
  ConceptInput,
  DomainInput,
  RelationshipInput,
} from "@/modules/knowledge/schemas/knowledge.schemas";
import { knowledgeService } from "@/modules/knowledge/services/knowledgeService";
import type { AdminConceptListFilter } from "@/modules/knowledge/types/knowledge.types";

export const knowledgeKeys = {
  all: ["knowledge"] as const,
  overviewMetrics: () => [...knowledgeKeys.all, "overview-metrics"] as const,
  publishedDomains: () => [...knowledgeKeys.all, "domains", "published"] as const,
  domainBySlug: (slug: string) => [...knowledgeKeys.all, "domain", slug] as const,
  domainTree: (domainId: string) => [...knowledgeKeys.all, "domain-tree", domainId] as const,
  conceptDetail: (slug: string) => [...knowledgeKeys.all, "concept", slug] as const,
  aliasResolve: (query: string) => [...knowledgeKeys.all, "alias", query.toLowerCase()] as const,
  adminDomains: () => [...knowledgeKeys.all, "admin", "domains"] as const,
  adminConcepts: () => [...knowledgeKeys.all, "admin", "concepts"] as const,
  adminConceptsPaginated: (filter: AdminConceptListFilter) =>
    [...knowledgeKeys.all, "admin", "concepts", "paginated", filter] as const,
  adminConceptDetail: (id: string) => [...knowledgeKeys.all, "admin", "concept", id] as const,
};

export function usePublishedDomainsQuery() {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.publishedDomains(),
    queryFn: () => knowledgeService.listPublishedDomains(),
    enabled: configured,
  });
}

export function useDomainBySlugQuery(slug: string) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.domainBySlug(slug),
    queryFn: () => knowledgeService.getDomainBySlug(slug),
    enabled: configured && slug.length > 0,
  });
}

export function useDomainConceptTreeQuery(domainId: string | undefined) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.domainTree(domainId ?? ""),
    queryFn: () => knowledgeService.listConceptsForDomain(domainId ?? ""),
    enabled: configured && Boolean(domainId),
  });
}

export function useConceptDetailQuery(slug: string) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.conceptDetail(slug),
    queryFn: () => knowledgeService.getConceptDetailBySlug(slug),
    enabled: configured && slug.length > 0,
  });
}

export function useResolveAliasQuery(aliasQuery: string) {
  const configured = isSupabaseConfigured();
  const trimmed = aliasQuery.trim();
  return useQuery({
    queryKey: knowledgeKeys.aliasResolve(trimmed),
    queryFn: () => knowledgeService.resolveConceptsByAlias(trimmed),
    enabled: configured && trimmed.length >= 2,
  });
}

export function useOverviewMetricsQuery() {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.overviewMetrics(),
    queryFn: () => knowledgeService.getOverviewMetrics(),
    enabled: configured,
  });
}

export function useAdminDomainsQuery() {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.adminDomains(),
    queryFn: () => knowledgeService.listAllDomains(),
    enabled: configured,
  });
}

export function useAdminConceptsQuery() {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.adminConcepts(),
    queryFn: () => knowledgeService.listAllConcepts(),
    enabled: configured,
  });
}

export function useAdminConceptsPaginatedQuery(filter: AdminConceptListFilter) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.adminConceptsPaginated(filter),
    queryFn: () => knowledgeService.listAdminConceptsPaginated(filter),
    enabled: configured,
  });
}

export function useAdminConceptDetailQuery(conceptId: string | null) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: knowledgeKeys.adminConceptDetail(conceptId ?? ""),
    queryFn: () => knowledgeService.getAdminConceptDetail(conceptId ?? ""),
    enabled: configured && Boolean(conceptId),
  });
}

export function useCreateDomainMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DomainInput) => knowledgeService.createDomain(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useUpdateDomainMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ domainId, input }: { domainId: string; input: Partial<DomainInput> }) =>
      knowledgeService.updateDomain(domainId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useCreateConceptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ConceptInput) => knowledgeService.createConcept(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useUpdateConceptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conceptId, input }: { conceptId: string; input: Partial<ConceptInput> }) =>
      knowledgeService.updateConcept(conceptId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useAddDomainMembershipMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conceptId, domainId }: { conceptId: string; domainId: string }) =>
      knowledgeService.addDomainMembership(conceptId, domainId),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: knowledgeKeys.adminConceptDetail(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useRemoveDomainMembershipMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conceptId, domainId }: { conceptId: string; domainId: string }) =>
      knowledgeService.removeDomainMembership(conceptId, domainId),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: knowledgeKeys.adminConceptDetail(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useAddConceptAliasMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AliasInput) => knowledgeService.addConceptAlias(input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: knowledgeKeys.adminConceptDetail(variables.conceptId),
      });
    },
  });
}

export function useRemoveConceptAliasMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ aliasId }: { aliasId: string; conceptId: string }) =>
      knowledgeService.removeConceptAlias(aliasId),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: knowledgeKeys.adminConceptDetail(variables.conceptId),
      });
    },
  });
}

export function useAddConceptRelationshipMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RelationshipInput) => knowledgeService.addConceptRelationship(input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: knowledgeKeys.adminConceptDetail(variables.sourceConceptId),
      });
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useRemoveConceptRelationshipMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ relationshipId }: { relationshipId: string; conceptId: string }) =>
      knowledgeService.removeConceptRelationship(relationshipId),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: knowledgeKeys.adminConceptDetail(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}
