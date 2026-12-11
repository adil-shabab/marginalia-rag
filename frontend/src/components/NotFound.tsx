import { FileQuestion } from "lucide-react";
import { Link } from "react-router-dom";

/** A dead end with a way out: say what happened, offer the two most likely next steps. */
export function NotFound({ title, body, primary, secondary }: {
  title: string; body: string; primary: { label: string; to: string }; secondary?: { label: string; to: string };
}) {
  return (
    <div className="mx-auto grid min-h-full max-w-md place-items-center px-6 py-16 text-center">
      <div>
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-rule/60 text-slate">
          <FileQuestion className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-slate">{body}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to={primary.to} className="rounded-field bg-cobalt px-4 py-2 font-bold text-white hover:brightness-110">{primary.label}</Link>
          {secondary && (
            <Link to={secondary.to} className="rounded-field border border-rule px-4 py-2 font-bold hover:border-slate/50">{secondary.label}</Link>
          )}
        </div>
      </div>
    </div>
  );
}
