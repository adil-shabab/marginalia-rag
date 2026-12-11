import { useEffect, useRef, useState } from "react";
import { Button, Field, Input } from "./ui";

export function RenameDialog({ open, initial, onSave, onClose, busy }: {
  open: boolean; initial: string; onSave: (title: string) => void; onClose: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setValue(initial); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open, initial]);
  return (
    <dialog ref={ref} onClose={onClose} className="w-[min(92vw,440px)] rounded-panel border border-rule bg-sheet p-0 text-ink shadow-2xl backdrop:bg-[#1B2440]/50">
      <form className="p-6" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSave(value.trim()); }}>
        <h2 className="text-xl font-bold">Rename document</h2>
        <div className="mt-4">
          <Field label="Name" htmlFor="rename-input">
            <Input id="rename-input" value={value} onChange={(e) => setValue(e.target.value)} maxLength={255} autoFocus onFocus={(e) => e.target.select()} />
          </Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!value.trim() || value.trim() === initial} loading={busy}>Save name</Button>
        </div>
      </form>
    </dialog>
  );
}
