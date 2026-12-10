import { describe, expect, it } from "vitest";
import { buildGoogleChatNotification } from "../../lib/googleChatNotification";

describe("buildGoogleChatNotification", () => {
  it("includes the report's three note sections and metric values", () => {
    const notification = buildGoogleChatNotification({
      staffName: "Ada Lovelace",
      departmentName: "Engineering",
      reportDate: "2026-12-10",
      completedTasks: "Finished the release",
      blockers: "Waiting on review",
      nextPriorities: "Deploy the approved changes",
      metrics: [
        { metric_name: "Tickets resolved", metric_type: "number", value: 7 },
        { metric_name: "Completion rate", metric_type: "percentage", value: 80 },
      ],
    });

    const widgets = notification.cards[0].sections[0].widgets;
    const paragraphs = widgets.map((widget) => widget.textParagraph.text);

    expect(paragraphs).toContain("<b>✓ Key tasks completed:</b>\nFinished the release");
    expect(paragraphs).toContain("<b>⚠️ Blockers:</b>\nWaiting on review");
    expect(paragraphs).toContain("<b>→ Priorities for the next day:</b>\nDeploy the approved changes");
    expect(paragraphs).toContain("<b>Key Metrics:</b>\nTickets resolved: 7\nCompletion rate: 80%");
  });

  it("omits empty note sections and escapes user-submitted markup", () => {
    const notification = buildGoogleChatNotification({
      staffName: "Ada <script>",
      departmentName: "Engineering",
      reportDate: "2026-12-10",
      completedTasks: "",
      blockers: "<img src=x>",
      nextPriorities: "",
      metrics: [{ metric_name: "A & B", metric_type: "number", value: 1 }],
    });

    const paragraphs = notification.cards[0].sections[0].widgets.map((widget) => widget.textParagraph.text);

    expect(paragraphs).toContain("<b>Staff:</b> Ada &lt;script&gt;\n<b>Department:</b> Engineering");
    expect(paragraphs).toContain("<b>⚠️ Blockers:</b>\n&lt;img src=x&gt;");
    expect(paragraphs).toContain("<b>Key Metrics:</b>\nA &amp; B: 1");
    expect(paragraphs.some((paragraph) => paragraph.includes("Key tasks completed"))).toBe(false);
    expect(paragraphs.some((paragraph) => paragraph.includes("Priorities for the next day"))).toBe(false);
  });
});
