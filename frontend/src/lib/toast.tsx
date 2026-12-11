import clsx from "clsx";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Kind = "success" | "error" | "info";
type Toast = { id: number; kind: Kind; text: string; action?: { label: string; onClick: () => void } };
type Ctx = (kind: Kind, text: string, action?: Toast["action"]) => void;

const ToastCtx = createContext<Ctx>(() => {});
let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = (id: number) => setItems((xs) => xs.filter((t) => t.id !== id));
  const push = useCallback<Ctx>((kind, text, action) => {
    const id = ++seq;
    setItems((xs) => [...xs.slice(-3), { id, kind, text, action }]);
    setTimeout(() => dismiss(id), action ? 9000 : kind === "error" ? 7000 : 4000);
  }, []);
  const Icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2">
        {items.map((t) => {
          const I = Icon[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className="pointer-events-auto flex animate-slide-in items-start gap-3 rounded-panel bg-[#1B2440] px-4 py-3 text-[14px] text-white shadow-2xl"
            >
              <I className={clsx("mt-0.5 h-4 w-4 shrink-0", t.kind === "success" && "text-[#6fe0b1]", t.kind === "error" && "text-[#ff8b94]", t.kind === "info" && "text-[#9fb4ff]")} />
              <p className="flex-1">{t.text}</p>
              {t.action && (
                <button className="font-bold text-marker hover:underline" onClick={() => { t.action!.onClick(); dismiss(t.id); }}>
                  {t.action.label}
                </button>
              )}
              <button aria-label="Dismiss" onClick={() => dismiss(t.id)} className="text-white/50 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
