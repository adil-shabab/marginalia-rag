import { useEffect, useRef } from "react";
import { Button, Kbd } from "./ui";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

const ROWS: [string[], string][] = [
  [[MOD, "K"], "Start a new chat"],
  [["/"], "Jump to the question box"],
  [["Enter"], "Send your question"],
  [["Shift", "Enter"], "New line in your question"],
  [["Esc"], "Close the source panel or a menu"],
  [["?"], "Show these shortcuts"],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} className="w-[min(92vw,420px)] rounded-panel border border-rule bg-sheet p-0 text-ink shadow-2xl backdrop:bg-[#1B2440]/50">
      <div className="p-6">
        <h2 className="text-xl font-bold">Keyboard shortcuts</h2>
        <dl className="mt-4 divide-y divide-rule">
          {ROWS.map(([keys, what]) => (
            <div key={what} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-[15px]">{what}</dt>
              <dd className="flex shrink-0 gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex justify-end">
          <Button variant="secondary" onClick={onClose} autoFocus>Close</Button>
        </div>
      </div>
    </dialog>
  );
}
