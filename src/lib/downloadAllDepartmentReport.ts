import { strToU8, zipSync } from "fflate";
import {
  Document,
  HeadingLevel,
  PageBreak,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { AllDepartmentReportData } from "../../lib/allDepartmentReport";

type ExportFormat = "docx" | "xlsx";
type DateRange = { from: string; to: string };

type DownloadAllDepartmentReportOptions = {
  format: ExportFormat;
  summary: string;
  data: AllDepartmentReportData;
  dateRange: DateRange;
  comparisonDateRange: DateRange;
};

const excelMimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function inlineMarkdownRuns(text: string): TextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return new TextRun({ text: part.slice(2, -2), bold: true });
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return new TextRun({ text: part.slice(1, -1), italics: true });
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return new TextRun({ text: part.slice(1, -1), font: "Consolas" });
    }
    return new TextRun({ text: part });
  });
}

function markdownParagraphs(markdown: string): Paragraph[] {
  return markdown.split(/\r?\n/).map((line) => {
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      return new Paragraph({
        children: inlineMarkdownRuns(heading[2]),
        heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
        spacing: { before: 180, after: 80 },
      });
    }

    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      return new Paragraph({
        children: inlineMarkdownRuns(bullet[1]),
        bullet: { level: 0 },
        indent: { left: 360 },
        spacing: { after: 60 },
      });
    }

    if (!line.trim()) return new Paragraph({ text: "" });
    return new Paragraph({
      children: inlineMarkdownRuns(line),
      spacing: { after: 100 },
    });
  });
}

function textCell(text: string, header = false): TableCell {
  return new TableCell({
    children: [new Paragraph({
      children: [new TextRun({ text, bold: header })],
    })],
    ...(header ? { shading: { fill: "E8EEF8" } } : {}),
  });
}

function wordTable(headers: string[], rows: string[][], boldLastRow = false): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: headers.map((header) => textCell(header, true)), tableHeader: true }),
      ...rows.map((row, rowIndex) => new TableRow({
        children: row.map((value) => textCell(value, boldLastRow && rowIndex === rows.length - 1)),
      })),
    ],
  });
}

export async function createAllDepartmentWordBlob(options: DownloadAllDepartmentReportOptions): Promise<Blob> {
  const departmentRows = options.data.departmentSummaries.map((department) => [
    department.departmentName,
    String(department.currentReports),
    String(department.comparisonReports),
    department.reportChange > 0 ? `+${department.reportChange}` : String(department.reportChange),
    String(department.activeAssignedStaff),
    String(department.staffWithReports),
    String(department.activeStaffWithNoReports),
  ]);
  departmentRows.push([
    "GRAND TOTAL",
    String(options.data.totalReports),
    String(options.data.comparisonTotalReports),
    options.data.reportCountChange > 0
      ? `+${options.data.reportCountChange}`
      : String(options.data.reportCountChange),
    String(options.data.departmentSummaries.reduce((total, department) => total + department.activeAssignedStaff, 0)),
    String(options.data.departmentSummaries.reduce((total, department) => total + department.staffWithReports, 0)),
    String(options.data.departmentSummaries.reduce((total, department) => total + department.activeStaffWithNoReports, 0)),
  ]);
  const dataQualityRows = options.data.departmentSummaries.map((department) => [
    department.departmentName,
    String(department.reportsMissingCompletedTasks),
    String(department.reportsMissingBlockers),
    String(department.reportsMissingNextPriorities),
    String(department.reportsWithoutMetrics),
  ]);
  const staffRows = options.data.staffReportCounts.map((staff) => [
    staff.departmentName,
    staff.staffName,
    String(staff.currentReports),
    String(staff.comparisonReports),
  ]);

  const document = new Document({
    sections: [{
      children: [
        new Paragraph({
          text: "ENY Consulting",
          heading: HeadingLevel.TITLE,
          spacing: { after: 120 },
        }),
        new Paragraph({
          text: "All-Departments Management Report",
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 120 },
        }),
        new Paragraph({ children: [new TextRun({ text: "Selected period: ", bold: true }), new TextRun(`${options.dateRange.from} to ${options.dateRange.to}`)] }),
        new Paragraph({ children: [new TextRun({ text: "Comparison period: ", bold: true }), new TextRun(`${options.comparisonDateRange.from} to ${options.comparisonDateRange.to}`)] }),
        new Paragraph({ children: [new TextRun({ text: "Submitted reports across all departments: ", bold: true }), new TextRun(String(options.data.totalReports))] }),
        new Paragraph({ children: [new TextRun({ text: "Comparison-period report total: ", bold: true }), new TextRun(String(options.data.comparisonTotalReports))] }),
        ...markdownParagraphs(options.summary),
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({ text: "Department report totals", heading: HeadingLevel.HEADING_1 }),
        wordTable(
          ["Department", "Reports", "Previous", "Change", "Active assigned", "Submitted", "No reports"],
          departmentRows,
          true,
        ),
        new Paragraph({ text: "Report data gaps", heading: HeadingLevel.HEADING_1, spacing: { before: 240 } }),
        wordTable(
          ["Department", "Missing completed tasks", "Missing blockers", "Missing priorities", "No metric entries"],
          dataQualityRows,
        ),
        new Paragraph({ text: "Individual report submission counts", heading: HeadingLevel.HEADING_1, spacing: { before: 240 } }),
        wordTable(
          ["Department", "Staff member", "Selected period", "Comparison period"],
          staffRows,
        ),
        new Paragraph({
          text: "Report totals count submitted report records. Zero submissions indicate no report was found in the selected range; they do not imply a missed obligation.",
          spacing: { before: 160 },
        }),
      ],
    }],
  });
  return Packer.toBlob(document);
}

