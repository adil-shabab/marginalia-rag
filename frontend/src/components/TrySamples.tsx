import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useUploads } from "@/lib/uploads";
import { useToast } from "@/lib/toast";

export const SAMPLES = [
  { file: "sample-lease-agreement.pdf", what: "a rental contract" },
  { file: "sample-quarterly-report.pdf", what: "a financial report full of tables" },
  { file: "sample-air-purifier-manual.pdf", what: "an 8-page product manual" },
  { file: "sample-vendor-proposal.pdf", what: "a proposal with a hidden instruction aimed at AI" },
];

/** No file at hand? Load realistic sample documents into the user's own (private) library. */
export function TrySamples({ compact }: { compact?: boolean }) {
  const { uploadFiles } = useUploads();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    try {
      const files = await Promise.all(
        SAMPLES.map(async ({ file }) => {
          const res = await fetch(`/samples/${file}`);
          if (!res.ok) throw new Error(file);
          return new File([await res.blob()], file, { type: "application/pdf" });
        }),
      );
      uploadFiles(files, { quiet: false });
    } catch {
      toast("error", "Couldn’t load the sample documents. Try again, or upload your own files.");
    } finally {
      setBusy(false);
    }
  }

  if (compact)
    return (
      <button onClick={load} disabled={busy} className="inline-flex items-center gap-1.5 font-bold text-cobalt hover:underline disabled:opacity-60">
        <Sparkles className="h-4 w-4" /> {busy ? "Adding samples…" : "Try with sample documents"}
      </button>
    );

  return (
    <div className="flex flex-col gap-3 rounded-panel border border-rule bg-sheet p-4 sm:flex-row sm:items-center">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cobalt/10 text-cobalt">
        <Sparkles className="h-5 w-5" />
      </span>
      <div className="flex-1">
        <p className="font-bold">No file to hand? Try it with sample documents</p>
        <p className="text-[14px] text-slate">
          Four realistic files: {SAMPLES.map((s) => s.what).join(", ")}. They go into your private library and you can delete them any time.
        </p>
      </div>
      <button
        onClick={load}
        disabled={busy}
        className="shrink-0 rounded-field border border-cobalt px-4 py-2 font-bold text-cobalt transition hover:bg-cobalt hover:text-white disabled:opacity-60"
      >
        {busy ? "Adding…" : "Add samples"}
      </button>
    </div>
  );
}
