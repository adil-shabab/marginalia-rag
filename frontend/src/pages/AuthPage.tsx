import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, Field, Input, Logo } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/** The product, shown rather than described: a question, a cited answer, and the page it came from. */
function Specimen() {
  return (
    <div className="relative mx-auto w-full max-w-[440px] select-none" aria-hidden>
      <div className="rounded-panel border border-white/10 bg-white p-6 text-[13px] leading-6 text-[#3b4462] shadow-[0_30px_60px_-20px_rgb(0_0_0/.45)] [transform:rotate(-1.5deg)]">
        <div className="mb-3 flex items-center justify-between text-[11px] text-[#8a93ad]">
          <span>Employee handbook.pdf</span>
          <span>page 3</span>
        </div>
        <p className="mb-2 h-2 w-3/4 rounded bg-[#e7ebf3]" />
        <p className="mb-2 h-2 w-full rounded bg-[#e7ebf3]" />
        <p className="my-3">
          Employees who resign must serve{" "}
          <span className="marker marker-draw font-bold">a notice period of 60 days</span>. The notice period may be bought out with
          written approval from HR.
        </p>
        <p className="mb-2 h-2 w-5/6 rounded bg-[#e7ebf3]" />
        <p className="h-2 w-2/3 rounded bg-[#e7ebf3]" />
      </div>
      <div className="relative -mt-6 ml-auto w-[82%] rounded-panel bg-[#2a355c] p-4 text-[14px] text-white shadow-xl">
        <p className="mb-2 text-white/60">How much notice do I need to give?</p>
        <p>
          You need to give 60 days’ notice. HR can approve buying it out
          <sup className="ml-0.5 rounded bg-marker px-1 text-[10px] font-bold text-[#1B2440]">1</sup>
        </p>
      </div>
    </div>
  );
}

export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const { login, signup } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from || "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const isSignup = mode === "signup";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (isSignup) await signup(email, password, name);
      else await login(email, password);
      nav(from, { replace: true });
    } catch (e) {
      setErr(e instanceof ApiError ? e : new ApiError(0, "unknown", "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  }

  const formError = err && !err.field("email") && !err.field("password") ? err.message : null;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#1B2440] px-14 py-12 text-white lg:flex lg:flex-col">
        <Logo className="text-white [&_rect:first-child]:fill-white/10" />
        <div className="my-auto space-y-12">
          <h1 className="max-w-[17ch] text-[44px] font-bold leading-[1.05]">Ask your documents. See the page every answer came from.</h1>
          <Specimen />
        </div>
        <p className="max-w-md text-[14px] text-white/60">
          Your files are visible only to you. If the answer isn’t in them, Marginalia tells you so instead of guessing.
        </p>
      </aside>

      <main className="flex flex-col px-6 py-10 sm:px-12">
        <Logo className="lg:hidden" />
        <div className="m-auto w-full max-w-[380px]">
          <h2 className="text-[30px] font-bold leading-tight">{isSignup ? "Create your account" : "Welcome back"}</h2>
          <p className="mt-1 text-slate">
            {isSignup ? "Free to try. Upload a PDF and ask it anything." : "Log in to your documents and chats."}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            {isSignup && (
              <Field label="Name" htmlFor="name" hint="Optional – shown only to you.">
                <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            )}
            <Field label="Email" htmlFor="email" error={err?.field("email")}>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                autoFocus
                invalid={!!err?.field("email")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </Field>
            <Field
              label="Password"
              htmlFor="password"
              error={err?.field("password")}
              hint={isSignup ? "At least 8 characters. Avoid common passwords." : undefined}
            >
              <div className="relative">
                <Input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  required
                  invalid={!!err?.field("password")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-field text-slate hover:text-ink"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {formError && (
              <p role="alert" className="rounded-field border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
                {formError}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!email || !password}>
              {isSignup ? "Create account" : "Log in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate">
            {isSignup ? "Already have an account? " : "New here? "}
            <Link to={isSignup ? "/login" : "/signup"} className="font-bold text-cobalt hover:underline">
              {isSignup ? "Log in" : "Create an account"}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
