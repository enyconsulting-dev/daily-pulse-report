export type ReportSummaryRequest =
  | { reportType: "individual"; departmentId: string; staffId: string; from: string; to: string }
  | { reportType: "annual-individual"; staffId: string; from: string; to: string }
  | { reportType: "department"; departmentId: string; from: string; to: string }
  | { reportType: "all-departments"; from: string; to: string };

export type ReportSummaryValidation =
  | { success: true; data: ReportSummaryRequest }
  | { success: false; error: string };

export function getReportVoiceInstruction(reportType: ReportSummaryRequest["reportType"]): string {
  if (reportType === "individual" || reportType === "annual-individual") {
    return `For an individual ${reportType === "annual-individual" ? "annual " : ""}summary, write the report in first person as the selected staff member, using I, me, and my. Do not narrate the person's work in third person or refer to them by name in the narrative. Keep the scope and date-range heading factual, and do not invent personal opinions or feelings.`;
  }
  if (reportType === "all-departments") {
    return "Write as a senior manager presenting a concise but detailed cross-department report to ENO EKA, CEO of ENY Consulting. Address the CEO professionally, and distinguish verified report facts from cautious observations.";
  }
  return "For a department summary, use a neutral organizational voice and refer to the department or team. Do not write as an individual staff member.";
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const maxRangeDays = 366;
const millisecondsPerDay = 24 * 60 * 60 * 1000;

function isValidDate(value: string): boolean {
  if (!datePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateReportSummaryRequest(body: unknown): ReportSummaryValidation {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { success: false, error: "A report summary request is required" };
  }

  const request = body as Record<string, unknown>;
  if (
    request.reportType !== "individual" &&
    request.reportType !== "annual-individual" &&
    request.reportType !== "department" &&
    request.reportType !== "all-departments"
  ) {
    return { success: false, error: "Choose an individual, annual individual, department, or all-departments summary" };
  }
  if (typeof request.from !== "string" || !isValidDate(request.from)) {
    return { success: false, error: "A valid start date is required" };
  }
  if (typeof request.to !== "string" || !isValidDate(request.to)) {
    return { success: false, error: "A valid end date is required" };
  }

  const fromTime = Date.parse(`${request.from}T00:00:00.000Z`);
  const toTime = Date.parse(`${request.to}T00:00:00.000Z`);
  const rangeDays = (toTime - fromTime) / millisecondsPerDay + 1;
  if (rangeDays < 1) {
    return { success: false, error: "The end date must be on or after the start date" };
  }
  if (request.reportType === "all-departments" && rangeDays > 31) {
    return { success: false, error: "All-department reports support weekly or monthly date ranges only" };
  }
  if (rangeDays > maxRangeDays) {
    return { success: false, error: "Choose a date range of 366 days or less" };
  }

  if (request.reportType === "all-departments") {
    if (request.departmentId !== undefined || request.staffId !== undefined) {
      return { success: false, error: "All-department summaries cannot be restricted to a department or staff member" };
    }
    return {
      success: true,
      data: {
        reportType: "all-departments",
        from: request.from,
        to: request.to,
      },
    };
  }

  if (request.reportType === "annual-individual") {
    if (request.departmentId !== undefined) {
      return { success: false, error: "Annual individual summaries cannot be restricted to a department" };
    }
    if (typeof request.staffId !== "string" || !uuidPattern.test(request.staffId)) {
      return { success: false, error: "A valid staff member is required for an annual individual summary" };
    }
    const fromDate = new Date(`${request.from}T00:00:00.000Z`);
    const toDate = new Date(`${request.to}T00:00:00.000Z`);
    if (
      fromDate.getUTCMonth() !== 0 ||
      fromDate.getUTCDate() !== 1 ||
      toDate.getUTCMonth() !== 11 ||
      toDate.getUTCDate() !== 31 ||
      fromDate.getUTCFullYear() !== toDate.getUTCFullYear()
    ) {
      return { success: false, error: "Annual individual summaries must cover one full calendar year" };
    }
    return {
      success: true,
      data: {
        reportType: "annual-individual",
        staffId: request.staffId,
        from: request.from,
        to: request.to,
      },
    };
  }

  if (typeof request.departmentId !== "string" || !uuidPattern.test(request.departmentId)) {
    return { success: false, error: "A valid department is required" };
  }

  if (request.reportType === "individual") {
    if (typeof request.staffId !== "string" || !uuidPattern.test(request.staffId)) {
      return { success: false, error: "A valid staff member is required for an individual summary" };
    }
    return {
      success: true,
      data: {
        reportType: "individual",
        departmentId: request.departmentId,
        staffId: request.staffId,
        from: request.from,
        to: request.to,
      },
    };
  }

  if (request.staffId !== undefined) {
    return { success: false, error: "Department summaries must include all staff in the department" };
  }

  return {
    success: true,
    data: {
      reportType: "department",
      departmentId: request.departmentId,
      from: request.from,
      to: request.to,
    },
  };
}
