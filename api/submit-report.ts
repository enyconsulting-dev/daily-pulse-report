import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { requestIsSameOrigin } from "../lib/adminSession.js";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";
import { getStaffGlobalPassword, verifyStaffPassword } from "../lib/staffPassword.js";
import { buildGoogleChatNotification } from "../lib/googleChatNotification.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const maxNotesLength = 5000;
const attemptWindowMs = 15 * 60 * 1000;
const maxAttempts = 10;
const attemptsByIp = new Map<string, { count: number; startedAt: number }>();

type ReportRequest = {
  staff_id: string;
  department_id: string;
  report_date: string;
  password: string;
  completed_tasks: string;
  blockers: string;
  uncompleted_tasks: string;
  entries: Array<{ metric_id: string; value: number }>;
};

function isReportRequest(body: unknown): body is ReportRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const request = body as Record<string, unknown>;
  if (
    typeof request.staff_id !== "string" || !uuidPattern.test(request.staff_id) ||
    typeof request.department_id !== "string" || !uuidPattern.test(request.department_id) ||
    typeof request.report_date !== "string" || !datePattern.test(request.report_date) ||
    Number.isNaN(Date.parse(`${request.report_date}T00:00:00Z`)) ||
    new Date(`${request.report_date}T00:00:00Z`).toISOString().slice(0, 10) !== request.report_date ||
    typeof request.password !== "string" || request.password.length < 1 || request.password.length > 256 ||
    !["completed_tasks", "blockers", "uncompleted_tasks"].every((key) =>
      typeof request[key] === "string" && (request[key] as string).length <= maxNotesLength
    ) ||
    !Array.isArray(request.entries) || request.entries.length < 1 || request.entries.length > 60
  ) return false;

  return request.entries.every((entry) =>
    !!entry &&
    typeof entry === "object" &&
    typeof entry.metric_id === "string" &&
    uuidPattern.test(entry.metric_id) &&
    typeof entry.value === "number" &&
    Number.isFinite(entry.value) &&
    entry.value >= 0
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!requestIsSameOrigin(req)) return res.status(403).json({ error: "Request origin is not allowed" });
  if (!isReportRequest(req.body)) return res.status(400).json({ error: "Report data is invalid or incomplete" });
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
  const currentAttempts = attemptsByIp.get(ip);
  if (currentAttempts && now - currentAttempts.startedAt < attemptWindowMs && currentAttempts.count >= maxAttempts) {
    res.setHeader("Retry-After", String(Math.ceil(attemptWindowMs / 1000)));
    return res.status(429).json({ error: "Too many report password attempts. Try again in 15 minutes." });
  }

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) return res.status(503).json({ error: "Report submission is not configured" });
  const request = req.body;
  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [{ data: staff, error: staffError }, { data: assignment, error: assignmentError }, { data: metrics, error: metricsError }, { data: department, error: departmentError }] =
    await Promise.all([
      supabase.from("staff_members").select("id, name, is_active, password_hash, employee_code").eq("id", request.staff_id).maybeSingle(),
      supabase.from("staff_department_assignments").select("staff_id").eq("staff_id", request.staff_id).eq("department_id", request.department_id).maybeSingle(),
      supabase.from("department_metrics").select("id, metric_name, metric_type").eq("department_id", request.department_id).in("id", request.entries.map((entry) => entry.metric_id)),
      supabase.from("departments").select("name").eq("id", request.department_id).maybeSingle(),
    ]);

  if (staffError || assignmentError || metricsError || departmentError) {
    console.error("Report validation query failed:", staffError?.message ?? assignmentError?.message ?? metricsError?.message ?? departmentError?.message);
    return res.status(500).json({ error: "Unable to validate report submission" });
  }
  if (!staff?.is_active || !assignment) return res.status(403).json({ error: "This staff member is not assigned to the selected department" });
  if (!staff.password_hash && !globalPassword.password) return res.status(409).json({ error: "A reporting password has not been configured. Please contact an administrator." });
  if (!metrics || metrics.length !== request.entries.length || new Set(request.entries.map((entry) => entry.metric_id)).size !== request.entries.length) {
    return res.status(400).json({ error: "One or more submitted metrics are invalid for this department" });
  }
  const metricById = new Map(metrics.map((metric) => [metric.id, metric]));
  if (request.entries.some((entry) => {
    const metric = metricById.get(entry.metric_id);
    return !metric || (metric.metric_type === "percentage" && entry.value > 100);
  })) {
    return res.status(400).json({ error: "Metric values are outside the allowed range" });
  }

  let verification: Awaited<ReturnType<typeof verifyStaffPassword>>;
  try {
    verification = await verifyStaffPassword(request.password, staff.password_hash, globalPassword.password);
  } catch (error) {
    console.error("Report password verification failed:", error instanceof Error ? error.message : "Unknown error");
    return res.status(500).json({ error: "Unable to verify staff password" });
  }
  if (!verification.valid) {
    attemptsByIp.set(ip, {
      count: (currentAttempts?.count ?? 0) + 1,
      startedAt: currentAttempts?.startedAt ?? now,
    });
    return res.status(401).json({ error: "Incorrect password" });
  }
  attemptsByIp.delete(ip);
  if (verification.upgradedHash) {
    const { error } = await supabase.from("staff_members").update({ password_hash: verification.upgradedHash }).eq("id", staff.id);
    if (error) {
      console.error("Legacy staff password upgrade failed:", error.message);
      return res.status(500).json({ error: "Unable to securely update staff credentials" });
    }
  }

  const { data: report, error: reportError } = await supabase
    .from("daily_reports")
    .insert({
      staff_id: staff.id,
      department_id: request.department_id,
      report_date: request.report_date,
      completed_tasks: request.completed_tasks,
      blockers: request.blockers,
      uncompleted_tasks: request.uncompleted_tasks,
    })
    .select("id")
    .single();

  if (reportError) {
    if (reportError.code === "23505") return res.status(409).json({ error: "A report has already been submitted for this date and department" });
    console.error("Report insert failed:", reportError.message);
    return res.status(500).json({ error: "Unable to save report" });
  }

  const { error: entriesError } = await supabase.from("report_entries").insert(
    request.entries.map((entry) => ({
      report_id: report.id,
      metric_id: entry.metric_id,
      value: entry.value,
    })),
  );
  if (entriesError) {
    const { error: cleanupError } = await supabase.from("daily_reports").delete().eq("id", report.id);
    if (cleanupError) console.error("Failed to clean up incomplete report:", cleanupError.message);
    console.error("Report entries insert failed:", entriesError.message);
    return res.status(500).json({ error: "Unable to save all report metrics" });
  }

  let notificationSent = false;
  const webhookUrl = process.env.GOOGLE_CHAT_WEBHOOK_URL;
  let validWebhookUrl = false;
  if (webhookUrl) {
    try {
      const parsedWebhookUrl = new URL(webhookUrl);
      validWebhookUrl = parsedWebhookUrl.protocol === "https:" && parsedWebhookUrl.hostname === "chat.googleapis.com";
    } catch {
      validWebhookUrl = false;
    }
  }
  if (webhookUrl && validWebhookUrl) {
    try {
      const notification = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildGoogleChatNotification({
          staffName: staff.name,
          departmentName: department?.name ?? "Unknown",
          reportDate: request.report_date,
          completedTasks: request.completed_tasks,
          blockers: request.blockers,
          nextPriorities: request.uncompleted_tasks,
          metrics: request.entries.map((entry) => ({
            metric_name: metricById.get(entry.metric_id)?.metric_name ?? "Metric",
            metric_type: metricById.get(entry.metric_id)?.metric_type ?? "number",
            value: entry.value,
          })),
        })),
        signal: AbortSignal.timeout(5000),
      });
      notificationSent = notification.ok;
      if (!notification.ok) console.error(`Google Chat notification failed (HTTP ${notification.status})`);
    } catch (error) {
      console.error("Google Chat notification failed:", error instanceof Error ? error.message : "Network error");
    }
  } else if (webhookUrl) {
    console.error("Google Chat webhook was not sent: configured URL must use chat.googleapis.com");
  } else {
    console.error("Google Chat notification was not sent: GOOGLE_CHAT_WEBHOOK_URL is not configured");
  }

  return res.status(201).json({ id: report.id, notificationSent });
}
