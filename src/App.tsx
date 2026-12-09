import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AdminAuthProvider } from "@/contexts/AdminAuthContext";
import { DashboardAuthProvider } from "@/contexts/DashboardAuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import DashboardProtectedRoute from "@/components/DashboardProtectedRoute";
import { ThemeProvider } from "@/components/ThemeProvider";
const ReportForm = lazy(() => import("./pages/ReportForm"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ManageStaff = lazy(() => import("./pages/ManageStaff"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const DashboardLogin = lazy(() => import("./pages/DashboardLogin"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AdminAuthProvider>
          <DashboardAuthProvider>
          <Suspense fallback={<div className="container py-8 text-center text-muted-foreground">Loading page…</div>}>
            <Routes>
              <Route path="/" element={<ReportForm />} />
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/dashboard/login" element={<DashboardLogin />} />
              <Route
                path="/dashboard"
                element={
                  <DashboardProtectedRoute>
                    <Dashboard />
                  </DashboardProtectedRoute>
                }
              />
              <Route
                path="/manage-staff"
                element={
                  <ProtectedRoute>
                    <ManageStaff />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          </DashboardAuthProvider>
        </AdminAuthProvider>
      </BrowserRouter>
    </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
