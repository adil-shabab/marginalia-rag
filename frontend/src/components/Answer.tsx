import clsx from "clsx";
import { AlertTriangle, FileSearch, Info } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Citation, Message } from "@/lib/types";

/** Turn [n] markers into links the markdown renderer can intercept. */
export function linkCitations(text: string, valid: Set<number>) {
  return text.replace(/\[(\d{1,2})\](?!\()/g, (m, n) => (valid.has(Number(n)) ? `[${n}](#cite-${n})` : m));
}

export function Answer({
  message, active, onCite,
}: { message: Message; active?: number | null; onCite: (c: Citation) => void }) {
  const byN = new Map(message.citations.map((c) => [c.n, c]));
  const status = message.status;

  if (status === "not_found" || status === "redacted" || status === "error") {
    const Icon = status === "not_found" ? FileSearch : status === "redacted" ? Info : AlertTriangle;
    return (
      <div className={clsx("flex gap-3 rounded-panel border px-4 py-3", status === "error" ? "border-danger/30 bg-danger/5" : "border-rule bg-paper")}>
        <Icon className={clsx("mt-0.5 h-5 w-5 shrink-0", status === "error" ? "text-danger" : "text-slate")} />
        <div>
          {status === "not_found" && <p className="font-bold">Not in your documents</p>}
          <p className={clsx(status === "not_found" && "text-slate")}>{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="prose-answer text-[16px] leading-7">
      {status === "extractive" && (
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-rule/60 px-2.5 py-0.5 text-[12px] text-slate">
          <Info className="h-3.5 w-3.5" /> Showing matching passages – AI answers are off on this server
        </p>
      )}
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            const m = href?.match(/^#cite-(\d+)$/);
            if (m) {
              const c = byN.get(Number(m[1]));
              if (!c) return <>{children}</>;
              return (
                <button
                  type="button"
                  onClick={() => onCite(c)}
                  aria-label={`Source ${c.n}: ${c.document_title}${c.page_start ? `, page ${c.page_start}` : ""}`}
                  className={clsx(
                    "mx-0.5 inline-grid h-[18px] min-w-[18px] -translate-y-[3px] place-items-center rounded-[5px] px-1 align-baseline text-[11px] font-bold leading-none transition",
                    active === c.n ? "bg-ink text-paper" : "bg-marker text-[#1B2440] hover:bg-ink hover:text-paper",
                  )}
                >
                  {c.n}
                </button>
              );
            }
            return <a href={href} target="_blank" rel="noreferrer noopener" className="text-cobalt underline">{children}</a>;
          },
        }}
      >
        {linkCitations(message.content, new Set(byN.keys()))}
      </ReactMarkdown>
      {message.pending && <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-ink/60 align-middle" aria-hidden />}
    </div>
  );
}
