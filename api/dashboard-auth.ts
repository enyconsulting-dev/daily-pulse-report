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

export default function handler(req: VercelRequest, res: VercelResponse) {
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
    if (!dashboardPasswordMatches(req.body?.password)) {
      return res.status(401).json({ error: "Incorrect dashboard password" });
    }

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
