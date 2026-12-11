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

    describe("all-department summaries", () => {
      it("accepts a cross-department request without a single department ID", () => {
        expect(validateReportSummaryRequest({
          reportType: "all-departments",
          from: "2026-03-01",
          to: "2026-03-07",
        })).toEqual({
          success: true,
          data: {
            reportType: "all-departments",
            from: "2026-03-01",
            to: "2026-03-07",
          },
        });
      });

      it("rejects single-department filters for an all-department summary", () => {
        expect(validateReportSummaryRequest({
          reportType: "all-departments",
          departmentId,
          from: "2026-03-01",
          to: "2026-03-07",
        })).toMatchObject({ success: false });
      });

      it("limits all-department summaries to weekly or monthly ranges", () => {
        expect(validateReportSummaryRequest({
          reportType: "all-departments",
          from: "2026-01-01",
          to: "2026-02-01",
        })).toMatchObject({ success: false, error: "All-department reports support weekly or monthly date ranges only" });
      });

      it("sets a CEO-facing management voice for all-department reports", () => {
        expect(getReportVoiceInstruction("all-departments")).toContain("senior manager");
        expect(getReportVoiceInstruction("all-departments")).toContain("ENO EKA");
      });
    });

    describe("getReportVoiceInstruction", () => {
      it("requires first-person voice for individual summaries", () => {
        const instruction = getReportVoiceInstruction("individual");

        expect(instruction).toContain("first person");
        expect(instruction).toContain("I, me, and my");
        expect(instruction).toContain("Do not narrate the person's work in third person");
      });

      it("keeps department summaries in an organizational voice", () => {
        const instruction = getReportVoiceInstruction("department");

        expect(instruction).toContain("neutral organizational voice");
        expect(instruction).toContain("Do not write as an individual staff member");
      });
    });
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
