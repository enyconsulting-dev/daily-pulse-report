const millisecondsPerDay = 24 * 60 * 60 * 1000;
const maxSummaryNoteCharacters = 300;

export type AllDepartmentReportRecord = {
  reportDate: string;
  departmentId: string;
  departmentName: string;
  staffId: string;
  staffName: string;
  completedTasks: string | null;
  blockers: string | null;
  nextPriorities: string | null;
  metrics: Array<{ name: string; type: string; value: number }>;
};

export type AllDepartmentInfo = { id: string; name: string };
export type ActiveStaffAssignment = {
  departmentId: string;
  staffId: string;
  staffName: string;
};

export type StaffReportCount = {
  departmentId: string;
  departmentName: string;
  staffId: string;
  staffName: string;
  currentReports: number;
  comparisonReports: number;
  isActiveAssignedStaff: boolean;
};

export type DepartmentReportSummary = {
  departmentId: string;
  departmentName: string;
  currentReports: number;
  comparisonReports: number;
  reportChange: number;
  activeAssignedStaff: number;
  staffWithReports: number;
  activeStaffWithNoReports: number;
  reportsMissingCompletedTasks: number;
  reportsMissingBlockers: number;
  reportsMissingNextPriorities: number;
  reportsWithoutMetrics: number;
};

export type MetricObservation = {
  period: "Selected period" | "Comparison period";
  reportDate: string;
  departmentName: string;
  staffName: string;
  metricName: string;
  metricType: string;
  value: number;
};

function isBlank(value: string | null): boolean {
  return !value?.trim();
}

function trimNote(value: string | null): { text: string; truncated: boolean } {
  const text = value ?? "";
  return {
    text: text.slice(0, maxSummaryNoteCharacters),
    truncated: text.length > maxSummaryNoteCharacters,
  };
}

export function getComparisonDateRange(from: string, to: string): { from: string; to: string } {
  const fromTime = Date.parse(`${from}T00:00:00.000Z`);
  const toTime = Date.parse(`${to}T00:00:00.000Z`);
  if (
    Number.isNaN(fromTime) ||
    Number.isNaN(toTime) ||
    fromTime > toTime
  ) {
    throw new Error("Cannot calculate a comparison range from invalid report dates");
  }
  const rangeDays = Math.floor((toTime - fromTime) / millisecondsPerDay) + 1;
  const comparisonTo = fromTime - millisecondsPerDay;
  const comparisonFrom = comparisonTo - (rangeDays - 1) * millisecondsPerDay;
  return {
    from: new Date(comparisonFrom).toISOString().slice(0, 10),
    to: new Date(comparisonTo).toISOString().slice(0, 10),
  };
}

