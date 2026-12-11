import { useQueries } from "@tanstack/react-query";
import { Check, Copy, CornerDownRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Message } from "@/lib/types";

/** Plain-text copy of an answer: markers removed, sources listed underneath. */
export function answerAsText(m: Message) {
  const body = m.content.replace(/\s?\[(\d{1,2})\]/g, "").replace(/\*\*/g, "").trim();
  if (!m.citations.length) return body;
  const src = m.citations.map((c) => `${c.n}. ${c.document_title}${c.page_start ? `, page ${c.page_start}` : ""}`);
  return `${body}\n\nSources:\n${src.join("\n")}`;
}

export function MessageActions({ message, onAskAgain }: { message: Message; onAskAgain?: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(answerAsText(message));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const btn = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] text-slate transition hover:bg-rule/50 hover:text-ink";
  const canCopy = message.status === "answered" || message.status === "extractive";
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {canCopy && (
        <button onClick={copy} className={btn} aria-live="polite">
          {copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      )}
      {onAskAgain && (
        <button onClick={onAskAgain} className={btn}>
          <RotateCcw className="h-3.5 w-3.5" /> Ask again
        </button>
      )}
    </div>
  );
}

/** Next questions from the documents the last answer used – keeps the conversation moving. */
export function FollowUps({ message, asked, onAsk }: { message: Message; asked: string[]; onAsk: (q: string) => void }) {
  const docIds = [...new Set(message.citations.map((c) => c.document_id))].slice(0, 2);
  const details = useQueries({ queries: docIds.map((id) => ({ queryKey: ["document", id], queryFn: () => api.document(id), staleTime: 60_000, retry: false })) });
  const seen = new Set(asked.map((q) => q.toLowerCase().trim()));
  const qs = details.flatMap((d) => d.data?.suggested_questions ?? []).filter((q) => !seen.has(q.toLowerCase())).slice(0, 3);
  if (!qs.length) return null;
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-[13px] font-bold text-slate">Ask next</p>
      <div className="flex flex-col items-start gap-1.5">
        {qs.map((q) => (
          <button key={q} onClick={() => onAsk(q)} className="inline-flex items-start gap-2 rounded-field px-2 py-1 text-left text-[15px] text-cobalt hover:bg-cobalt/5">
            <CornerDownRight className="mt-1 h-3.5 w-3.5 shrink-0" /> {q}
          </button>
        ))}
      </div>
    </div>
  );
}