async function downloadWordReport(options: DownloadAllDepartmentReportOptions, fileName: string) {
  const blob = await createAllDepartmentWordBlob(options);
  downloadBlob(blob, fileName);
}

type WorkbookCell = string | number;
type WorkbookSheet = {
  name: string;
  columns: Array<{ header: string; width: number }>;
  rows: WorkbookCell[][];
};

function xmlEscape(value: string): string {
  return Array.from(value)
    .filter((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint >= 0x20 || codePoint === 0x09 || codePoint === 0x0a || codePoint === 0x0d;
    })
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnName(index: number): string {
  let name = "";
  let value = index + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function cellXml(reference: string, value: WorkbookCell, header: boolean): string {
  const style = header ? ' s="1"' : "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${reference}"${style}><v>${value}</v></c>`;
  }
  return `<c r="${reference}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
}

function worksheetXml(sheet: WorkbookSheet): string {
  const rows = [sheet.columns.map((column) => column.header), ...sheet.rows];
  const lastColumn = columnName(sheet.columns.length - 1);
  const rowXml = rows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) =>
      cellXml(`${columnName(columnIndex)}${rowIndex + 1}`, value, rowIndex === 0),
    ).join("");
    return `<row r="${rowIndex + 1}"${rowIndex === 0 ? ' ht="32" customHeight="1"' : ""}>${cells}</row>`;
  }).join("");
  const columns = sheet.columns.map((column, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`,
  ).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${rows.length}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${columns}</cols>
  <sheetData>${rowXml}</sheetData>
  <autoFilter ref="A1:${lastColumn}${rows.length}"/>
  <pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
</worksheet>`;
}

function workbookBytes(sheets: WorkbookSheet[]): Uint8Array {
  const worksheetOverrides = sheets.map((_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join("");
  const workbookSheets = sheets.map((sheet, index) =>
    `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
  ).join("");
  const worksheetRelationships = sheets.map((_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join("");
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${worksheetOverrides}
</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView/></bookViews>
  <sheets>${workbookSheets}</sheets>
</workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${worksheetRelationships}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF25476A"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1" xfId="0"/></cellXfs>
</styleSheet>`),
  };
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheetXml(sheet));
  });
  return zipSync(files, { level: 6 });
}