export function buildAllDepartmentReportData(input: {
  departments: AllDepartmentInfo[];
  activeAssignments: ActiveStaffAssignment[];
  currentReports: AllDepartmentReportRecord[];
  comparisonReports: AllDepartmentReportRecord[];
}) {
  const staffCountsByKey = new Map<string, StaffReportCount>();
  const departmentById = new Map(input.departments.map((department) => [department.id, department]));

  for (const assignment of input.activeAssignments) {
    const department = departmentById.get(assignment.departmentId);
    if (!department) continue;
    const key = `${assignment.departmentId}:${assignment.staffId}`;
    if (!staffCountsByKey.has(key)) {
      staffCountsByKey.set(key, {
        departmentId: department.id,
        departmentName: department.name,
        staffId: assignment.staffId,
        staffName: assignment.staffName,
        currentReports: 0,
        comparisonReports: 0,
        isActiveAssignedStaff: true,
      });
    }
  }

  const addReportsToStaffCounts = (
    reports: AllDepartmentReportRecord[],
    period: "currentReports" | "comparisonReports",
  ) => {
    for (const report of reports) {
      const key = `${report.departmentId}:${report.staffId}`;
      const current = staffCountsByKey.get(key);
      if (current) {
        current[period] += 1;
      } else {
        staffCountsByKey.set(key, {
          departmentId: report.departmentId,
          departmentName: report.departmentName,
          staffId: report.staffId,
          staffName: report.staffName,
          currentReports: period === "currentReports" ? 1 : 0,
          comparisonReports: period === "comparisonReports" ? 1 : 0,
          isActiveAssignedStaff: false,
        });
      }
    }
  };

  addReportsToStaffCounts(input.currentReports, "currentReports");
  addReportsToStaffCounts(input.comparisonReports, "comparisonReports");

  const staffReportCounts = [...staffCountsByKey.values()].sort((left, right) =>
    left.departmentName.localeCompare(right.departmentName) ||
    left.staffName.localeCompare(right.staffName),
  );
  const departmentSummaries = input.departments
    .map((department): DepartmentReportSummary => {
      const currentReports = input.currentReports.filter((report) => report.departmentId === department.id);
      const comparisonReports = input.comparisonReports.filter((report) => report.departmentId === department.id);
      const departmentStaff = staffReportCounts.filter((staff) => staff.departmentId === department.id);
      const activeAssignedStaff = departmentStaff.filter((staff) => staff.isActiveAssignedStaff);
      return {
        departmentId: department.id,
        departmentName: department.name,
        currentReports: currentReports.length,
        comparisonReports: comparisonReports.length,
        reportChange: currentReports.length - comparisonReports.length,
        activeAssignedStaff: activeAssignedStaff.length,
        staffWithReports: departmentStaff.filter((staff) => staff.currentReports > 0).length,
        activeStaffWithNoReports: activeAssignedStaff.filter((staff) => staff.currentReports === 0).length,
        reportsMissingCompletedTasks: currentReports.filter((report) => isBlank(report.completedTasks)).length,
        reportsMissingBlockers: currentReports.filter((report) => isBlank(report.blockers)).length,
        reportsMissingNextPriorities: currentReports.filter((report) => isBlank(report.nextPriorities)).length,
        reportsWithoutMetrics: currentReports.filter((report) => report.metrics.length === 0).length,
      };
    })
    .sort((left, right) => left.departmentName.localeCompare(right.departmentName));

  const metricObservations = [
    ...input.currentReports.map((report) => ({ period: "Selected period" as const, report })),
    ...input.comparisonReports.map((report) => ({ period: "Comparison period" as const, report })),
  ].flatMap(({ period, report }) =>
    report.metrics.map((metric): MetricObservation => ({
      period,
      reportDate: report.reportDate,
      departmentName: report.departmentName,
      staffName: report.staffName,
      metricName: metric.name,
      metricType: metric.type,
      value: metric.value,
    })),
  );

  const toAiReport = (report: AllDepartmentReportRecord) => {
    const completedTasks = trimNote(report.completedTasks);
    const blockers = trimNote(report.blockers);
    const nextPriorities = trimNote(report.nextPriorities);
    return {
      date: report.reportDate,
      staff: report.staffName,
      completedTasks: completedTasks.text,
      blockers: blockers.text,
      nextPriorities: nextPriorities.text,
      notesTruncated: completedTasks.truncated || blockers.truncated || nextPriorities.truncated,
      metrics: report.metrics,
    };
  };

  const aiDepartments = departmentSummaries.map((department) => ({
    department: department.departmentName,
    submissionSummary: {
      currentPeriodReports: department.currentReports,
      comparisonPeriodReports: department.comparisonReports,
      reportCountChange: department.reportChange,
      activeAssignedStaff: department.activeAssignedStaff,
      staffWithCurrentPeriodReports: department.staffWithReports,
      activeAssignedStaffWithNoCurrentPeriodReports: department.activeStaffWithNoReports,
      currentPeriodReportsMissingCompletedTasks: department.reportsMissingCompletedTasks,
      currentPeriodReportsMissingBlockers: department.reportsMissingBlockers,
      currentPeriodReportsMissingNextPriorities: department.reportsMissingNextPriorities,
      currentPeriodReportsWithoutMetrics: department.reportsWithoutMetrics,
    },
    staffReportCounts: staffReportCounts
      .filter((staff) => staff.departmentId === department.departmentId)
      .map((staff) => ({
        staff: staff.staffName,
        currentPeriodReports: staff.currentReports,
        comparisonPeriodReports: staff.comparisonReports,
      })),
    currentPeriodReports: input.currentReports
      .filter((report) => report.departmentId === department.departmentId)
      .map(toAiReport),
    comparisonPeriodReports: input.comparisonReports
      .filter((report) => report.departmentId === department.departmentId)
      .map(toAiReport),
  }));

  return {
    totalReports: input.currentReports.length,
    comparisonTotalReports: input.comparisonReports.length,
    reportCountChange: input.currentReports.length - input.comparisonReports.length,
    departmentCount: input.departments.length,
    departmentSummaries,
    staffReportCounts,
    metricObservations,
    aiDepartments,
  };
}

export type AllDepartmentReportData = ReturnType<typeof buildAllDepartmentReportData>;

export function isAllDepartmentReportData(value: unknown): value is AllDepartmentReportData {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return Number.isInteger(data.totalReports) &&
    Number.isInteger(data.comparisonTotalReports) &&
    Number.isInteger(data.reportCountChange) &&
    Number.isInteger(data.departmentCount) &&
    Array.isArray(data.departmentSummaries) &&
    Array.isArray(data.staffReportCounts) &&
    Array.isArray(data.metricObservations) &&
    Array.isArray(data.aiDepartments);
}
