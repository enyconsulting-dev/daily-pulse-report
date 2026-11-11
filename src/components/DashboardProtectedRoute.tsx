import { Navigate, useLocation } from "react-router-dom";
import { useDashboardAuth } from "@/contexts/DashboardAuthContext";

export default function DashboardProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useDashboardAuth();
  const location = useLocation();

  if (isLoading) {
    return <div className="container py-8 text-center text-muted-foreground">Checking dashboard access…</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/dashboard/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
