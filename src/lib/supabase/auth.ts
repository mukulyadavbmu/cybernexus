import type { TypedSupabaseClient } from "@/lib/supabase/client";
import type { AppRoleKey, ProfileRow } from "@/lib/supabase/types";

const KNOWN_ROLES: ReadonlySet<string> = new Set<AppRoleKey>(["learner", "administrator"]);

function isKnownRoleKey(value: string): value is AppRoleKey {
  return KNOWN_ROLES.has(value);
}

/**
 * Fetches the authenticated user's profile row from public.profiles.
 */
export async function fetchProfileByUserId(
  client: TypedSupabaseClient,
  userId: string
): Promise<ProfileRow | null> {
  const { data, error } = await client
    .from("profiles")
    .select("id, display_name, timezone, avatar_path, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load user profile: ${error.message}`);
  }

  return data;
}

/**
 * Fetches the authenticated user's assigned application roles from user_roles + roles.
 */
export async function fetchRolesByUserId(
  client: TypedSupabaseClient,
  userId: string
): Promise<AppRoleKey[]> {
  const { data, error } = await client
    .from("user_roles")
    .select("role_id, roles(key)")
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Failed to load user roles: ${error.message}`);
  }

  const roles: AppRoleKey[] = [];
  for (const row of data) {
    if (isKnownRoleKey(row.roles.key)) {
      roles.push(row.roles.key);
    }
  }

  return roles;
}
