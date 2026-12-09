import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

interface DashboardAuthContextValue {
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  getAuthHeaders: () => Record<string, string>;
}

const DashboardAuthContext = createContext<DashboardAuthContextValue | null>(null);

async function readDashboardAuthResponse(
  response: Response,
): Promise<{ authenticated: boolean; sessionToken?: string }> {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(`Dashboard authentication API returned an invalid response (HTTP ${response.status}).`);
  }
  const result = await response.json();
  if (typeof result.authenticated !== "boolean") {
    throw new Error("Dashboard authentication API returned an invalid response.");
  }
  return result;
}

export function DashboardAuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [checkedPath, setCheckedPath] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  useEffect(() => {
    if (pathname !== "/dashboard" && pathname !== "/dashboard/login") {
      setIsLoading(false);
      setCheckedPath(pathname);
      return;
    }

    let active = true;
    setIsLoading(true);
    fetch("/api/dashboard-auth", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Dashboard session check failed (HTTP ${response.status})`);
        return readDashboardAuthResponse(response);
      })
      .then(({ authenticated }) => {
        if (active) setIsAuthenticated(authenticated);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : "Unable to verify dashboard session.");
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

  const login = async (password: string) => {
    setAuthError(null);
    const response = await fetch("/api/dashboard-auth", {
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
      throw new Error(result?.error || `Unable to sign in (HTTP ${response.status})`);
    }

    const result = await readDashboardAuthResponse(response);
    if (!result.authenticated || !result.sessionToken) {
      throw new Error("Dashboard authentication was not confirmed by the server.");
    }
    setSessionToken(result.sessionToken);
    setIsAuthenticated(true);
    return true;
  };

  const logout = async () => {
    const response = await fetch("/api/dashboard-auth", {
      method: "DELETE",
      credentials: "include",
    });
    if (!response.ok) throw new Error("Unable to log out of the dashboard.");
    await readDashboardAuthResponse(response);
    setSessionToken(null);
    setIsAuthenticated(false);
  };

  const getAuthHeaders = () =>
    sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {};
  const isProtectedPath = pathname === "/dashboard" || pathname === "/dashboard/login";

  return (
    <DashboardAuthContext.Provider
      value={{
        isAuthenticated,
        isLoading: isProtectedPath && (isLoading || checkedPath !== pathname),
        authError,
        login,
        logout,
        getAuthHeaders,
      }}
    >
      {children}
    </DashboardAuthContext.Provider>
  );
}

export function useDashboardAuth() {
  const context = useContext(DashboardAuthContext);
  if (!context) throw new Error("useDashboardAuth must be used within DashboardAuthProvider");
  return context;
}
