import type { Ref } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownSummaryProps {
  content: string;
  previewRef?: Ref<HTMLElement>;
}

export default function MarkdownSummary({ content, previewRef }: MarkdownSummaryProps) {
  return (
    <article
      ref={previewRef}
      className="prose prose-sm mx-auto max-w-4xl rounded-lg border bg-background px-6 py-5 leading-relaxed text-foreground dark:prose-invert sm:px-8"
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 style={{ textAlign: "center", fontSize: "1.5rem", marginTop: 0 }}>
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 style={{ marginTop: "1.75rem", borderBottom: "1px solid #d1d5db", paddingBottom: "0.35rem" }}>
              {children}
            </h2>
          ),
          table: ({ children }) => (
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              {children}
            </table>
          ),
          th: ({ children }) => (
            <th style={{ border: "1px solid #d1d5db", padding: "0.5rem", fontWeight: 700 }}>
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td style={{ border: "1px solid #d1d5db", padding: "0.5rem" }}>
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