export function createAllDepartmentWorkbook(options: DownloadAllDepartmentReportOptions): Uint8Array {
  const sheets: WorkbookSheet[] = [
    {
      name: "AI Summary",
      columns: [{ header: "Item", width: 34 }, { header: "Details", width: 110 }],
      rows: [
        ["Selected period", `${options.dateRange.from} to ${options.dateRange.to}`],
        ["Comparison period", `${options.comparisonDateRange.from} to ${options.comparisonDateRange.to}`],
        ["Selected-period submitted report total", options.data.totalReports],
        ["Comparison-period report total", options.data.comparisonTotalReports],
        ["Department count", options.data.departmentCount],
        ["AI management summary", options.summary],
      ],
    },
    {
      name: "Department Totals",
      columns: [
        { header: "Department", width: 34 },
        { header: "Selected-period reports", width: 22 },
        { header: "Comparison-period reports", width: 24 },
        { header: "Report-count change", width: 20 },
        { header: "Active assigned staff", width: 20 },
        { header: "Staff with reports", width: 20 },
        { header: "Active staff with no reports", width: 26 },
        { header: "Reports missing completed tasks", width: 32 },
        { header: "Reports missing blockers", width: 28 },
        { header: "Reports missing priorities", width: 28 },
        { header: "Reports without metrics", width: 25 },
      ],
      rows: [
        ...options.data.departmentSummaries.map((department) => [
          department.departmentName,
          department.currentReports,
          department.comparisonReports,
          department.reportChange,
          department.activeAssignedStaff,
          department.staffWithReports,
          department.activeStaffWithNoReports,
          department.reportsMissingCompletedTasks,
          department.reportsMissingBlockers,
          department.reportsMissingNextPriorities,
          department.reportsWithoutMetrics,
        ]),
        [
          "GRAND TOTAL",
          options.data.totalReports,
          options.data.comparisonTotalReports,
          options.data.reportCountChange,
          options.data.departmentSummaries.reduce((total, department) => total + department.activeAssignedStaff, 0),
          options.data.departmentSummaries.reduce((total, department) => total + department.staffWithReports, 0),
          options.data.departmentSummaries.reduce((total, department) => total + department.activeStaffWithNoReports, 0),
          options.data.departmentSummaries.reduce((total, department) => total + department.reportsMissingCompletedTasks, 0),
          options.data.departmentSummaries.reduce((total, department) => total + department.reportsMissingBlockers, 0),
          options.data.departmentSummaries.reduce((total, department) => total + department.reportsMissingNextPriorities, 0),
          options.data.departmentSummaries.reduce((total, department) => total + department.reportsWithoutMetrics, 0),
        ],
      ],
    },
    {
      name: "Individual Report Counts",
      columns: [
        { header: "Department", width: 34 },
        { header: "Staff member", width: 34 },
        { header: "Selected-period reports", width: 22 },
        { header: "Comparison-period reports", width: 24 },
        { header: "Active assigned staff", width: 22 },
      ],
      rows: options.data.staffReportCounts.map((staff) => [
        staff.departmentName,
        staff.staffName,
        staff.currentReports,
        staff.comparisonReports,
        staff.isActiveAssignedStaff ? "Yes" : "No",
      ]),
    },
    {
      name: "Metric Observations",
      columns: [
        { header: "Period", width: 22 },
        { header: "Date", width: 14 },
        { header: "Department", width: 34 },
        { header: "Staff member", width: 32 },
        { header: "Metric", width: 48 },
        { header: "Metric type", width: 16 },
        { header: "Submitted value", width: 18 },
      ],
      rows: options.data.metricObservations.map((observation) => [
        observation.period,
        observation.reportDate,
        observation.departmentName,
        observation.staffName,
        observation.metricName,
        observation.metricType,
        observation.value,
      ]),
    },
  ];
  return workbookBytes(sheets);
}

async function downloadExcelReport(options: DownloadAllDepartmentReportOptions, fileName: string) {
  const bytes = createAllDepartmentWorkbook(options);
  downloadBlob(new Blob([bytes], { type: excelMimeType }), fileName);
}

export async function downloadAllDepartmentReport(options: DownloadAllDepartmentReportOptions): Promise<void> {
  const fileExtension = options.format;
  const fileName = `eny-consulting-all-departments-${options.dateRange.from}-to-${options.dateRange.to}.${fileExtension}`;
  if (options.format === "docx") {
    await downloadWordReport(options, fileName);
    return;
  }
  await downloadExcelReport(options, fileName);
}
