import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Database } from "../src/integrations/supabase/types";
import { isValidAdminSession, requestIsSameOrigin } from "../lib/adminSession.js";
import { getSupabaseAdminCredentials } from "../lib/supabaseAdminConfig.js";
import { hashStaffPassword } from "../lib/staffPassword.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuidList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 50 &&
    value.every((id) => typeof id === "string" && uuidPattern.test(id)) &&
    new Set(value).size === value.length;
}

function isValidPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 256;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method || "")) {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (req.method !== "GET" && !requestIsSameOrigin(req)) {
    return res.status(403).json({ error: "Request origin is not allowed" });
  }
  if (!isValidAdminSession(req)) {
    return res.status(401).json({ error: "Admin authentication required" });
  }

  const credentials = getSupabaseAdminCredentials();
  if (!credentials) {
    console.error("Staff management requires a Supabase URL and server-only admin key");
    return res.status(503).json({
      error: "Staff management is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY in the server environment, then redeploy.",
    });
  }

  const supabase = createClient<Database>(credentials.url, credentials.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (req.method === "GET") {
    const [{ data: staff, error: staffError }, { data: assignments, error: assignmentError }] = await Promise.all([
      supabase.from("staff_members").select("id, name, email, employee_code, is_active, password_hash").order("name"),
      supabase.from("staff_department_assignments").select("staff_id, departments(id, name)"),
    ]);
    if (staffError || assignmentError) {
      console.error("Staff list failed:", staffError?.message ?? assignmentError?.message);
      return res.status(500).json({ error: "Unable to load staff members" });
    }

    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({
      staff: (staff ?? []).map((member) => ({
        id: member.id,
        name: member.name,
        email: member.email,
        employee_code: member.employee_code,
        is_active: member.is_active,
        has_password: Boolean(member.password_hash),
        assigned_departments: (assignments ?? [])
          .filter((assignment) => assignment.staff_id === member.id)
          .map((assignment) => assignment.departments)
          .filter((department): department is { id: string; name: string } => !!department),
      })),
    });
  }

 if (req.method === "POST") {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (
    typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 160 ||
    (typeof body.email !== "string" && body.email !== null && body.email !== undefined) ||
    (typeof body.employee_code !== "string" && body.employee_code !== null && body.employee_code !== undefined) ||
    typeof body.password !== "string" || body.password.length < 3 ||
    !isUuidList(body.department_ids)
  ) {
    return res.status(400).json({ error: "Name, valid departments, and a password of at least 3 characters are required" });
  }


    const { data: departments, error: departmentsError } = await supabase
      .from("departments").select("id").in("id", body.department_ids);
    if (departmentsError) {
      console.error("Staff department validation failed:", departmentsError.message);
      return res.status(500).json({ error: "Unable to validate staff departments" });
    }
    if (departments?.length !== body.department_ids.length) {
      return res.status(400).json({ error: "One or more departments do not exist" });
    }

    const passwordHash = await hashStaffPassword(body.password);
    const { data: staff, error: staffError } = await supabase
      .from("staff_members")
      .insert({
        name: body.name.trim(),
        email: body.email?.trim() || null,
        employee_code: body.employee_code?.trim() || null,
        password_hash: passwordHash,
      })
      .select("id")
      .single();

    if (staffError) {
      console.error("Staff creation failed:", staffError.message);
      return res.status(500).json({ error: "Unable to create staff member" });
    }

    const { error: assignmentError } = await supabase.from("staff_department_assignments").insert(
      body.department_ids.map((departmentId: string) => ({ staff_id: staff.id, department_id: departmentId })),
    );
    if (assignmentError) {
      const { error: cleanupError } = await supabase.from("staff_members").delete().eq("id", staff.id);
      if (cleanupError) console.error("Failed to clean up incomplete staff record:", cleanupError.message);
      console.error("Staff department assignment failed:", assignmentError.message);
      return res.status(500).json({ error: "Unable to assign departments to staff member" });
    }

    return res.status(201).json({ id: staff.id });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const staffId = req.method === "DELETE" ? req.query.id : body.id;
  if (typeof staffId !== "string" || !uuidPattern.test(staffId)) {
    return res.status(400).json({ error: "A valid staff ID is required" });
  }

  if (req.method === "PATCH") {
    if (
      typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 160 ||
      typeof body.email !== "string" && body.email !== null ||
      typeof body.employee_code !== "string" && body.employee_code !== null ||
      typeof body.is_active !== "boolean" ||
      !isUuidList(body.department_ids) ||
      body.password !== undefined && body.password !== null && !isValidPassword(body.password)
    ) {
      return res.status(400).json({ error: "Valid staff details, active status, departments, and optional password are required" });
    }

    const { data: departments, error: departmentsError } = await supabase
      .from("departments").select("id").in("id", body.department_ids);
    if (departmentsError) {
      console.error("Staff department validation failed:", departmentsError.message);
      return res.status(500).json({ error: "Unable to validate staff departments" });
    }
    if (departments?.length !== body.department_ids.length) {
      return res.status(400).json({ error: "One or more departments do not exist" });
    }

    const update: Database["public"]["Tables"]["staff_members"]["Update"] = {
      name: body.name.trim(),
      email: body.email?.trim() || null,
      employee_code: body.employee_code?.trim() || null,
      is_active: body.is_active,
    };
    if (typeof body.password === "string") update.password_hash = await hashStaffPassword(body.password);

    const { error: updateError } = await supabase.from("staff_members").update(update).eq("id", staffId);
    if (updateError) {
      console.error("Staff update failed:", updateError.message);
      return res.status(500).json({ error: "Unable to update staff member" });
    }

    const { error: deleteAssignmentsError } = await supabase
      .from("staff_department_assignments").delete().eq("staff_id", staffId);
    if (deleteAssignmentsError) {
      console.error("Staff department update failed:", deleteAssignmentsError.message);
      return res.status(500).json({ error: "Staff details were updated, but departments could not be changed" });
    }
    const { error: insertAssignmentsError } = await supabase.from("staff_department_assignments").insert(
      body.department_ids.map((departmentId: string) => ({ staff_id: staffId, department_id: departmentId })),
    );
    if (insertAssignmentsError) {
      console.error("Staff department assignment failed:", insertAssignmentsError.message);
      return res.status(500).json({ error: "Staff details were updated, but department assignments could not be saved" });
    }
    return res.status(200).json({ updated: true });
  }

  const { data, error } = await supabase
    .from("staff_members")
    .delete()
    .eq("id", staffId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Staff deletion failed:", error.message);
    return res.status(500).json({ error: "Unable to delete staff member" });
  }
  if (!data) return res.status(404).json({ error: "Staff member not found" });

  return res.status(200).json({ deleted: true });
}
