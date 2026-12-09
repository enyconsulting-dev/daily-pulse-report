import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) {
    return res.status(503).json({ error: "Staff directory is temporarily unavailable" });
  }

  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [{ data: staff, error: staffError }, { data: assignments, error: assignmentError }] = await Promise.all([
    supabase.from("staff_members").select("id, name, is_active").eq("is_active", true).order("name"),
    supabase.from("staff_department_assignments").select("staff_id, departments(id, name)"),
  ]);

  if (staffError || assignmentError) {
    console.error("Staff directory lookup failed:", staffError?.message ?? assignmentError?.message);
    return res.status(500).json({ error: "Unable to load the staff directory" });
  }

  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  return res.status(200).json({
    staff: (staff ?? []).map((member) => ({
      id: member.id,
      name: member.name,
      is_active: member.is_active,
      assigned_departments: (assignments ?? [])
        .filter((assignment) => assignment.staff_id === member.id)
        .map((assignment) => assignment.departments)
        .filter((department): department is { id: string; name: string } => !!department),
    })),
  });
}
