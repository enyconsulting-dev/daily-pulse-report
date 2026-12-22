import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AnnualReportGenerator from "@/components/AnnualReportGenerator";

describe("AnnualReportGenerator", () => {
  it("shows a compact collapsed section and reveals the form when opened", () => {
    render(<AnnualReportGenerator staff={[{ id: "staff-1", name: "Alex Staff" }]} />);

    expect(screen.getByRole("button", { name: /AI Yearly Self-Report/ })).toBeInTheDocument();
    expect(screen.queryByLabelText("Staff member")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /AI Yearly Self-Report/ }));

    expect(screen.getByLabelText("Staff member")).toBeInTheDocument();
    expect(screen.getByLabelText("Calendar year")).toBeInTheDocument();
  });
});
