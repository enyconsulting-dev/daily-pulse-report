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
import ReportForm from "./pages/ReportForm";
import Dashboard from "./pages/Dashboard";
import ManageStaff from "./pages/ManageStaff";
import AdminLogin from "./pages/AdminLogin";
import DashboardLogin from "./pages/DashboardLogin";
import NotFound from "./pages/NotFound";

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
          </DashboardAuthProvider>
        </AdminAuthProvider>
      </BrowserRouter>
    </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
