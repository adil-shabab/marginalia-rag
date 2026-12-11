import clsx from "clsx";
import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type MenuItem = { label: string; icon: ReactNode; onSelect: () => void; danger?: boolean };

/** Small actions menu: Esc / click outside closes, arrow keys move between items. */
export function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const first = root.current?.querySelector<HTMLButtonElement>("[role=menuitem]");
    first?.focus();
    const click = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); root.current?.querySelector<HTMLButtonElement>("[aria-haspopup]")?.focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const els = Array.from(root.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? []);
        const i = els.indexOf(document.activeElement as HTMLButtonElement);
        els[(i + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length]?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((x) => !x)}
        className="grid h-8 w-8 place-items-center rounded-full text-slate hover:bg-rule/60 hover:text-ink"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-9 z-20 w-48 animate-slide-in overflow-hidden rounded-field border border-rule bg-sheet py-1 shadow-xl">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              onClick={() => { setOpen(false); it.onSelect(); }}
              className={clsx("flex w-full items-center gap-2.5 px-3 py-2 text-left text-[14px] hover:bg-paper focus:bg-paper", it.danger && "text-danger")}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
