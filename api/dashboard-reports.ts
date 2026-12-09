import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import {
  isValidAdminSession,
  isValidDashboardSession,
} from "../lib/adminSession.js";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidDate(value: unknown): value is string {
  return typeof value === "string" &&
    datePattern.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!isValidAdminSession(req) && !isValidDashboardSession(req)) {
    return res.status(401).json({ error: "Dashboard authentication required" });
  }

  const { from, to, departmentId, staffId } = req.query;
  if (
    !isValidDate(from) ||
    !isValidDate(to) ||
    from > to ||
    departmentId !== "all" && (typeof departmentId !== "string" || !uuidPattern.test(departmentId)) ||
    staffId !== "all" && (typeof staffId !== "string" || !uuidPattern.test(staffId))
  ) {
    return res.status(400).json({ error: "A valid date range and optional staff/department filters are required" });
  }

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) return res.status(503).json({ error: "Dashboard reports are not configured" });
  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let query = supabase
    .from("daily_reports")
    .select(`
      id,
      report_date,
      created_at,
      department_id,
      completed_tasks,
      blockers,
      uncompleted_tasks,
      staff_members(id, name),
      departments(id, name),
      report_entries(value, department_metrics(metric_name, metric_type, sort_order))
    `)
    .gte("report_date", from)
    .lte("report_date", to)
    .order("report_date", { ascending: false });

  if (departmentId !== "all") query = query.eq("department_id", departmentId);
  if (staffId !== "all") query = query.eq("staff_id", staffId);

  const { data, error } = await query;
  if (error) {
    console.error("Dashboard report lookup failed:", error.message);
    return res.status(500).json({ error: "Unable to load dashboard reports" });
  }

  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).json({ reports: data ?? [] });
}
