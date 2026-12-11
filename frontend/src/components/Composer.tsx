import clsx from "clsx";
import { ArrowUp, Square } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type ComposerHandle = { focus: () => void; setValue: (v: string) => void };

export const Composer = forwardRef<ComposerHandle, {
  onSend: (text: string) => void;
  onStop?: () => void;
  streaming?: boolean;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}>(function Composer({ onSend, onStop, streaming, disabled, placeholder, autoFocus }, ref) {
  const [value, setValue] = useState("");
  const ta = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => ta.current?.focus(), setValue }));
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(el.scrollHeight, 220) + "px";
  }, [value]);

  const send = () => {
    const t = value.trim();
    if (!t || streaming || disabled) return;
    onSend(t);
    setValue("");
  };

  return (
    <div className="rounded-[18px] border border-rule bg-sheet p-2 shadow-[0_8px_30px_-12px_rgb(27_36_64/.25)] focus-within:border-cobalt">
      <div className="flex items-end gap-2">
        <label htmlFor="composer" className="sr-only">Your question</label>
        <textarea
          id="composer"
          ref={ta}
          rows={1}
          autoFocus={autoFocus}
          value={value}
          maxLength={2000}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={placeholder || "Ask a question about your documents"}
          className="max-h-[220px] min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] outline-none placeholder:text-slate/70 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        {streaming ? (
          <button onClick={onStop} aria-label="Stop answering" className="mb-1 grid h-10 w-10 place-items-center rounded-full bg-ink text-paper">
            <Square className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            onClick={send}
            disabled={!value.trim() || disabled}
            aria-label="Send question"
            className={clsx("mb-1 grid h-10 w-10 place-items-center rounded-full transition", value.trim() ? "bg-cobalt text-white" : "bg-rule text-slate")}
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
});
