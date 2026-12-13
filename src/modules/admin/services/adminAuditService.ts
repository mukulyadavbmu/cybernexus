import {
  requireSupabaseClient,
  type AuditEventRow,
  type TypedSupabaseClient,
} from "@/lib/supabase";

export interface AdminAuditService {
  listRecentAuditEvents: (limit?: number) => Promise<AuditEventRow[]>;
}

/**
 * Creates a service for reading platform audit events (administrator RLS-restricted).
 */
export function createAdminAuditService(
  getClient: () => TypedSupabaseClient = requireSupabaseClient
): AdminAuditService {
  return {
    async listRecentAuditEvents(limit = 50): Promise<AuditEventRow[]> {
      const client = getClient();
      const { data, error } = await client
        .from("audit_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) {
        throw new Error(`Failed to load audit events: ${error.message}`);
      }
      return data;
    },
  };
}

export const adminAuditService = createAdminAuditService();
