import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useLocation } from "react-router-dom";

interface AdminAuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  requireLogin: () => void;
  getAuthHeaders: () => Record<string, string>;
}

const AdminAuthContext = createContext<AdminAuthContextType | null>(null);

async function readAuthResponse(
  response: Response,
): Promise<{ authenticated: boolean; sessionToken?: string }> {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(
      `The admin authentication API returned a non-JSON response (HTTP ${response.status}). Verify that the Vercel function at /api/admin-auth is deployed.`,
    );
  }
  const result = await response.json();
  if (typeof result.authenticated !== "boolean") {
    throw new Error("Admin authentication API returned an invalid response.");
  }
  return result;
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [checkedPath, setCheckedPath] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  useEffect(() => {
    if (pathname !== "/manage-staff" && pathname !== "/admin/login") {
      setIsLoading(false);
      setCheckedPath(pathname);
      return;
    }

    let active = true;
    setIsLoading(true);

    fetch("/api/admin-auth", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Admin session check failed (HTTP ${response.status})`);
        }
        return readAuthResponse(response);
      })
      .then(({ authenticated }) => {
        if (active) setIsAuthenticated(authenticated);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setIsAuthenticated(false);
        setAuthError(
          error instanceof Error
            ? `${error.message}. You can still try signing in below.`
            : "Unable to verify the existing admin session. You can still try signing in below.",
        );
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
          setCheckedPath(pathname);
        }
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  const login = async (password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const response = await fetch("/api/admin-auth", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (response.status === 401) return false;
      if (!response.ok) {
        const result = response.headers.get("content-type")?.includes("application/json")
          ? await response.json().catch(() => null)
          : null;
        throw new Error(
          result?.error ||
            `The admin authentication API returned HTTP ${response.status} without a JSON error. Check Vercel function logs for /api/admin-auth and confirm ADMIN_PASSWORD is set for Production.`,
        );
      }

      const result = await readAuthResponse(response);
      if (!result.authenticated || typeof result.sessionToken !== "string") {
        throw new Error("Admin authentication was not confirmed by the server.");
      }
      setSessionToken(result.sessionToken);
      setIsAuthenticated(true);
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unable to sign in";
      setAuthError(`${message}. Check that the admin authentication API is deployed and configured.`);
      throw new Error(message);
    }
  };

  const logout = async () => {
    const response = await fetch("/api/admin-auth", {
      method: "DELETE",
      credentials: "include",
    });
    if (!response.ok) throw new Error("Unable to log out. Please try again.");
    await readAuthResponse(response);
    setSessionToken(null);
    setIsAuthenticated(false);
  };

  const requireLogin = () => {
    setSessionToken(null);
    setIsAuthenticated(false);
    setAuthError("Your admin session has expired. Please sign in again.");
  };

  const getAuthHeaders = () =>
    sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {};
  const isProtectedPath = pathname === "/manage-staff" || pathname === "/admin/login";

  return (
    <AdminAuthContext.Provider
      value={{
        isAuthenticated,
        isLoading: isProtectedPath && (isLoading || checkedPath !== pathname),
        authError,
        login,
        logout,
        requireLogin,
        getAuthHeaders,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
