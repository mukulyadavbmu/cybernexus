import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase";
import type {
  CreateRevisionInput,
  RevisionContentInput,
  RollbackRevisionInput,
  TransitionWorkflowInput,
} from "@/modules/content/schemas/content.schemas";
import { contentService } from "@/modules/content/services/contentService";
import { knowledgeKeys } from "@/modules/knowledge/hooks/useKnowledgeQueries";

export const contentKeys = {
  all: ["content"] as const,
  revisions: (conceptId: string) => [...contentKeys.all, "revisions", conceptId] as const,
  workflowEvents: (conceptId: string) => [...contentKeys.all, "events", conceptId] as const,
  governanceQueue: () => [...contentKeys.all, "governance-queue"] as const,
};

export function useConceptRevisionsQuery(conceptId: string | null) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: contentKeys.revisions(conceptId ?? ""),
    queryFn: () => contentService.listRevisionsForConcept(conceptId ?? ""),
    enabled: configured && Boolean(conceptId),
  });
}

export function useRevisionWorkflowEventsQuery(conceptId: string | null) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: contentKeys.workflowEvents(conceptId ?? ""),
    queryFn: () => contentService.listWorkflowEventsForConcept(conceptId ?? ""),
    enabled: configured && Boolean(conceptId),
  });
}

export function useGovernanceQueueQuery() {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: contentKeys.governanceQueue(),
    queryFn: () => contentService.listGovernanceQueue(),
    enabled: configured,
  });
}

export function useCreateRevisionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRevisionInput) => contentService.createRevision(input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: contentKeys.revisions(variables.conceptId) });
      await queryClient.invalidateQueries({
        queryKey: contentKeys.workflowEvents(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: contentKeys.governanceQueue() });
    },
  });
}

export function useUpdateDraftRevisionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      revisionId,
      input,
    }: {
      revisionId: string;
      conceptId: string;
      input: RevisionContentInput;
    }) => contentService.updateDraftRevision(revisionId, input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: contentKeys.revisions(variables.conceptId) });
      await queryClient.invalidateQueries({ queryKey: contentKeys.governanceQueue() });
    },
  });
}

export function useTransitionRevisionStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TransitionWorkflowInput & { conceptId: string }) =>
      contentService.transitionRevisionStatus(payload),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: contentKeys.revisions(variables.conceptId) });
      await queryClient.invalidateQueries({
        queryKey: contentKeys.workflowEvents(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: contentKeys.governanceQueue() });
    },
  });
}

export function usePublishRevisionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      revisionId,
      comment,
    }: {
      revisionId: string;
      conceptId: string;
      comment?: string;
    }) => contentService.publishRevision(revisionId, comment),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: contentKeys.revisions(variables.conceptId) });
      await queryClient.invalidateQueries({
        queryKey: contentKeys.workflowEvents(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: contentKeys.governanceQueue() });
      await queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    },
  });
}

export function useRollbackRevisionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RollbackRevisionInput & { conceptId: string }) =>
      contentService.rollbackRevision(payload),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: contentKeys.revisions(variables.conceptId) });
      await queryClient.invalidateQueries({
        queryKey: contentKeys.workflowEvents(variables.conceptId),
      });
      await queryClient.invalidateQueries({ queryKey: contentKeys.governanceQueue() });
    },
  });
}
