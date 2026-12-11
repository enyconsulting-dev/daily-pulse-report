import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { buildAllDepartmentReportData } from "../../lib/allDepartmentReport";
import {
  createAllDepartmentWorkbook,
  createAllDepartmentWordBlob,
} from "../lib/downloadAllDepartmentReport";

const data = buildAllDepartmentReportData({
  departments: [{ id: "dept-1", name: "Sales & Growth" }],
  activeAssignments: [{ departmentId: "dept-1", staffId: "staff-1", staffName: "Ada Lovelace" }],
  currentReports: [{
    reportDate: "2026-12-10",
    departmentId: "dept-1",
    departmentName: "Sales & Growth",
    staffId: "staff-1",
    staffName: "Ada Lovelace",
    completedTasks: "Closed 2 new sales",
    blockers: "Awaiting review",
    nextPriorities: "Follow up with leads",
    metrics: [{ name: "Revenue (USD)", type: "number", value: 1200 }],
  }],
  comparisonReports: [],
});

const options = {
  format: "xlsx" as const,
  summary: "# Executive summary\nRevenue observations require review.",
  data,
  dateRange: { from: "2026-12-01", to: "2026-12-10" },
  comparisonDateRange: { from: "2026-11-21", to: "2026-11-30" },
};

function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error("Could not read the generated Word document."));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("all-department downloads", () => {
  it("creates an Excel workbook with totals, staff counts, observations, and escaped cell text", () => {
    const archive = unzipSync(createAllDepartmentWorkbook(options));
    const workbookXml = strFromU8(archive["xl/workbook.xml"]);
    const totalsXml = strFromU8(archive["xl/worksheets/sheet2.xml"]);
    const metricsXml = strFromU8(archive["xl/worksheets/sheet4.xml"]);

    expect(workbookXml).toContain('name="Department Totals"');
    expect(workbookXml).toContain('name="Metric Observations"');
    expect(totalsXml).toContain("GRAND TOTAL");
    expect(totalsXml).toContain("Sales &amp; Growth");
    expect(metricsXml).toContain("Revenue (USD)");
    expect(metricsXml).toContain(">1200</v>");
  });

  it("creates a valid Word document containing the summary and report counts", async () => {
    const blob = await createAllDepartmentWordBlob({ ...options, format: "docx" });
    const archive = unzipSync(await blobBytes(blob));
    const documentXml = strFromU8(archive["word/document.xml"]);

    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(documentXml).toContain("All-Departments Management Report");
    expect(documentXml).toContain("Revenue observations require review.");
    expect(documentXml).toContain("GRAND TOTAL");
  });
});
