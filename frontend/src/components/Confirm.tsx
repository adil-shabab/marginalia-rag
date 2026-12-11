import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./ui";

/** Accessible confirmation dialog built on <dialog> (focus trap + Esc for free). */
export function Confirm({
  open, title, body, confirmLabel, onConfirm, onClose, busy,
}: { open: boolean; title: string; body: ReactNode; confirmLabel: string; onConfirm: () => void; onClose: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="w-[min(92vw,440px)] rounded-panel border border-rule bg-sheet p-0 text-ink shadow-2xl backdrop:bg-[#1B2440]/50"
    >
      <div className="p-6">
        <h2 className="text-xl font-bold">{title}</h2>
        <div className="mt-2 text-slate">{body}</div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} autoFocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
