import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { requestIsSameOrigin } from "../lib/adminSession.js";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";
import { getStaffGlobalPassword, verifyStaffPassword } from "../lib/staffPassword.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const attemptsByIp = new Map<string, { count: number; startedAt: number }>();
const attemptWindowMs = 15 * 60 * 1000;
const maxAttempts = 10;

function isValidDate(value: unknown): value is string {
  return typeof value === "string" &&
    datePattern.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!requestIsSameOrigin(req)) return res.status(403).json({ error: "Request origin is not allowed" });

  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (
    typeof body.staff_id !== "string" || !uuidPattern.test(body.staff_id) ||
    !isValidDate(body.report_date) ||
    typeof body.password !== "string" || body.password.length < 1 || body.password.length > 256
  ) {
    return res.status(400).json({ error: "Valid staff credentials and report date are required" });
  }
  const globalPassword = getStaffGlobalPassword();
  if (globalPassword.error) return res.status(503).json({ error: globalPassword.error });

  const ip = req.headers["x-forwarded-for"]?.toString().split(",").pop()?.trim() || "unknown";
  const now = Date.now();
  for (const [key, record] of attemptsByIp) {
    if (now - record.startedAt >= attemptWindowMs) attemptsByIp.delete(key);
  }
  if (attemptsByIp.size > 5000) {
    const oldestIp = attemptsByIp.keys().next().value;
    if (oldestIp) attemptsByIp.delete(oldestIp);
  }
  const current = attemptsByIp.get(ip);
  if (current && now - current.startedAt < attemptWindowMs && current.count >= maxAttempts) {
    res.setHeader("Retry-After", String(Math.ceil(attemptWindowMs / 1000)));
    return res.status(429).json({ error: "Too many password attempts. Try again in 15 minutes." });
  }

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) return res.status(503).json({ error: "Report status is not configured" });
  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: staff, error: staffError } = await supabase
    .from("staff_members")
    .select("id, password_hash, is_active")
    .eq("id", body.staff_id)
    .maybeSingle();

  if (staffError) {
    console.error("Report status staff lookup failed:", staffError.message);
    return res.status(500).json({ error: "Unable to load report status" });
  }
  if (!staff?.is_active || (!staff.password_hash && !globalPassword.password)) return res.status(401).json({ error: "Staff credentials could not be verified" });

  let verification: Awaited<ReturnType<typeof verifyStaffPassword>>;
  try {
    verification = await verifyStaffPassword(body.password, staff.password_hash, globalPassword.password);
  } catch (error) {
    console.error("Report status password verification failed:", error instanceof Error ? error.message : "Unknown error");
    return res.status(500).json({ error: "Unable to verify staff password" });
  }
  if (!verification.valid) {
    attemptsByIp.set(ip, {
      count: (current?.count ?? 0) + 1,
      startedAt: current?.startedAt ?? now,
    });
    return res.status(401).json({ error: "Staff credentials could not be verified" });
  }
  attemptsByIp.delete(ip);

  if (verification.upgradedHash) {
    const { error } = await supabase.from("staff_members").update({ password_hash: verification.upgradedHash }).eq("id", staff.id);
    if (error) {
      console.error("Report status password migration failed:", error.message);
      return res.status(500).json({ error: "Unable to securely update staff credentials" });
    }
  }

  const [{ data: reports, error: reportsError }, { data: timesheet, error: timesheetError }] = await Promise.all([
    supabase.from("daily_reports").select("department_id").eq("staff_id", staff.id).eq("report_date", body.report_date),
    supabase.from("timesheets").select("id").eq("staff_id", staff.id).eq("timesheet_date", body.report_date).limit(1).maybeSingle(),
  ]);
  if (reportsError || timesheetError) {
    console.error("Report status lookup failed:", reportsError?.message ?? timesheetError?.message);
    return res.status(500).json({ error: "Unable to load report status" });
  }

  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).json({
    reports: reports ?? [],
    timesheet_submitted: Boolean(timesheet),
  });
}
