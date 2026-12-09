import { useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { Copy, Eye, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { getReportPeriodRange, type ReportPeriod } from "../../lib/reportPeriod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import MarkdownSummary from "@/components/MarkdownSummary";

type DepartmentOption = { id: string; name: string };
type StaffOption = {
  id: string;
  name: string;
  assigned_departments?: Array<{ id: string; name: string } | null> | null;
};
type SummaryType = "individual" | "department";

interface AIReportSummaryProps {
  departments: DepartmentOption[];
  staff: StaffOption[];
}

export default function AIReportSummary({
  departments,
  staff,
}: AIReportSummaryProps) {
  const [summaryType, setSummaryType] = useState<SummaryType>("department");
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>("this-week");
  const [departmentId, setDepartmentId] = useState("all");
  const [staffId, setStaffId] = useState("all");
  const [summary, setSummary] = useState("");
  const [reportCount, setReportCount] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const summaryPreviewRef = useRef<HTMLElement>(null);

  const availableStaff = useMemo(
    () => staff
      .filter((member) => member.assigned_departments?.some((department) => department?.id === departmentId))
      .sort((left, right) => left.name.localeCompare(right.name)),
    [departmentId, staff],
  );
  const canGenerate = departmentId !== "all" &&
    (summaryType === "department" || staffId !== "all") &&
    !isGenerating;
  const { from, to } = getReportPeriodRange(reportPeriod);
  const fromDate = format(from, "yyyy-MM-dd");
  const toDate = format(to, "yyyy-MM-dd");
  const formattedFrom = format(from, "PPP");
  const formattedTo = format(to, "PPP");
  const periodLabels: Record<ReportPeriod, string> = {
    "this-week": "This week",
    "last-week": "Last week",
    "this-month": "This month",
    "last-month": "Last month",
    "this-quarter": "This quarter",
    "last-quarter": "Last quarter",
  };

  const clearSummary = () => {
    setSummary("");
    setReportCount(null);
    setIsEditing(false);
    setErrorMessage(null);
  };

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const requestBody = {
        reportType: summaryType,
        departmentId,
        ...(summaryType === "individual" ? { staffId } : {}),
        from: fromDate,
        to: toDate,
      };
      const response = await fetch("/api/ai-summary", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`AI summary API returned an invalid response (HTTP ${response.status})`);
      }

      const result: unknown = await response.json();
      if (!result || typeof result !== "object") {
        throw new Error("AI summary API returned an invalid response");
      }
      const responseData = result as { error?: unknown; summary?: unknown; reportCount?: unknown };
      if (!response.ok) {
        throw new Error(typeof responseData.error === "string"
          ? responseData.error
          : `Unable to generate a report summary (HTTP ${response.status})`);
      }
      if (typeof responseData.summary !== "string" || typeof responseData.reportCount !== "number") {
        throw new Error("AI summary API returned an invalid summary");
      }

      setSummary(responseData.summary);
      setReportCount(responseData.reportCount);
      setIsEditing(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to generate the report summary";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    try {
      const preview = summaryPreviewRef.current;
      if (!preview) throw new Error("Preview the summary before copying it.");

      const plainText = preview.innerText || summary;
      const clipboard = navigator.clipboard;
      if (clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          await clipboard.write([
            new ClipboardItem({
              "text/html": new Blob([preview.innerHTML], { type: "text/html" }),
              "text/plain": new Blob([plainText], { type: "text/plain" }),
            }),
          ]);
          toast.success("Formatted summary copied");
          return;
        } catch {
          if (!clipboard.writeText) throw new Error("Clipboard access is unavailable.");
        }
      }

      if (!clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await clipboard.writeText(plainText);
      toast.info("Copied as plain text; rich formatting is not supported by this browser.");
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : "Unable to copy the summary. Check clipboard permissions and try again.";
      setErrorMessage(message);
      toast.error(message);
    }
  };

  return (
    <Card className="mb-6 overflow-hidden border-primary/20">
      <CardHeader className="bg-primary/[0.03]">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-lg">AI Report Summary</CardTitle>
            <CardDescription className="mt-1">
              Choose a weekly, monthly, or quarterly period independently of the dashboard filters, then generate a Claude summary from ENY Consulting reports.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="summary-type">Summary type</Label>
            <Select
              value={summaryType}
              onValueChange={(value) => {
                if (value !== "individual" && value !== "department") return;
                setSummaryType(value);
                clearSummary();
              }}
            >
              <SelectTrigger id="summary-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="department">Entire department</SelectItem>
                <SelectItem value="individual">Individual role</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="summary-department">Department</Label>
            <Select
              value={departmentId}
              onValueChange={(value) => {
                setDepartmentId(value);
                setStaffId("all");
                clearSummary();
              }}
            >
              <SelectTrigger id="summary-department">
                <SelectValue placeholder="Choose a department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Choose a department</SelectItem>
                {departments.map((department) => (
                  <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {summaryType === "individual" ? (
            <div className="space-y-1.5">
              <Label htmlFor="summary-staff">Staff member</Label>
              <Select
                value={staffId}
                onValueChange={(value) => {
                  setStaffId(value);
                  clearSummary();
                }}
                disabled={departmentId === "all"}
              >
                <SelectTrigger id="summary-staff">
                  <SelectValue placeholder="Choose a staff member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Choose a staff member</SelectItem>
                  {availableStaff.map((member) => (
                    <SelectItem key={member.id} value={member.id}>{member.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="summary-period">Report period</Label>
            <Select
              value={reportPeriod}
              onValueChange={(value) => {
                if (!Object.prototype.hasOwnProperty.call(periodLabels, value)) return;
                setReportPeriod(value as ReportPeriod);
                clearSummary();
              }}
            >
              <SelectTrigger id="summary-period">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(periodLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end">
            <Button className="w-full" onClick={handleGenerate} disabled={!canGenerate}>
              <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
              {isGenerating ? "Generating summary..." : "Generate summary"}
            </Button>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          Reports included: {formattedFrom} – {formattedTo}
        </p>

        {errorMessage && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {errorMessage}
          </p>
        )}

        {summary && (
          <div className="space-y-3 border-t pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-foreground">Generated summary</h3>
                <p className="text-xs text-muted-foreground">
                  Based on {reportCount} submitted {reportCount === 1 ? "report" : "reports"}. Review or edit before sharing.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditing((editing) => !editing)}
                >
                  {isEditing ? (
                    <><Eye className="mr-2 h-4 w-4" aria-hidden="true" />Preview summary</>
                  ) : (
                    <><Pencil className="mr-2 h-4 w-4" aria-hidden="true" />Edit summary</>
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={handleCopy} disabled={isEditing}>
                  <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                  Copy formatted summary
                </Button>
              </div>
            </div>
            {isEditing ? (
              <div className="space-y-2">
                <Textarea
                  aria-label="Editable AI report summary"
                  className="min-h-64 resize-y bg-background font-mono text-sm leading-relaxed"
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Markdown formatting is supported. Preview the summary before copying.
                </p>
              </div>
            ) : (
              <MarkdownSummary content={summary} previewRef={summaryPreviewRef} />
            )}
            <p className="text-xs text-muted-foreground">
              Claude uses only the selected reports and metric values. Passwords, email addresses, and staff profile details are not sent. Individual note fields longer than 1,000 characters are shortened.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
