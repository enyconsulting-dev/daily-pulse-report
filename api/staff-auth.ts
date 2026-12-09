import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { requestIsSameOrigin } from "../lib/adminSession.js";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";
import { getStaffGlobalPassword, verifyStaffPassword } from "../lib/staffPassword.js";

const attemptWindowMs = 15 * 60 * 1000;
const maxAttempts = 10;
const attemptsByIp = new Map<string, { count: number; startedAt: number }>();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRateLimited(ip: string, now: number): boolean {
  for (const [key, record] of attemptsByIp) {
    if (now - record.startedAt >= attemptWindowMs) attemptsByIp.delete(key);
  }
  const current = attemptsByIp.get(ip);
  if (current && now - current.startedAt < attemptWindowMs && current.count >= maxAttempts) return true;
  if (!current || now - current.startedAt >= attemptWindowMs) {
    attemptsByIp.set(ip, { count: 0, startedAt: now });
  }
  return false;
}

function recordFailure(ip: string, now: number) {
  const current = attemptsByIp.get(ip);
  attemptsByIp.set(ip, {
    count: (current?.count ?? 0) + 1,
    startedAt: current?.startedAt ?? now,
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!requestIsSameOrigin(req)) return res.status(403).json({ error: "Request origin is not allowed" });

  const ip = req.headers["x-forwarded-for"]?.toString().split(",").pop()?.trim() || "unknown";
  if (attemptsByIp.size > 5000) {
    const oldestIp = attemptsByIp.keys().next().value;
    if (oldestIp) attemptsByIp.delete(oldestIp);
  }
  const now = Date.now();
  if (isRateLimited(ip, now)) {
    res.setHeader("Retry-After", String(Math.ceil(attemptWindowMs / 1000)));
    return res.status(429).json({ error: "Too many password attempts. Try again in 15 minutes." });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (
    typeof body.staff_id !== "string" ||
    !uuidPattern.test(body.staff_id) ||
    typeof body.password !== "string" ||
    body.password.length < 1 ||
    body.password.length > 256
  ) {
    return res.status(400).json({ error: "A valid staff member and password are required" });
  }
  const globalPassword = getStaffGlobalPassword();
  if (globalPassword.error) return res.status(503).json({ error: globalPassword.error });

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) return res.status(503).json({ error: "Staff password verification is not configured" });

  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: staff, error } = await supabase
    .from("staff_members")
    .select("id, password_hash, is_active")
    .eq("id", body.staff_id)
    .maybeSingle();

  if (error) {
    console.error("Staff password lookup failed:", error.message);
    return res.status(500).json({ error: "Unable to verify staff password" });
  }
  if (!staff?.is_active) return res.status(401).json({ error: "Staff member is unavailable" });
  if (!staff.password_hash && !globalPassword.password) {
    return res.status(409).json({ error: "A reporting password has not been configured. Please contact an administrator." });
  }

  let verification: Awaited<ReturnType<typeof verifyStaffPassword>>;
  try {
    verification = await verifyStaffPassword(body.password, staff.password_hash, globalPassword.password);
  } catch (verificationError) {
    console.error("Staff password verification failed:", verificationError instanceof Error ? verificationError.message : "Unknown error");
    return res.status(500).json({ error: "Unable to verify staff password" });
  }

  if (!verification.valid) {
    recordFailure(ip, now);
    return res.status(401).json({ error: "Incorrect password" });
  }
  attemptsByIp.delete(ip);

  if (verification.upgradedHash) {
    const { error: upgradeError } = await supabase
      .from("staff_members")
      .update({ password_hash: verification.upgradedHash })
      .eq("id", staff.id);
    if (upgradeError) {
      console.error("Legacy staff password upgrade failed:", upgradeError.message);
      return res.status(500).json({ error: "Password verified, but secure credential migration failed. Please try again." });
    }
  }

  return res.status(200).json({ verified: true });
}
