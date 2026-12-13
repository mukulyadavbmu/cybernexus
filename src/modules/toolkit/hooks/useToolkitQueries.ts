import { useQuery } from "@tanstack/react-query";
import { fetchRelatedKnowledgeForTool } from "@/modules/toolkit/services/toolkitService";

export const toolkitQueryKeys = {
  relatedKnowledge: (slug: string) => ["toolkit", "related-knowledge", slug] as const,
};

export function useToolkitRelatedKnowledgeQuery(
  slug: string,
  relatedConcepts: readonly string[],
  searchKeywords: readonly string[]
) {
  return useQuery({
    queryKey: toolkitQueryKeys.relatedKnowledge(slug),
    queryFn: () => fetchRelatedKnowledgeForTool(relatedConcepts, searchKeywords),
    staleTime: 60_000,
  });
}
