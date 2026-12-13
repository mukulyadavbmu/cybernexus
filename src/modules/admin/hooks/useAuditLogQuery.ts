import { useQuery } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase";
import { adminAuditService } from "@/modules/admin/services/adminAuditService";

export const adminKeys = {
  all: ["admin"] as const,
  auditEvents: (limit: number) => [...adminKeys.all, "audit-events", limit] as const,
};

export function useAuditLogQuery(limit = 50) {
  const configured = isSupabaseConfigured();
  return useQuery({
    queryKey: adminKeys.auditEvents(limit),
    queryFn: () => adminAuditService.listRecentAuditEvents(limit),
    enabled: configured,
  });
}
