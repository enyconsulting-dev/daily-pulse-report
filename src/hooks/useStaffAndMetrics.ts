import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useDepartments() {
  return useQuery({
    queryKey: ["departments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("departments")
        .select("*")
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useAllStaffMembers() {
  return useQuery({
    queryKey: ["all_staff_members"],
    queryFn: async () => {
      const response = await fetch("/api/staff-directory");
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || `Unable to load staff directory (HTTP ${response.status})`);
      }
      if (!Array.isArray(result?.staff)) throw new Error("Staff directory API returned an invalid response");
      return result.staff as Array<{
        id: string;
        name: string;
        is_active: boolean;
        assigned_departments: Array<{ id: string; name: string }>;
      }>;
    },
    staleTime: 60_000,
  });
}

export function useDepartmentMetrics(departmentId?: string) {
  return useQuery({
    queryKey: ["department_metrics", departmentId],
    enabled: !!departmentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("department_metrics")
        .select("*")
        .eq("department_id", departmentId!)
        .order("sort_order");
      if (error) throw error;
      return data;
    },
  });
}

export function useReportStatus(staffId?: string, reportDate?: string, password?: string) {
  return useQuery({
    queryKey: ["report_status", staffId, reportDate, !!password],
    enabled: !!staffId && !!reportDate && !!password,
    queryFn: async () => {
      const response = await fetch("/api/report-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staff_id: staffId, report_date: reportDate, password }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || `Unable to load report status (HTTP ${response.status})`);
      if (!Array.isArray(result?.reports) || typeof result?.timesheet_submitted !== "boolean") {
        throw new Error("Report status API returned an invalid response");
      }
      return result as { reports: Array<{ department_id: string }>; timesheet_submitted: boolean };
    },
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
}
