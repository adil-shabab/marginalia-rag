import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isBusy, useDocuments } from "@/lib/queries";
import { useToast } from "@/lib/toast";

/** Tells the user the moment a document they're waiting on can be asked about – wherever they are. */
export function ReadyNotifier() {
  const docs = useDocuments();
  const toast = useToast();
  const nav = useNavigate();
  const wasBusy = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!docs.data) return;
    for (const d of docs.data) {
      const prev = wasBusy.current.get(d.id);
      const busy = isBusy(d);
      if (busy) wasBusy.current.set(d.id, d.latest!.version_no);
      else if (prev !== undefined) {
        wasBusy.current.delete(d.id);
        if (d.latest?.status === "ready") {
          const text = d.latest.version_no > 1 ? `Version ${d.latest.version_no} of “${d.title}” is ready. Answers now use it.` : `“${d.title}” is ready.`;
          toast("success", text, { label: "Ask about it", onClick: () => nav(`/?doc=${d.id}`) });
        } else if (d.latest?.status === "failed") {
          toast("error", `Couldn’t read “${d.title}”.`, { label: "See why", onClick: () => nav(`/documents/${d.id}`) });
        }
      }
    }
  }, [docs.data, toast, nav]);
  return null;
}
