import clsx from "clsx";
import { ChevronDown, FileText, Info, Table2 } from "lucide-react";
import { useState } from "react";
import { highlightProse, highlightRows, parseTable } from "@/lib/highlight";
import { dedupe, focusQuestion, rankForQuestion } from "@/lib/passages";
import type { Citation } from "@/lib/types";

function where(c: Citation) {
  if (!c.page_start) return "";
  return c.page_end && c.page_end !== c.page_start ? `pages ${c.page_start}–${c.page_end}` : `page ${c.page_start}`;
}

/** The part of a passage that matters for this question: the matching sentences, or matching table rows. */
function Excerpt({ c, question: asked, full }: { c: Citation; question: string; full: boolean }) {
  const question = focusQuestion(asked, c.document_title);
  const table = c.kind === "table" ? parseTable(c.snippet) : null;
  if (table) {
    const hits = highlightRows(table.rows, question);
    const rows = full || !hits.size ? table.rows.map((r, i) => [r, i] as const) : table.rows.flatMap((r, i) => (hits.has(i) ? [[r, i] as const] : []));
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[14px] leading-snug">
          <thead>
            <tr>{table.header.map((h, i) => <th key={i} className="border-b border-rule px-2 py-1.5 text-left text-[13px] text-slate">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(([r, i]) => (
              <tr key={i}>
                {r.map((cell, j) => (
                  <td key={j} className="border-b border-rule/60 px-2 py-1.5">
                    {hits.has(i) ? <span className="marker">{cell}</span> : cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const parts = highlightProse(c.snippet, question);
  const anyHit = parts.some((p) => p.hit);
  return (
    <p className="text-[16px] leading-7">
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="marker bg-transparent text-ink">{p.text} </mark>
        ) : full || !anyHit ? (
          <span key={i} className="text-slate">{p.text} </span>
        ) : null,
      )}
    </p>
  );
}

/** Passages mode (no AI): best match first, the key sentence highlighted, everything else one click away. */
export function PassagesAnswer({ citations, question, active, onOpen }: {
  citations: Citation[]; question: string; active?: number | null; onOpen: (c: Citation) => void;
}) {
  const [best, ...rest] = rankForQuestion(dedupe(citations), question);
  const [full, setFull] = useState(false);
  const [more, setMore] = useState(false);
  if (!best) return null;
  const Icon = (c: Citation) => (c.kind === "table" ? Table2 : FileText);
  const BestIcon = Icon(best);

  return (
    <div className="space-y-3">
      <p className="inline-flex items-center gap-1.5 text-[13px] text-slate">
        <Info className="h-3.5 w-3.5" /> Best match in your documents. AI-written answers are off on this server.
      </p>

      <article className="rounded-panel border border-rule bg-sheet p-4 shadow-[0_8px_30px_-20px_rgb(27_36_64/.35)]">
        <header className="mb-2 flex items-center gap-2 text-[14px]">
          <BestIcon className="h-4 w-4 shrink-0 text-slate" />
          <span className="truncate font-bold">{best.document_title}</span>
          <span className="shrink-0 text-slate">{where(best)}</span>
        </header>
        <Excerpt c={best} question={question} full={full} />
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-bold">
          <button onClick={() => setFull((x) => !x)} className="text-cobalt hover:underline">
            {full ? "Show less" : best.kind === "table" ? "Show the whole table" : "Show the whole passage"}
          </button>
          <button
            onClick={() => onOpen(best)}
            className={clsx("hover:underline", active === best.n ? "text-ink" : "text-cobalt")}
            aria-label={`Source ${best.n}: ${best.document_title}${best.page_start ? `, page ${best.page_start}` : ""}`}
          >
            Open source
          </button>
        </div>
      </article>

      {rest.length > 0 && (
        <div>
          <button onClick={() => setMore((x) => !x)} aria-expanded={more} className="inline-flex items-center gap-1 text-[14px] font-bold text-slate hover:text-ink">
            <ChevronDown className={clsx("h-4 w-4 transition", more && "rotate-180")} />
            {more ? "Hide" : "Show"} {rest.length} more {rest.length === 1 ? "passage" : "passages"}
          </button>
          {more && (
            <ul className="mt-2 space-y-2">
              {rest.map((c) => {
                const I = Icon(c);
                return (
                  <li key={c.n}>
                    <button
                      onClick={() => onOpen(c)}
                      aria-label={`Source ${c.n}: ${c.document_title}${c.page_start ? `, page ${c.page_start}` : ""}`}
                      className={clsx("w-full rounded-panel border px-4 py-3 text-left transition hover:border-cobalt", active === c.n ? "border-ink" : "border-rule")}
                    >
                      <span className="mb-1 flex items-center gap-2 text-[13px]">
                        <I className="h-3.5 w-3.5 text-slate" />
                        <span className="truncate font-bold">{c.document_title}</span>
                        <span className="text-slate">{where(c)}</span>
                      </span>
                      <span className="line-clamp-2 text-[14px] text-slate">
                        {c.kind === "table" ? "Table: " + (parseTable(c.snippet)?.header.join(", ") ?? "") : (highlightProse(c.snippet, focusQuestion(question, c.document_title)).find((p) => p.hit)?.text ?? c.snippet)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
