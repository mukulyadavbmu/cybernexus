import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase";
import type {
  ConceptResourceAssociationInput,
  DuplicateResolution,
  ResourceDiscoveryFilter,
  ResourceInput,
  VerifyResourceInput,
} from "@/modules/resources/schemas/resource.schemas";
import {
  resourceService,
  type AdminResourceListFilter,
  type DuplicateLookupParams,
} from "@/modules/resources/services/resourceService";

export const resourceKeys = {
  all: ["resources"] as const,
  categories: () => [...resourceKeys.all, "categories"] as const,
  verifiedList: (filter: Partial<ResourceDiscoveryFilter>) =>
    [...resourceKeys.all, "verified", filter] as const,
  byConcept: (conceptId: string) => [...resourceKeys.all, "concept", conceptId] as const,
  byDomain: (domainId: string, filter: Partial<ResourceDiscoveryFilter>) =>
    [...resourceKeys.all, "domain", domainId, filter] as const,
  detail: (slug: string) => [...resourceKeys.all, "detail", slug] as const,
  adminList: (filter: AdminResourceListFilter) =>
    [...resourceKeys.all, "admin", "list", filter] as const,
  adminPaginatedList: (filter: AdminResourceListFilter) =>
    [...resourceKeys.all, "admin", "paginated", filter] as const,
  adminDetail: (resourceId: string) =>
    [...resourceKeys.all, "admin", "detail", resourceId] as const,
  duplicates: (params: DuplicateLookupParams) =>
    [...resourceKeys.all, "duplicates", params] as const,
};

export function useResourceCategoriesQuery() {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.categories(),
    queryFn: () => resourceService.listCategories(),
    enabled: configured,
  });
}

export function useVerifiedResourcesQuery(filter: Partial<ResourceDiscoveryFilter>) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.verifiedList(filter),
    queryFn: () => resourceService.listVerifiedResources(filter),
    enabled: configured,
  });
}

export function useConceptResourcesQuery(conceptId: string | undefined) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.byConcept(conceptId ?? ""),
    queryFn: () => resourceService.listResourcesForConcept(conceptId ?? ""),
    enabled: configured && Boolean(conceptId),
  });
}

export function useDomainResourcesQuery(
  domainId: string | undefined,
  filter: Partial<ResourceDiscoveryFilter>
) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.byDomain(domainId ?? "", filter),
    queryFn: () => resourceService.listResourcesForDomain(domainId ?? "", filter),
    enabled: configured && Boolean(domainId),
  });
}

export function useVerifiedResourceDetailQuery(slug: string) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.detail(slug),
    queryFn: () => resourceService.getVerifiedResourceBySlug(slug),
    enabled: configured && slug.length > 0,
  });
}

export function useAdminResourcesQuery(filter: AdminResourceListFilter) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.adminList(filter),
    queryFn: () => resourceService.listAdminResources(filter),
    enabled: configured,
  });
}

export function useAdminResourcesPaginatedQuery(filter: AdminResourceListFilter) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.adminPaginatedList(filter),
    queryFn: () => resourceService.listAdminResourcesPaginated(filter),
    enabled: configured,
  });
}

export function useAdminResourceDetailQuery(resourceId: string | null) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: resourceKeys.adminDetail(resourceId ?? ""),
    queryFn: () => resourceService.getAdminResourceDetail(resourceId ?? ""),
    enabled: configured && Boolean(resourceId),
  });
}

export function useDuplicateLookupMutation() {
  return useMutation({
    mutationFn: (params: DuplicateLookupParams) => resourceService.findDuplicateCandidates(params),
  });
}

export function useCreateResourceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ResourceInput) => resourceService.createResource(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: resourceKeys.all });
    },
  });
}

export function useUpdateResourceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ resourceId, input }: { resourceId: string; input: ResourceInput }) =>
      resourceService.updateResourceMetadata(resourceId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: resourceKeys.all });
    },
  });
}

export function useVerifyResourceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: VerifyResourceInput) => resourceService.verifyResource(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: resourceKeys.all });
    },
  });
}

export function useAssociateConceptResourceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ConceptResourceAssociationInput) => resourceService.associateConcept(input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: resourceKeys.adminDetail(variables.resourceId),
      });
      await queryClient.invalidateQueries({
        queryKey: resourceKeys.byConcept(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: resourceKeys.all });
    },
  });
}

export function useRemoveConceptResourceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conceptId, resourceId }: { conceptId: string; resourceId: string }) =>
      resourceService.removeConceptAssociation(conceptId, resourceId),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: resourceKeys.adminDetail(variables.resourceId),
      });
      await queryClient.invalidateQueries({
        queryKey: resourceKeys.byConcept(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: resourceKeys.all });
    },
  });
}

export function useLogDuplicateResolutionMutation() {
  return useMutation({
    mutationFn: ({
      resourceId,
      candidateResourceId,
      resolution,
      notes,
    }: {
      resourceId: string;
      candidateResourceId: string;
      resolution: DuplicateResolution;
      notes?: string;
    }) =>
      resourceService.logDuplicateResolution(resourceId, candidateResourceId, resolution, notes),
  });
}
