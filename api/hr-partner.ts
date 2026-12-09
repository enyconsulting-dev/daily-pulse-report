import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { isValidAdminSession, requestIsSameOrigin } from "../lib/adminSession.js";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";
import { getStaffGlobalPassword, verifyStaffPassword } from "../lib/staffPassword.js";

type TimesheetEntry = { start_time: string; end_time: string; notes?: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const attemptsByIp = new Map<string, { count: number; startedAt: number }>();
const attemptWindowMs = 15 * 60 * 1000;
const maxAttempts = 10;

function isValidDate(value: unknown): value is string {
  return typeof value === "string" &&
    datePattern.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function getPath(req: VercelRequest): string {
  try {
    return new URL(req.url ?? "/", "https://daily-pulse.invalid").pathname;
  } catch {
    return "";
  }
}

function isValidTimesheet(body: unknown): body is {
  staff_id: string;
  password: string;
  timesheet_date: string;
  timesheet_data: TimesheetEntry[];
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const request = body as Record<string, unknown>;
  if (
    typeof request.staff_id !== "string" || !uuidPattern.test(request.staff_id) ||
    typeof request.password !== "string" || request.password.length < 1 || request.password.length > 256 ||
    !isValidDate(request.timesheet_date) ||
    !Array.isArray(request.timesheet_data) || request.timesheet_data.length < 1 || request.timesheet_data.length > 24
  ) return false;
  return request.timesheet_data.every((entry) =>
    !!entry && typeof entry === "object" &&
    typeof entry.start_time === "string" && timePattern.test(entry.start_time) &&
    typeof entry.end_time === "string" && timePattern.test(entry.end_time) &&
    entry.end_time > entry.start_time &&
    (entry.notes === undefined || typeof entry.notes === "string" && entry.notes.length <= 500)
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const path = getPath(req);
  if (path === "/api/hr-partner/employees" && req.method === "GET") {
    if (!isValidAdminSession(req)) return res.status(401).json({ error: "Admin authentication required" });
    const apiKey = process.env.HR_PARTNER_API_KEY;
    if (!apiKey) return res.status(503).json({ error: "HR Partner is not configured" });

    try {
      const response = await fetch("https://api.hrpartner.io/employees", {
        headers: { "x-api-key": apiKey },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        console.error(`HR Partner employee lookup failed (HTTP ${response.status})`);
        return res.status(502).json({ error: "Unable to load HR Partner employees" });
      }
      const employees = await response.json();
      res.setHeader("Cache-Control", "private, no-store");
      return res.status(200).json(employees);
    } catch (error) {
      console.error("HR Partner employee lookup failed:", error instanceof Error ? error.message : "Network error");
      return res.status(502).json({ error: "Unable to connect to HR Partner" });
    }
  }

  if (path === "/api/hr-partner/timeclock" && req.method === "POST") {
    if (!requestIsSameOrigin(req)) return res.status(403).json({ error: "Request origin is not allowed" });
    if (!isValidTimesheet(req.body)) return res.status(400).json({ error: "Timesheet data is invalid or incomplete" });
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
    if (!credentials) return res.status(503).json({ error: "Timesheet submission is not configured" });
    const supabase = createClient<Database>(credentials.url, credentials.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: staff, error: staffError } = await supabase
      .from("staff_members")
      .select("id, password_hash, is_active, employee_code")
      .eq("id", req.body.staff_id)
      .maybeSingle();

    if (staffError) {
      console.error("Timesheet staff lookup failed:", staffError.message);
      return res.status(500).json({ error: "Unable to validate timesheet submission" });
    }
    if (!staff?.is_active || (!staff.password_hash && !globalPassword.password)) return res.status(401).json({ error: "Staff credentials could not be verified" });
    if (!staff.employee_code) return res.status(409).json({ error: "No HR Partner employee code is configured for this staff member" });
    const employeeCode = staff.employee_code;

    let verification: Awaited<ReturnType<typeof verifyStaffPassword>>;
    try {
      verification = await verifyStaffPassword(req.body.password, staff.password_hash, globalPassword.password);
    } catch (error) {
      console.error("Timesheet password verification failed:", error instanceof Error ? error.message : "Unknown error");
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
        console.error("Timesheet password migration failed:", error.message);
        return res.status(500).json({ error: "Unable to securely update staff credentials" });
      }
    }

    const { data: existingTimesheet, error: existingError } = await supabase
      .from("timesheets")
      .select("id")
      .eq("staff_id", staff.id)
      .eq("timesheet_date", req.body.timesheet_date)
      .limit(1)
      .maybeSingle();
    if (existingError) {
      console.error("Timesheet duplicate check failed:", existingError.message);
      return res.status(500).json({ error: "Unable to check timesheet status" });
    }
    if (existingTimesheet) return res.status(409).json({ error: "A timesheet has already been submitted for this date" });

    const apiKey = process.env.HR_PARTNER_API_KEY;
    if (!apiKey) return res.status(503).json({ error: "HR Partner is not configured" });
    const externalResults = await Promise.all(req.body.timesheet_data.map(async (entry) => {
      const formData = new FormData();
      formData.append("employee_code", employeeCode);
      formData.append("start_time", `${req.body.timesheet_date} ${entry.start_time}`);
      formData.append("end_time", `${req.body.timesheet_date} ${entry.end_time}`);
      if (entry.notes) formData.append("notes", entry.notes);
      try {
        const response = await fetch("https://api.hrpartner.io/timeclock", {
          method: "POST",
          headers: { "x-api-key": apiKey },
          body: formData,
          signal: AbortSignal.timeout(8000),
        });
        return response.ok;
      } catch {
        return false;
      }
    }));
    if (externalResults.some((success) => !success)) {
      console.error("One or more HR Partner timesheet entries failed");
      return res.status(502).json({ error: "HR Partner could not accept all timesheet entries. Contact an administrator before retrying." });
    }

    const { error: saveError } = await supabase.from("timesheets").insert(
      req.body.timesheet_data.map((entry) => ({
        staff_id: staff.id,
        timesheet_date: req.body.timesheet_date,
        start_time: `${req.body.timesheet_date} ${entry.start_time}`,
        end_time: `${req.body.timesheet_date} ${entry.end_time}`,
        notes: entry.notes || null,
      })),
    );
    if (saveError) {
      console.error("Timesheet history save failed after HR Partner accepted entries:", saveError.message);
      return res.status(500).json({ error: "HR Partner accepted the timesheet, but its local status could not be recorded. Contact an administrator." });
    }
    return res.status(200).json({ success: true });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(404).json({ error: "HR Partner route not found" });
}
