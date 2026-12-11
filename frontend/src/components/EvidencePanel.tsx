import clsx from "clsx";
import { ArrowUpRight, FileText, History, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { pages } from "@/lib/format";
import { highlightProse, highlightRows, parseTable } from "@/lib/highlight";
import { useToast } from "@/lib/toast";
import type { Citation } from "@/lib/types";

export function pageLabel(c: Pick<Citation, "page_start" | "page_end">) {
  if (!c.page_start) return "";
  return c.page_end && c.page_end !== c.page_start ? `Pages ${c.page_start}–${c.page_end}, ` : `Page ${c.page_start}, `;
}

/** Shows the exact passage behind an answer, with the supporting part drawn over in highlighter. */
export function EvidencePanel({ citation, claim, onClose }: { citation: Citation; claim: string; onClose: () => void }) {
  const toast = useToast();
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const table = citation.kind === "table" ? parseTable(citation.snippet) : null;

  async function openPage() {
    try {
      const url = await api.fileUrl(citation.document_id);
      // Browsers' PDF viewers honour #page=N.
      window.open(citation.page_start ? `${url}#page=${citation.page_start}` : url, "_blank", "noopener");
    } catch (e) {
      toast("error", (e as ApiError).message);
    }
  }

  return (
    <aside
      aria-label={`Source ${citation.n}`}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[75dvh] animate-slide-in overflow-y-auto rounded-t-[20px] border-t border-rule bg-paper shadow-2xl xl:static xl:z-auto xl:max-h-none xl:w-[420px] xl:shrink-0 xl:rounded-none xl:border-l xl:border-t-0 xl:shadow-none"
    >
      <div className="sticky top-0 flex items-start gap-3 border-b border-rule bg-paper/95 px-5 py-4 backdrop-blur">
        <span className="mt-0.5 grid h-6 min-w-6 place-items-center rounded-[6px] bg-marker px-1.5 text-[12px] font-bold text-[#1B2440]">{citation.n}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{citation.document_title}</p>
          <p className="text-[13px] text-slate">
            {pageLabel(citation)}version {citation.version_no}
            {citation.kind === "table" ? ", from a table" : ""}
          </p>
        </div>
        <button ref={closeBtn} onClick={onClose} aria-label="Close source" className="rounded p-1 text-slate hover:bg-rule/50 hover:text-ink">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4 px-5 py-5">
        {citation.outdated && (
          <p className="flex gap-2 rounded-field border border-marker bg-marker/15 px-3 py-2 text-[13px]">
            <History className="mt-0.5 h-4 w-4 shrink-0" />
            This answer used version {citation.version_no}. The document has been updated since – ask again to use the latest version.
          </p>
        )}

        {/* The page excerpt, set like paper */}
        <div className="rounded-panel border border-rule bg-white p-5 text-[15px] leading-7 text-[#1B2440] shadow-sm">
          {table ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px] leading-snug">
                <thead>
                  <tr>{table.header.map((h, i) => <th key={i} className="border-b border-[#DDE3EE] px-2 py-1.5 text-left font-bold">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {(() => {
                    const hits = highlightRows(table.rows, claim);
                    return table.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j} className="border-b border-[#DDE3EE]/70 px-2 py-1.5">
                            {hits.has(i) ? <span className="marker marker-draw" style={{ animationDelay: `${150 + j * 60}ms` }}>{c}</span> : c}
                          </td>
                        ))}
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          ) : (
            <p>
              {highlightProse(citation.snippet, claim).map((s, i) => (
                <span key={i}>
                  {s.hit ? <mark className="marker marker-draw bg-transparent">{s.text}</mark> : <span className="text-[#5B6478]">{s.text}</span>}{" "}
                </span>
              ))}
            </p>
          )}
        </div>
        <p className="text-[12px] text-slate">
          Highlighted: the part of this passage that matches the answer. Read the whole passage to be sure.
        </p>

        <div className="flex flex-wrap gap-2">
          <button onClick={openPage} className="inline-flex items-center gap-1.5 rounded-field border border-rule bg-sheet px-3 py-2 text-[14px] font-bold hover:border-cobalt">
            <ArrowUpRight className="h-4 w-4" /> {citation.page_start ? `Open page ${citation.page_start}` : "Open file"}
          </button>
          <Link to={`/documents/${citation.document_id}`} className="inline-flex items-center gap-1.5 rounded-field px-3 py-2 text-[14px] text-slate hover:text-ink">
            <FileText className="h-4 w-4" /> Document details
          </Link>
        </div>
      </div>
    </aside>
  );
}

/** Compact list of sources under an answer. */
export function SourceList({ citations, active, onOpen }: { citations: Citation[]; active?: number | null; onOpen: (c: Citation) => void }) {
  if (!citations.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {citations.map((c) => (
        <button
          key={c.n}
          onClick={() => onOpen(c)}
          className={clsx(
            "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition",
            active === c.n ? "border-ink bg-ink text-paper" : "border-rule bg-sheet text-slate hover:border-slate/50 hover:text-ink",
          )}
        >
          <span className={clsx("grid h-4 min-w-4 place-items-center rounded px-1 text-[10px] font-bold", active === c.n ? "bg-marker text-[#1B2440]" : "bg-marker/80 text-[#1B2440]")}>{c.n}</span>
          <span className="truncate">{c.document_title}</span>
          {c.page_start && <span className="shrink-0">{pages(c.page_start, c.page_end)}</span>}
          {c.outdated && <History className="h-3 w-3 shrink-0" aria-label="from an older version" />}
        </button>
      ))}
    </div>
  );
}
