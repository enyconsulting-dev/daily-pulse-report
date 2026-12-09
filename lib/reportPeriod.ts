import {
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";

export type ReportPeriod =
  | "this-week"
  | "last-week"
  | "this-month"
  | "last-month"
  | "this-quarter"
  | "last-quarter";

export function getReportPeriodRange(period: ReportPeriod, date: Date = new Date()) {
  switch (period) {
    case "this-week":
      return { from: startOfWeek(date), to: date };
    case "last-week": {
      const lastWeekEnd = subDays(startOfWeek(date), 1);
      return { from: startOfWeek(lastWeekEnd), to: endOfWeek(lastWeekEnd) };
    }
    case "this-month":
      return { from: startOfMonth(date), to: date };
    case "last-month": {
      const lastMonthDate = subMonths(date, 1);
      return { from: startOfMonth(lastMonthDate), to: endOfMonth(lastMonthDate) };
    }
    case "this-quarter":
      return { from: startOfQuarter(date), to: date };
    case "last-quarter": {
      const lastQuarterEnd = subDays(startOfQuarter(date), 1);
      return { from: startOfQuarter(lastQuarterEnd), to: endOfQuarter(lastQuarterEnd) };
    }
  }
}
