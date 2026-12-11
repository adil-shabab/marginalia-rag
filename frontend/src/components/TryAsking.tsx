import { useQueries } from "@tanstack/react-query";
import { pollUntilSummary } from "@/lib/queries";
import { MessageSquareText } from "lucide-react";
import { api } from "@/lib/api";
import type { Doc } from "@/lib/types";

/** Ready-made questions from the user's own documents – the fastest way to a first answer. */
export function TryAsking({ docs, onAsk }: { docs: Doc[]; onAsk: (question: string, docId: string) => void }) {
  const recent = docs.slice(0, 3);
  const details = useQueries({ queries: recent.map((d) => ({ queryKey: ["document", d.id], queryFn: () => api.document(d.id), staleTime: 60_000, refetchInterval: pollUntilSummary })) });
  // Specific questions first, one per document before seconds, generic fallbacks only to fill gaps.
  const generic = /^what (is .+ about|are the (most important|key) points.*)\?$/i;
  const per = details.map((q) => (q.data ? q.data.suggested_questions.map((question) => ({ question, doc: q.data! })) : []));
  const ranked = [0, 1, 2].flatMap((i) => per.map((xs) => xs.filter((x) => !generic.test(x.question))[i]).filter(Boolean));
  const fill = per.flat().filter((x) => generic.test(x.question));
  const cards = [...ranked, ...fill].slice(0, 4);
  if (!cards.length) return null;

  return (
    <section className="mt-8" aria-labelledby="try-asking">
      <h2 id="try-asking" className="mb-3 text-sm font-bold text-slate">Try asking</h2>
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {cards.map(({ question, doc }) => (
          <li key={doc.id + question}>
            <button
              onClick={() => onAsk(question, doc.id)}
              className="group flex h-full w-full flex-col gap-2 rounded-panel border border-rule bg-sheet p-4 text-left transition hover:-translate-y-0.5 hover:border-cobalt hover:shadow-[0_10px_30px_-18px_rgb(47_91_234/.6)]"
            >
              <span className="flex gap-2 font-bold leading-snug">
                <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
                {question}
              </span>
              <span className="truncate pl-6 text-[13px] text-slate">in {doc.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
