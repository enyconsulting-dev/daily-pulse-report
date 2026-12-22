import { describe, expect, it } from "vitest";
import { getReportVoiceInstruction, validateReportSummaryRequest } from "../../lib/reportSummary";

const departmentId = "d1000000-0000-0000-0000-000000000001";
const staffId = "d1000000-0000-0000-0000-000000000002";

describe("validateReportSummaryRequest", () => {
  it("accepts a department summary with a valid date range", () => {
    expect(validateReportSummaryRequest({
      reportType: "department",
      departmentId,
      from: "2026-03-01",
      to: "2026-03-31",
    })).toEqual({
      success: true,
      data: {
        reportType: "department",
        departmentId,
        from: "2026-03-01",
        to: "2026-03-31",
      },
    });
  });

  it("accepts a full calendar year for an individual annual report", () => {
    expect(validateReportSummaryRequest({
      reportType: "annual-individual",
      staffId,
      from: "2024-01-01",
      to: "2024-12-31",
    })).toEqual({
      success: true,
      data: {
        reportType: "annual-individual",
        staffId,
        from: "2024-01-01",
        to: "2024-12-31",
      },
    });
    expect(getReportVoiceInstruction("annual-individual")).toContain("first person");
  });

  it("rejects partial years and department filters for annual individual reports", () => {
    const request = {
      reportType: "annual-individual",
      staffId,
      from: "2025-01-01",
      to: "2025-12-31",
    };
    expect(validateReportSummaryRequest({ ...request, to: "2025-12-30" })).toMatchObject({ success: false });
    expect(validateReportSummaryRequest({ ...request, departmentId })).toMatchObject({ success: false });
  });

  it("accepts cross-department requests without a single department ID", () => {
    expect(validateReportSummaryRequest({
      reportType: "all-departments",
      from: "2026-03-01",
      to: "2026-03-07",
    })).toMatchObject({
      success: true,
      data: {
        reportType: "all-departments",
        from: "2026-03-01",
        to: "2026-03-07",
      },
    });
  });

  it("rejects department filters and long date ranges for all-department summaries", () => {
    expect(validateReportSummaryRequest({
      reportType: "all-departments",
      departmentId,
      from: "2026-03-01",
      to: "2026-03-07",
    })).toMatchObject({ success: false });
    expect(validateReportSummaryRequest({
      reportType: "all-departments",
      from: "2026-01-01",
      to: "2026-02-01",
    })).toMatchObject({
      success: false,
      error: "All-department reports support weekly or monthly date ranges only",
    });
  });

  it("provides the appropriate voice for each report type", () => {
    expect(getReportVoiceInstruction("annual-individual")).toContain("first person");
    expect(getReportVoiceInstruction("individual")).toContain("I, me, and my");
    expect(getReportVoiceInstruction("individual")).toContain("Do not narrate the person's work in third person");
    expect(getReportVoiceInstruction("department")).toContain("neutral organizational voice");
    expect(getReportVoiceInstruction("department")).toContain("Do not write as an individual staff member");
    expect(getReportVoiceInstruction("all-departments")).toContain("ENO EKA");
  });

  it("requires a staff member for an individual summary", () => {
    expect(validateReportSummaryRequest({
      reportType: "individual",
      departmentId,
      from: "2026-03-01",
      to: "2026-03-31",
    })).toMatchObject({ success: false });
  });

  it("rejects invalid dates, reversed ranges, and ranges over one year", () => {
    const baseRequest = {
      reportType: "department",
      departmentId,
      from: "2026-03-01",
      to: "2026-03-31",
    };
    expect(validateReportSummaryRequest({ ...baseRequest, from: "2026-02-30" })).toMatchObject({ success: false });
    expect(validateReportSummaryRequest({ ...baseRequest, from: "2026-04-01" })).toMatchObject({ success: false });
    expect(validateReportSummaryRequest({ ...baseRequest, to: "2027-03-02" })).toMatchObject({ success: false });
  });

  it("rejects staff selection for a department-wide summary", () => {
    expect(validateReportSummaryRequest({
      reportType: "department",
      departmentId,
      staffId,
      from: "2026-03-01",
      to: "2026-03-31",
    })).toMatchObject({ success: false });
  });
});
