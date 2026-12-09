import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const requestId = randomUUID();
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=30");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ status: "error", requestId, error: "Method not allowed" });
  }

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) {
    return res.status(503).json({
      status: "error",
      requestId,
      timestamp: new Date().toISOString(),
      checks: { supabase: "not_configured" },
    });
  }

  const start = Date.now();
  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from("departments").select("id").limit(1);
  const supabaseDurationMs = Date.now() - start;
  res.setHeader("Server-Timing", `supabase;dur=${supabaseDurationMs}`);

  if (error) {
    console.error(JSON.stringify({ event: "health_check", requestId, status: "degraded", supabaseDurationMs }));
    console.error(`Health check ${requestId} failed:`, error.message);
    return res.status(503).json({
      status: "degraded",
      requestId,
      timestamp: new Date().toISOString(),
      checks: { supabase: "unavailable", supabaseDurationMs },
    });
  }

  console.info(JSON.stringify({ event: "health_check", requestId, status: "ok", supabaseDurationMs }));
  return res.status(200).json({
    status: "ok",
    requestId,
    timestamp: new Date().toISOString(),
    checks: { supabase: "ok", supabaseDurationMs },
  });
}
