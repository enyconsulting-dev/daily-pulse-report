type NotificationMetric = {
  metric_name: string;
  metric_type: string;
  value: number;
};

type GoogleChatNotificationInput = {
  staffName: string;
  departmentName: string;
  reportDate: string;
  completedTasks: string;
  blockers: string;
  nextPriorities: string;
  metrics: NotificationMetric[];
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildGoogleChatNotification(input: GoogleChatNotificationInput) {
  const metricsText = input.metrics
    .map((metric) => {
      const value = `${metric.value}${metric.metric_type === "percentage" ? "%" : ""}`;
      return `${escapeHtml(metric.metric_name)}: ${value}`;
    })
    .join("\n");

  const widgets = [
    {
      textParagraph: {
        text: `<b>Staff:</b> ${escapeHtml(input.staffName)}\n<b>Department:</b> ${escapeHtml(input.departmentName)}`,
      },
    },
    {
      textParagraph: {
        text: `<b>Key Metrics:</b>\n${metricsText}`,
      },
    },
    ...(input.completedTasks
      ? [{
          textParagraph: {
            text: `<b>✓ Key tasks completed:</b>\n${escapeHtml(input.completedTasks)}`,
          },
        }]
      : []),
    ...(input.blockers
      ? [{
          textParagraph: {
            text: `<b>⚠️ Blockers:</b>\n${escapeHtml(input.blockers)}`,
          },
        }]
      : []),
    ...(input.nextPriorities
      ? [{
          textParagraph: {
            text: `<b>→ Priorities for the next day:</b>\n${escapeHtml(input.nextPriorities)}`,
          },
        }]
      : []),
  ];

  return {
    text: "Daily Report Submission",
    cards: [{
      header: {
        title: "📊 Daily Report Submitted",
        subtitle: input.reportDate,
      },
      sections: [{ widgets }],
    }],
  };
}
