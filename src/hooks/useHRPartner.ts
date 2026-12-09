import { useQuery, useMutation } from "@tanstack/react-query";

const BASE_URL = '/api/hr-partner';

export interface HREmployee {
  id: number;
  code: string;
  first_names: string;
  last_name: string;
  full_name: string;
  email: string;
  department: string;
  position: string;
  is_active: boolean;
  avatar?: string;
}

export function useHREmployees(authHeaders: Record<string, string>) {
  return useQuery({
    queryKey: ["hr_employees"],
    queryFn: async () => {
      const response = await fetch(`${BASE_URL}/employees`, {
        method: 'GET',
        credentials: "include",
        headers: authHeaders,
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || `Unable to load HR Partner employees (HTTP ${response.status})`);
      }

      return await response.json() as HREmployee[];
    },
  });
}

export function useHRSubmit() {
  return useMutation({
    mutationFn: async (data: {
      staff_id: string;
      password: string;
      timesheet_date: string;
      timesheet_data: Array<{ start_time: string; end_time: string; notes: string }>;
    }) => {
      const response = await fetch(`${BASE_URL}/timeclock`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || `Unable to submit timesheet (HTTP ${response.status})`);
      return result as { success: boolean };
    }
  });
}
