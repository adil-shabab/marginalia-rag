import clsx from "clsx";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-cobalt text-white hover:brightness-110 active:brightness-95 shadow-[0_1px_0_rgb(0_0_0/.08)]",
  secondary: "bg-sheet text-ink border border-rule hover:border-slate/50",
  ghost: "text-slate hover:text-ink hover:bg-rule/40",
  danger: "bg-danger text-white hover:brightness-110",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: "sm" | "md" | "lg"; icon?: ReactNode }
>(function Button({ variant = "primary", loading, size = "md", icon, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-field font-bold transition disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" && "h-8 px-3 text-sm",
        size === "md" && "h-10 px-4",
        size === "lg" && "h-12 px-5 text-[16px]",
        variants[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ invalid, className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={clsx(
          "h-11 w-full rounded-field border bg-sheet px-3 text-ink placeholder:text-slate/70 transition",
          invalid ? "border-danger" : "border-rule hover:border-slate/40 focus:border-cobalt",
          className,
        )}
        {...rest}
      />
    );
  },
);

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-bold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-slate">{hint}</p>
      ) : null}
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-2 font-display text-[19px] font-bold tracking-tight", className)}>
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-ink" />
        <rect x="8" y="9" width="16" height="2.5" rx="1.2" className="fill-paper" />
        <rect x="8" y="14.5" width="16" height="5" rx="1.5" fill="#FFE45C" />
        <rect x="8" y="22" width="10" height="2.5" rx="1.2" className="fill-paper" />
      </svg>
      Marginalia
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("h-4 w-4 animate-spin text-slate", className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-field bg-rule/60", className)} aria-hidden />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-rule bg-sheet px-1.5 py-0.5 font-sans text-[11px] text-slate">{children}</kbd>;
}
