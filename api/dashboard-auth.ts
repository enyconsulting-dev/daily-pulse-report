import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  clearDashboardSessionCookie,
  createDashboardSessionCookie,
  createDashboardSessionToken,
  dashboardPasswordMatches,
  getDashboardPassword,
  getDashboardSessionSecret,
  isSecureRequest,
  isValidDashboardSession,
  requestIsSameOrigin,
} from "../lib/adminSession.js";

const attemptsByIp = new Map<string, { count: number; startedAt: number }>();
const attemptWindowMs = 15 * 60 * 1000;
const maxAttempts = 10;

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  const secret = getDashboardSessionSecret();
  if (!secret || !getDashboardPassword()) {
    if (req.method === "GET") return res.status(200).json({ authenticated: false });
    return res.status(503).json({
      error: "Dashboard access is not configured. Set DASHBOARD_PASSWORD in the Vercel Production environment and redeploy.",
    });
  }

  if (req.method === "GET") {
    return res.status(200).json({ authenticated: isValidDashboardSession(req) });
  }

  if (!requestIsSameOrigin(req)) {
    return res.status(403).json({ error: "Request origin is not allowed" });
  }

  if (req.method === "POST") {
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
      return res.status(429).json({ error: "Too many sign-in attempts. Try again in 15 minutes." });
    }
    const password = req.body?.password;
    if (typeof password !== "string" || password.length > 256 || !dashboardPasswordMatches(password)) {
      attemptsByIp.set(ip, {
        count: (current?.count ?? 0) + 1,
        startedAt: current?.startedAt ?? now,
      });
      return res.status(401).json({ error: "Incorrect dashboard password" });
    }
    attemptsByIp.delete(ip);

    res.setHeader("Set-Cookie", createDashboardSessionCookie(secret, isSecureRequest(req)));
    return res.status(200).json({
      authenticated: true,
      sessionToken: createDashboardSessionToken(secret),
    });
  }

  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", clearDashboardSessionCookie(isSecureRequest(req)));
    return res.status(200).json({ authenticated: false });
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
}
