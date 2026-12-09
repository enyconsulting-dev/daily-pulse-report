import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDepartments } from "@/hooks/useStaffAndMetrics";
import { useHREmployees, HREmployee } from "@/hooks/useHRPartner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, UserX, UserCheck, Edit2, Save, X, Loader2, Trash2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import ManageDepartmentMetrics from "@/components/ManageDepartmentMetrics";
import { useLocation, useNavigate } from "react-router-dom";
import { useAdminAuth } from "@/contexts/AdminAuthContext";

export default function ManageStaff() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { requireLogin, getAuthHeaders } = useAdminAuth();
  const { data: departments } = useDepartments();
  const { data: allStaff } = useQuery({
    queryKey: ["admin_staff_members"],
    queryFn: async () => {
      const response = await fetch("/api/staff", { credentials: "include", headers: getAuthHeaders() });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        requireLogin();
        navigate("/admin/login", { state: { from: location }, replace: true });
        throw new Error("Your admin session expired. Sign in again.");
      }
      if (!response.ok) throw new Error(result?.error || "Unable to load staff members");
      if (!Array.isArray(result?.staff)) throw new Error("Staff API returned an invalid response");
      return result.staff as Array<{
        id: string;
        name: string;
        email: string | null;
        employee_code: string | null;
        is_active: boolean;
        has_password: boolean;
        assigned_departments: Array<{ id: string; name: string }>;
      }>;
    },
  });
  const { data: hrEmployees, isLoading: loadingHR } = useHREmployees(getAuthHeaders());

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newEmployeeCode, setNewEmployeeCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newDeptIds, setNewDeptIds] = useState<string[]>([]);
  const [filterDept, setFilterDept] = useState<string>("all");
  const [adding, setAdding] = useState(false);
  
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedName, setEditedName] = useState("");
  const [editedEmail, setEditedEmail] = useState("");
  const [editedEmployeeCode, setEditedEmployeeCode] = useState("");
  const [editedPassword, setEditedPassword] = useState("");
  const [editedDeptIds, setEditedDeptIds] = useState<string[]>([]);
  const [staffToDelete, setStaffToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredStaff =
    filterDept === "all"
      ? allStaff
      : allStaff?.filter((s) =>
          s.assigned_departments?.some((d) => d.id === filterDept)
        );

  const handleHRSelect = (code: string) => {
    setNewEmployeeCode(code);
    const employee = hrEmployees?.find(e => e.code === code);
    if (employee) {
      if (!newName.trim()) setNewName(employee.full_name);
      if (!newEmail.trim()) setNewEmail(employee.email);
    }
  };

  const handleEditHRSelect = (code: string) => {
    setEditedEmployeeCode(code);
    const employee = hrEmployees?.find(e => e.code === code);
    if (employee) {
      if (!editedName.trim()) setEditedName(employee.full_name);
      if (!editedEmail.trim()) setEditedEmail(employee.email);
    }
  };

  const handleAdd = async () => {
    if (!newName.trim() || newDeptIds.length === 0) {
      toast.error("Please enter a name and select at least one department");
      return;
    }
    setAdding(true);
    try {
      if (newPassword.length < 8) throw new Error("Set a password of at least 8 characters");
      const response = await fetch("/api/staff", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim() || null,
          employee_code: newEmployeeCode.trim() || null,
          password: newPassword,
          department_ids: newDeptIds,
        }),
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        requireLogin();
        navigate("/admin/login", { state: { from: location }, replace: true });
      }
      if (!response.ok) throw new Error(result?.error || "Unable to create staff member");

      toast.success(`${newName.trim()} added successfully`);
      setNewName("");
      setNewEmail("");
      setNewEmployeeCode("");
      setNewPassword("");
      setNewDeptIds([]);
      queryClient.invalidateQueries({ queryKey: ["admin_staff_members"] });
      queryClient.invalidateQueries({ queryKey: ["all_staff_members"] });
      queryClient.invalidateQueries({ queryKey: ["staff_members"] });
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to create staff member");
    } finally {
      setAdding(false);
    }
  };

  const toggleActive = async (staff: NonNullable<typeof allStaff>[number]) => {
    try {
      const response = await fetch("/api/staff", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          id: staff.id,
          name: staff.name,
          email: staff.email,
          employee_code: staff.employee_code,
          is_active: !staff.is_active,
          department_ids: staff.assigned_departments.map((department) => department.id),
        }),
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        requireLogin();
        navigate("/admin/login", { state: { from: location }, replace: true });
      }
      if (!response.ok) throw new Error(result?.error || "Unable to update staff status");
      queryClient.invalidateQueries({ queryKey: ["admin_staff_members"] });
      queryClient.invalidateQueries({ queryKey: ["all_staff_members"] });
      queryClient.invalidateQueries({ queryKey: ["staff_members"] });
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to update staff status");
    }
  };

  const handleDelete = async () => {
    if (!staffToDelete) return;

    setDeleting(true);
    try {
      const response = await fetch(`/api/staff?id=${encodeURIComponent(staffToDelete.id)}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        requireLogin();
        setStaffToDelete(null);
        navigate("/admin/login", { state: { from: location }, replace: true });
        throw new Error("Your admin session expired. Sign in again to delete this staff member.");
      }
      if (!response.ok) throw new Error(result?.error || "Unable to delete staff member");

      toast.success(`${staffToDelete.name} and their related records were permanently deleted.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin_staff_members"] }),
        queryClient.invalidateQueries({ queryKey: ["all_staff_members"] }),
        queryClient.invalidateQueries({ queryKey: ["staff_members"] }),
        queryClient.invalidateQueries({ queryKey: ["staff_assigned_departments", staffToDelete.id] }),
        queryClient.invalidateQueries({ queryKey: ["today_report", staffToDelete.id] }),
        queryClient.invalidateQueries({ queryKey: ["today_timesheet", staffToDelete.id] }),
      ]);
      setStaffToDelete(null);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to delete staff member");
    } finally {
      setDeleting(false);
    }
  };

  const handleEdit = (
    id: string,
    currentName: string,
    currentEmail: string | null,
    currentEmployeeCode: string | null,
    currentDepts: Array<{ id: string; name: string }>,
    hasPassword: boolean,
  ) => {
    setEditingId(id);
    setEditedName(currentName);
    setEditedEmail(currentEmail || "");
    setEditedEmployeeCode(currentEmployeeCode || "");
    setEditedPassword(hasPassword ? "***" : "");
    setEditedDeptIds(currentDepts.map((d) => d.id) || []);
  };

  const handleSave = async (id: string) => {
    if (!editedName.trim()) {
      toast.error("Name cannot be empty");
      return;
    }
    if (editedDeptIds.length === 0) {
      toast.error("Please assign at least one department");
      return;
    }

    try {
      const payload: Record<string, unknown> = {
        id,
        name: editedName.trim(),
        email: editedEmail.trim() || null,
        employee_code: editedEmployeeCode.trim() || null,
        is_active: allStaff?.find((staff) => staff.id === id)?.is_active ?? true,
        department_ids: editedDeptIds,
      };
      if (editedPassword && editedPassword !== "***") {
        if (editedPassword.length < 8) throw new Error("New passwords must be at least 8 characters");
        payload.password = editedPassword;
      }
      const response = await fetch("/api/staff", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        requireLogin();
        navigate("/admin/login", { state: { from: location }, replace: true });
      }
      if (!response.ok) throw new Error(result?.error || "Unable to update staff member");

      toast.success("Staff member updated successfully");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ["admin_staff_members"] });
      queryClient.invalidateQueries({ queryKey: ["all_staff_members"] });
      queryClient.invalidateQueries({ queryKey: ["staff_members"] });
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Unable to update staff member");
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditedName("");
    setEditedEmail("");
    setEditedEmployeeCode("");
    setEditedPassword("");
    setEditedDeptIds([]);
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl animate-fade-in">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
            Manage Staff
          </h1>
          <p className="mt-1 text-muted-foreground">
            Add, update, deactivate, or archive staff members
          </p>
        </div>

        {/* Add staff */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Add New Staff Member</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Employee Code</Label>
                  <Select value={newEmployeeCode} onValueChange={handleHRSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder={loadingHR ? "Loading..." : "Select Employee"} />
                    </SelectTrigger>
                    <SelectContent>
                      {hrEmployees?.map((emp) => (
                        <SelectItem key={emp.id} value={emp.code}>
                          {emp.full_name} ({emp.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input
                    placeholder="Enter staff name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    placeholder="Enter staff email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Password (optional)</Label>
                  <Input
                    type="password"
                    placeholder="Leave blank if no password needed"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    If set, staff must enter this password to submit reports
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Job Roles</Label>
                  <div className="border rounded-md p-3 space-y-2 bg-background">
                    {departments?.map((d) => (
                      <div key={d.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`dept-${d.id}`}
                          checked={newDeptIds.includes(d.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setNewDeptIds([...newDeptIds, d.id]);
                            } else {
                              setNewDeptIds(newDeptIds.filter((id) => id !== d.id));
                            }
                          }}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        <Label
                          htmlFor={`dept-${d.id}`}
                          className="text-sm font-normal cursor-pointer"
                        >
                          {d.name}
                        </Label>
                      </div>
                    ))}
                  </div>
                  {newDeptIds.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {newDeptIds.map((deptId) => (
                        <Badge key={deptId} variant="secondary">
                          {departments?.find((d) => d.id === deptId)?.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-end">
                  <Button onClick={handleAdd} disabled={adding} className="w-full">
                    {adding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    Add
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Filter + list */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg">Staff Members</CardTitle>
            <Select value={filterDept} onValueChange={setFilterDept}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments?.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Password</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff?.map((staff: any) => (
                  <TableRow key={staff.id}>
                    <TableCell>
                      {editingId === staff.id ? (
                        <Select value={editedEmployeeCode} onValueChange={handleEditHRSelect}>
                          <SelectTrigger className="h-8 w-[140px]">
                            <SelectValue placeholder="Code" />
                          </SelectTrigger>
                          <SelectContent>
                            {hrEmployees?.map((emp) => (
                              <SelectItem key={emp.id} value={emp.code}>
                                {emp.full_name} {emp.code}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">
                          {staff.employee_code || "—"}
                        </code>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {editingId === staff.id ? (
                        <Input
                          value={editedName}
                          onChange={(e) => setEditedName(e.target.value)}
                          className="h-8"
                        />
                      ) : (
                        staff.name
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {editingId === staff.id ? (
                        <Input
                          type="email"
                          value={editedEmail}
                          onChange={(e) => setEditedEmail(e.target.value)}
                          placeholder="email@example.com"
                          className="h-8"
                        />
                      ) : (
                        staff.email || "—"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {editingId === staff.id ? (
                        <Input
                          type="password"
                          value={editedPassword}
                          onChange={(e) => setEditedPassword(e.target.value)}
                          placeholder={staff.has_password ? "Leave blank to keep current" : "Set password"}
                          className="h-8 text-xs"
                        />
                      ) : (
                        staff.has_password ? "✓ Set" : "Required"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {editingId === staff.id ? (
                        <div className="border rounded-md p-2 space-y-2 bg-background max-h-40 overflow-y-auto">
                          {departments?.map((d) => (
                            <div key={d.id} className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                id={`edit-dept-${d.id}`}
                                checked={editedDeptIds.includes(d.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setEditedDeptIds([...editedDeptIds, d.id]);
                                  } else {
                                    setEditedDeptIds(editedDeptIds.filter((id) => id !== d.id));
                                  }
                                }}
                                className="h-4 w-4 rounded border-gray-300"
                              />
                              <Label
                                htmlFor={`edit-dept-${d.id}`}
                                className="text-sm font-normal cursor-pointer"
                              >
                                {d.name}
                              </Label>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {staff.assigned_departments?.map((dept) => (
                            <Badge key={dept.id} variant="outline" className="text-xs">
                              {dept.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={staff.is_active ? "default" : "secondary"}>
                        {staff.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {editingId === staff.id ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSave(staff.id)}
                          >
                            <Save className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleCancel}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(staff.id, staff.name, staff.email, staff.employee_code, staff.assigned_departments || [], staff.has_password)}
                          >
                            <Edit2 className="mr-1 h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleActive(staff)}
                          >
                            {staff.is_active ? (
                              <>
                                <UserX className="mr-1 h-4 w-4" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="mr-1 h-4 w-4" />
                                Activate
                              </>
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setStaffToDelete({ id: staff.id, name: staff.name })}
                          >
                            <Trash2 className="mr-1 h-4 w-4" />
                            Delete
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!filteredStaff?.length && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      No staff members found. Add some above!
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <ManageDepartmentMetrics />
      </div>
      <AlertDialog
        open={!!staffToDelete}
        onOpenChange={(open) => {
          if (!open && !deleting) setStaffToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete staff member?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes {staffToDelete?.name}, their department assignments, and all
              associated reports, report entries, and timesheets. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete staff member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
