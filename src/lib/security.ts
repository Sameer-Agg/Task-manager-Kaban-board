import { createAdminClient } from '@/lib/supabase/admin';
import type { UserRole } from '@/types/database';

const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Validates that the acting profile is active and holds an allowed role.
 * In single-admin mode, the workspace admin placeholder ID is always permitted
 * for admin-allowed actions.
 */
export async function validateActorRole(
  actorId: string | null | undefined,
  allowedRoles: UserRole[]
): Promise<{ ok: boolean; error?: string; status?: number }> {
  if (!actorId || actorId === PLACEHOLDER_ID) {
    if (allowedRoles.includes('admin')) {
      return { ok: true };
    }
    return { ok: false, error: 'Insufficient permissions for this action.', status: 403 };
  }

  const supabase = createAdminClient();
  const { data: actor, error } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', actorId)
    .maybeSingle();

  if (error || !actor) {
    return { ok: false, error: 'Actor profile not found.', status: 403 };
  }

  if (!actor.is_active) {
    return { ok: false, error: 'Inactive users cannot perform this action.', status: 403 };
  }

  if (!allowedRoles.includes(actor.role as UserRole)) {
    return { ok: false, error: 'Insufficient permissions for this action.', status: 403 };
  }

  return { ok: true };
}
