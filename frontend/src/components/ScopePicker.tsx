import clsx from "clsx";
import { Check, ChevronDown, Library } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDocuments } from "@/lib/queries";

/** Choose which documents to search: all, or a hand-picked set. */
export function ScopePicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const docs = useDocuments();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const ready = (docs.data || []).filter((d) => d.current);
  const label =
    value.length === 0 ? "All documents" : value.length === 1 ? docs.data?.find((d) => d.id === value[0])?.title ?? "1 document" : `${value.length} documents`;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex max-w-[280px] items-center gap-2 rounded-full border border-rule bg-sheet px-3 py-1.5 text-[13px] hover:border-slate/40"
      >
        <Library className="h-3.5 w-3.5 shrink-0 text-slate" />
        <span className="text-slate">Searching</span>
        <span className="truncate font-bold">{label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate" />
      </button>
      {open && (
        <div className="absolute left-0 top-10 z-30 w-[min(86vw,320px)] animate-slide-in rounded-panel border border-rule bg-sheet p-1 shadow-xl" role="listbox" aria-multiselectable>
          <button
            role="option"
            aria-selected={value.length === 0}
            onClick={() => { onChange([]); setOpen(false); }}
            className="flex w-full items-center gap-2 rounded-field px-3 py-2 text-left text-[14px] hover:bg-rule/40"
          >
            <span className="flex-1 font-bold">All documents</span>
            {value.length === 0 && <Check className="h-4 w-4 text-cobalt" />}
          </button>
          <div className="my-1 border-t border-rule" />
          <div className="max-h-64 overflow-y-auto">
            {ready.length === 0 && <p className="px-3 py-2 text-[13px] text-slate">No documents are ready yet.</p>}
            {ready.map((d) => (
              <button
                key={d.id}
                role="option"
                aria-selected={value.includes(d.id)}
                onClick={() => toggle(d.id)}
                className="flex w-full items-center gap-2 rounded-field px-3 py-2 text-left text-[14px] hover:bg-rule/40"
              >
                <span className={clsx("grid h-4 w-4 shrink-0 place-items-center rounded border", value.includes(d.id) ? "border-cobalt bg-cobalt text-white" : "border-rule")}>
                  {value.includes(d.id) && <Check className="h-3 w-3" />}
                </span>
                <span className="truncate">{d.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
