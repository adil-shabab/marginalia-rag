import clsx from "clsx";
import type { Doc } from "@/lib/types";

/** What can the user do with this document right now – in words, not system states. */
export function docState(d: Doc): { label: string; tone: "ok" | "busy" | "bad" | "mixed" } {
  const l = d.latest;
  if (!l) return { label: "No file", tone: "bad" };
  if (l.status === "queued" || l.status === "processing") {
    return d.current ? { label: `Reading v${l.version_no}`, tone: "mixed" } : { label: "Reading…", tone: "busy" };
  }
  if (l.status === "failed") return d.current ? { label: `v${l.version_no} failed`, tone: "mixed" } : { label: "Couldn’t read", tone: "bad" };
  return { label: "Ready", tone: "ok" };
}

export function StatusDot({ doc, withLabel }: { doc: Doc; withLabel?: boolean }) {
  const s = docState(doc);
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-slate">
      <span
        className={clsx(
          "h-2 w-2 shrink-0 rounded-full",
          s.tone === "ok" && "bg-ok",
          s.tone === "busy" && "animate-pulse2 bg-cobalt",
          s.tone === "mixed" && "animate-pulse2 bg-marker",
          s.tone === "bad" && "bg-danger",
        )}
        aria-hidden
      />
      {withLabel ? s.label : <span className="sr-only">{s.label}</span>}
    </span>
  );
}
