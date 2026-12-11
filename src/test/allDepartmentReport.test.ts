import { describe, expect, it } from "vitest";
import {
  buildAllDepartmentReportData,
  getComparisonDateRange,
  type AllDepartmentReportRecord,
} from "../../lib/allDepartmentReport";

const departments = [
  { id: "dept-1", name: "Engineering" },
  { id: "dept-2", name: "Sales" },
];

function report(overrides: Partial<AllDepartmentReportRecord>): AllDepartmentReportRecord {
  return {
    reportDate: "2026-12-10",
    departmentId: "dept-1",
    departmentName: "Engineering",
    staffId: "staff-1",
    staffName: "Ada",
    completedTasks: "Completed a release",
    blockers: "",
    nextPriorities: "Continue release work",
    metrics: [{ name: "Items completed", type: "number", value: 3 }],
    ...overrides,
  };
}

describe("all-department report data", () => {
  it("calculates a preceding date range with the same duration", () => {
    expect(getComparisonDateRange("2026-12-07", "2026-12-10")).toEqual({
      from: "2026-12-03",
      to: "2026-12-06",
    });
  });

  it("builds department, staff, gap, metric, and grand-total data from reports", () => {
    const data = buildAllDepartmentReportData({
      departments,
      activeAssignments: [
        { departmentId: "dept-1", staffId: "staff-1", staffName: "Ada" },
        { departmentId: "dept-1", staffId: "staff-2", staffName: "Grace" },
        { departmentId: "dept-2", staffId: "staff-3", staffName: "Katherine" },
      ],
      currentReports: [
        report({}),
        report({ staffId: "staff-1", staffName: "Ada", reportDate: "2026-12-11" }),
      ],
      comparisonReports: [
        report({ reportDate: "2026-12-06" }),
      ],
    });

    expect(data.totalReports).toBe(2);
    expect(data.comparisonTotalReports).toBe(1);
    expect(data.reportCountChange).toBe(1);
    expect(data.departmentSummaries).toEqual([
      expect.objectContaining({
        departmentName: "Engineering",
        currentReports: 2,
        comparisonReports: 1,
        reportChange: 1,
        activeAssignedStaff: 2,
        staffWithReports: 1,
        activeStaffWithNoReports: 1,
        reportsMissingBlockers: 2,
      }),
      expect.objectContaining({
        departmentName: "Sales",
        currentReports: 0,
        comparisonReports: 0,
        activeAssignedStaff: 1,
        activeStaffWithNoReports: 1,
      }),
    ]);
    expect(data.staffReportCounts.find((staff) => staff.staffName === "Ada")).toMatchObject({
      currentReports: 2,
      comparisonReports: 1,
    });
    expect(data.metricObservations).toHaveLength(3);
    expect(data.aiDepartments).toHaveLength(2);
  });

  it("trims AI note inputs and marks the omitted text", () => {
    const longNote = "x".repeat(301);
    const data = buildAllDepartmentReportData({
      departments: [departments[0]],
      activeAssignments: [],
      currentReports: [report({ completedTasks: longNote })],
      comparisonReports: [],
    });

    expect(data.aiDepartments[0].currentPeriodReports[0].completedTasks).toHaveLength(300);
    expect(data.aiDepartments[0].currentPeriodReports[0].notesTruncated).toBe(true);
  });
});
