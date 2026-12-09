import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { getReportPeriodRange } from "../../lib/reportPeriod";

describe("getReportPeriodRange", () => {
  const date = new Date(2026, 11, 9);

  it("uses the current week through today and the full previous week", () => {
    const thisWeek = getReportPeriodRange("this-week", date);
    const lastWeek = getReportPeriodRange("last-week", date);

    expect(format(thisWeek.from, "yyyy-MM-dd")).toBe("2026-12-06");
    expect(format(thisWeek.to, "yyyy-MM-dd")).toBe("2026-12-09");
    expect(format(lastWeek.from, "yyyy-MM-dd")).toBe("2026-11-29");
    expect(format(lastWeek.to, "yyyy-MM-dd")).toBe("2026-12-05");
  });

  it("uses month-to-date and the full previous month", () => {
    const thisMonth = getReportPeriodRange("this-month", date);
    const lastMonth = getReportPeriodRange("last-month", date);

    expect(format(thisMonth.from, "yyyy-MM-dd")).toBe("2026-12-01");
    expect(format(thisMonth.to, "yyyy-MM-dd")).toBe("2026-12-09");
    expect(format(lastMonth.from, "yyyy-MM-dd")).toBe("2026-11-01");
    expect(format(lastMonth.to, "yyyy-MM-dd")).toBe("2026-11-30");
  });

  it("supports the current and previous quarter", () => {
    const thisQuarter = getReportPeriodRange("this-quarter", date);
    const lastQuarter = getReportPeriodRange("last-quarter", date);

    expect(format(thisQuarter.from, "yyyy-MM-dd")).toBe("2026-10-01");
    expect(format(thisQuarter.to, "yyyy-MM-dd")).toBe("2026-12-09");
    expect(format(lastQuarter.from, "yyyy-MM-dd")).toBe("2026-07-01");
    expect(format(lastQuarter.to, "yyyy-MM-dd")).toBe("2026-09-30");
  });
});
