import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isBusy, useDocuments } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import { useUploads } from "@/lib/uploads";
import type { Doc } from "@/lib/types";

/** Tells the user the moment a document they're waiting on can be asked about – wherever they are. */
export function ReadyNotifier() {
  const docs = useDocuments();
  const toast = useToast();
  const nav = useNavigate();
  const wasBusy = useRef<Map<string, number>>(new Map());
  const notified = useRef<Set<string>>(new Set());
  // Files uploaded in this session are watched even if reading finished before we ever saw them "busy"
  // (small files are read in about a second – faster than the list refreshes).
  const { items } = useUploads();
  const uploaded = items.filter((i) => i.state === "done" && i.docId).map((i) => i.docId!);

  useEffect(() => {
    if (!docs.data) return;
    const ready: Doc[] = [];
    const failed: Doc[] = [];
    for (const d of docs.data) {
      const prev = wasBusy.current.get(d.id);
      const fresh = uploaded.includes(d.id) && !notified.current.has(d.id);
      if (isBusy(d)) wasBusy.current.set(d.id, d.latest!.version_no);
      else if (prev !== undefined || fresh) {
        wasBusy.current.delete(d.id);
        notified.current.add(d.id);
        if (d.latest?.status === "ready") ready.push(d);
        else if (d.latest?.status === "failed") failed.push(d);
      }
    }
    // Several files finishing together get one notice, not a stack of them.
    if (ready.length === 1) {
      const d = ready[0];
      const text = d.latest!.version_no > 1 ? `Version ${d.latest!.version_no} of “${d.title}” is ready. Answers now use it.` : `“${d.title}” is ready.`;
      toast("success", text, { label: "Ask about it", onClick: () => nav(`/?doc=${d.id}`) });
    } else if (ready.length > 1) {
      toast("success", `${ready.length} documents are ready.`, { label: "Ask a question", onClick: () => { nav("/"); setTimeout(() => document.getElementById("composer")?.focus(), 50); } });
    }
    if (failed.length === 1) toast("error", `Couldn’t read “${failed[0].title}”.`, { label: "See why", onClick: () => nav(`/documents/${failed[0].id}`) });
    else if (failed.length > 1) toast("error", `Couldn’t read ${failed.length} documents.`, { label: "See which", onClick: () => nav("/documents") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs.data, uploaded.join(","), toast, nav]);
  return null;
}
