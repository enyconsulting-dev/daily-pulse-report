import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MarkdownSummary from "../components/MarkdownSummary";

describe("MarkdownSummary", () => {
  it("renders headings, emphasis, lists, and tables as formatted HTML", () => {
    const { container } = render(
      <MarkdownSummary
        content={"# Weekly Summary\n\n## Highlights\n\n**Completed:**\n\n- First task\n- Second task\n\n| Metric | Value |\n| --- | ---: |\n| Reports | 4 |"}
      />,
    );

    expect(screen.getByRole("heading", { name: "Weekly Summary", level: 1 })).toHaveStyle({
      textAlign: "center",
    });
    expect(screen.getByRole("heading", { name: "Highlights", level: 2 })).toBeInTheDocument();
    expect(container.querySelector("strong")?.textContent).toBe("Completed:");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelector("table th")?.textContent).toBe("Metric");
    expect(container.querySelector("table td")?.textContent).toBe("Reports");
  });

  it("does not render raw HTML from report content", () => {
    const { container } = render(
      <MarkdownSummary content={'<img src=x onerror="alert(1)">\n\nSafe summary'} />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Safe summary")).toBeInTheDocument();
  });
});
