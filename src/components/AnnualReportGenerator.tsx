import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ChevronDown, FileDown, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MarkdownSummary from "@/components/MarkdownSummary";

interface AnnualReportGeneratorProps {
  staff: Array<{ id: string; name: string }>;
}

export default function AnnualReportGenerator({ staff }: AnnualReportGeneratorProps) {
  const currentYear = new Date().getFullYear();
  const [staffId, setStaffId] = useState("");
  const [year, setYear] = useState(String(currentYear));
  const [summary, setSummary] = useState("");
  const [reportCount, setReportCount] = useState<number | null>(null);
  const [firstRecordedReportDate, setFirstRecordedReportDate] = useState<string | null>(null);
  const [generatedFor, setGeneratedFor] = useState<{ staffName: string; year: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearReport = () => {
    setSummary("");
    setReportCount(null);
    setFirstRecordedReportDate(null);
    setGeneratedFor(null);
    setErrorMessage(null);
  };

  const handleSavePdf = () => {
    const cleanup = () => document.body.classList.remove("annual-report-exporting");
    document.body.classList.add("annual-report-exporting");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  };

  const handleGenerate = async () => {
    if (!staffId || !/^\d{4}$/.test(year) || Number(year) < 2000 || Number(year) > currentYear) {
      const message = "Choose a staff member and a valid calendar year.";
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/ai-summary", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportType: "annual-individual",
          staffId,
          from: `${year}-01-01`,
          to: `${year}-12-31`,
        }),
      });

      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`Annual report API returned an invalid response (HTTP ${response.status})`);
      }

      const result: unknown = await response.json();
      if (!result || typeof result !== "object") {
        throw new Error("Annual report API returned an invalid response");
      }
      const data = result as {
        error?: unknown;
        summary?: unknown;
        reportCount?: unknown;
        firstRecordedReportDate?: unknown;
      };
      if (!response.ok) {
        throw new Error(typeof data.error === "string"
          ? data.error
          : `Unable to generate the annual report (HTTP ${response.status})`);
      }
      if (
        typeof data.summary !== "string" ||
        typeof data.reportCount !== "number" ||
        typeof data.firstRecordedReportDate !== "string" ||
        Number.isNaN(parseISO(data.firstRecordedReportDate).getTime())
      ) {
        throw new Error("Annual report API returned an invalid report");
      }

      setSummary(data.summary);
      setReportCount(data.reportCount);
      setFirstRecordedReportDate(data.firstRecordedReportDate);
      setGeneratedFor({
        staffName: staff.find((member) => member.id === staffId)?.name ?? "Staff member",
        year,
      });
      setIsExpanded(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to generate the annual report";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Card className="annual-report-print mb-6 overflow-hidden border-primary/20">
      <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="annual-report-intro group flex w-full items-center justify-between gap-4 bg-primary/[0.03] px-6 py-4 text-left transition-colors hover:bg-primary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="shrink-0 rounded-xl bg-primary/10 p-2.5 text-primary">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-foreground">AI Yearly Self-Report</span>
                <span className="mt-1 block text-sm font-normal text-muted-foreground">
                  Generate a first-person report from a full year of submitted work and metrics.
                </span>
              </span>
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
              aria-hidden="true"
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-5 border-t pt-5">
            <div className="annual-report-controls grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
              <div className="space-y-1.5">
                <Label htmlFor="annual-report-staff">Staff member</Label>
                <Select
                  value={staffId}
                  onValueChange={(value) => {
                    setStaffId(value);
                    clearReport();
                  }}
                >
                  <SelectTrigger id="annual-report-staff">
                    <SelectValue placeholder="Choose a staff member" />
                  </SelectTrigger>
                  <SelectContent>
                    {staff.map((member) => (
                      <SelectItem key={member.id} value={member.id}>{member.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="annual-report-year">Calendar year</Label>
                <Input
                  id="annual-report-year"
                  type="number"
                  min={2000}
                  max={currentYear}
                  step={1}
                  value={year}
                  onChange={(event) => {
                    setYear(event.target.value);
                    clearReport();
                  }}
                />
              </div>
              <div className="flex items-end">
                <Button className="w-full" onClick={handleGenerate} disabled={!staffId || isGenerating}>
                  <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
                  {isGenerating ? "Generating report..." : "Generate yearly report"}
                </Button>
              </div>
            </div>

            <p className="annual-report-controls text-sm text-muted-foreground">
              The AI reviews reports from January 1 through December 31 across all recorded departments. Results reflect submitted data only.
            </p>

            {errorMessage && (
              <p role="alert" className="annual-report-controls rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {errorMessage}
              </p>
            )}

            {summary && generatedFor && reportCount !== null && firstRecordedReportDate && (
              <div className="space-y-4 border-t pt-5">
                <div className="annual-report-controls flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-foreground">Your {generatedFor.year} yearly report</h3>
                    <p className="text-sm text-muted-foreground">
                      Based on {reportCount} submitted {reportCount === 1 ? "report" : "reports"} across all recorded departments.
                    </p>
                  </div>
                  <Button variant="outline" onClick={handleSavePdf}>
                    <FileDown className="mr-2 h-4 w-4" aria-hidden="true" />
                    Save as PDF
                  </Button>
                </div>
                <p className="annual-report-controls text-xs text-muted-foreground">
                  First report available in this year: {format(parseISO(firstRecordedReportDate), "PPP")}. This is a records-coverage marker, not a confirmed employment start date.
                  When the print dialog opens, choose “Save as PDF”.
                </p>
                <div className="annual-report-heading hidden">
                  <h1 className="text-center text-2xl font-bold">Yearly Self-Report</h1>
                  <p className="text-center text-sm text-muted-foreground">
                    {generatedFor.staffName} · {generatedFor.year} · ENY Consulting
                  </p>
                  <p className="text-center text-xs text-muted-foreground">
                    Based on {reportCount} submitted reports · First recorded report: {format(parseISO(firstRecordedReportDate), "PPP")}
                  </p>
                </div>
                <MarkdownSummary content={summary} />
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
