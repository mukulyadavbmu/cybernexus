import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ingestionService,
  type ListIngestionItemsFilter,
  type SubmitIngestionJobPayload,
} from "@/modules/ingestion/services/ingestionService";
import type {
  IngestionDestinationMode,
  StagedBatchRowPreview,
} from "@/modules/ingestion/types/ingestion.types";

export const ingestionQueryKeys = {
  all: ["ingestion"] as const,
  summary: ["ingestion", "admin-summary"] as const,
  jobs: ["ingestion", "jobs"] as const,
  items: (filter: ListIngestionItemsFilter) => ["ingestion", "items", filter] as const,
  events: (jobId: string | null) => ["ingestion", "events", jobId ?? "none"] as const,
};

export function useAdminActivitySummaryQuery() {
  return useQuery({
    queryKey: ingestionQueryKeys.summary,
    queryFn: () => ingestionService.getAdminActivitySummary(),
  });
}

export function useIngestionJobsQuery() {
  return useQuery({
    queryKey: ingestionQueryKeys.jobs,
    queryFn: () => ingestionService.listJobs(50),
  });
}

export function useIngestionItemsQuery(filter: ListIngestionItemsFilter = {}) {
  return useQuery({
    queryKey: ingestionQueryKeys.items(filter),
    queryFn: () => ingestionService.listItems(filter),
  });
}

export function useIngestionJobEventsQuery(jobId: string | null) {
  return useQuery({
    queryKey: ingestionQueryKeys.events(jobId),
    queryFn: () => (jobId ? ingestionService.listJobEvents(jobId) : Promise.resolve([])),
    enabled: Boolean(jobId),
  });
}

export function useDuplicatePrecheckMutation() {
  return useMutation({
    mutationFn: (rows: StagedBatchRowPreview[]) => ingestionService.checkDuplicatesForPreview(rows),
  });
}

export function useSubmitIngestionJobMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SubmitIngestionJobPayload) =>
      ingestionService.submitIngestionJob(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ingestionQueryKeys.all });
      await queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
  });
}

export function useSubmitControlledUrlMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => ingestionService.submitControlledUrl(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ingestionQueryKeys.all });
      await queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
  });
}

export function useReviewIngestionItemsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      itemIds: string[];
      decision: "approved" | "rejected" | "awaiting_review";
      reviewNotes?: string;
    }) => ingestionService.reviewItems(vars.itemIds, vars.decision, vars.reviewNotes),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ingestionQueryKeys.all });
      await queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
  });
}

export function usePublishIngestionItemsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      itemIds: string[];
      destinationMode: IngestionDestinationMode;
      ignoreDuplicates?: boolean;
    }) =>
      ingestionService.publishApprovedItems(
        vars.itemIds,
        vars.destinationMode,
        vars.ignoreDuplicates ?? false
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ingestionQueryKeys.all });
      await queryClient.invalidateQueries({ queryKey: ["knowledge"] });
      await queryClient.invalidateQueries({ queryKey: ["content"] });
      await queryClient.invalidateQueries({ queryKey: ["resources"] });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["search"] });
    },
  });
}
