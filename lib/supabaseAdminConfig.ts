export interface SupabaseAdminCredentials {
  url: string;
  key: string;
}

export function getSupabaseAdminCredentials(): SupabaseAdminCredentials | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) return null;
  return { url, key };
}
