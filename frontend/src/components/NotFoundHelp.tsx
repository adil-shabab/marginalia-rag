import { Library, Lightbulb, Upload } from "lucide-react";
import { Link } from "react-router-dom";

/** "Not in your documents" is a dead end unless we say what to try next. */
export function NotFoundHelp({ scoped, onSearchAll, onRephrase }: { scoped: boolean; onSearchAll: () => void; onRephrase: () => void }) {
  const item = "inline-flex items-center gap-1.5 rounded-full border border-rule bg-sheet px-3 py-1.5 text-[13px] font-bold transition hover:border-cobalt hover:text-cobalt";
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      <button onClick={onRephrase} className={item}>
        <Lightbulb className="h-3.5 w-3.5" /> Rephrase the question
      </button>
      {scoped && (
        <button onClick={onSearchAll} className={item}>
          <Library className="h-3.5 w-3.5" /> Search all documents instead
        </button>
      )}
      <Link to="/documents?upload=1" className={item}>
        <Upload className="h-3.5 w-3.5" /> Add the document that has it
      </Link>
    </div>
  );
}
