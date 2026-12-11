import clsx from "clsx";
import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useDocuments } from "@/lib/queries";
import { ACCEPT, MAX_MB, useUploads, type UploadItem } from "@/lib/uploads";
import { docState } from "./StatusBadge";

export function Dropzone({ large, autoOpen }: { large?: boolean; autoOpen?: boolean }) {
  const { uploadFiles } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (autoOpen) input.current?.click();
  }, [autoOpen]);

  return (
    <div
      data-dropzone
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        uploadFiles(Array.from(e.dataTransfer.files));
      }}
      className={clsx(
        "relative flex items-center rounded-panel border-2 border-dashed transition",
        over ? "border-cobalt bg-cobalt/5" : "border-rule hover:border-slate/40",
        large ? "flex-col justify-center gap-3 px-6 py-14 text-center" : "flex-wrap gap-3 px-4 py-4 sm:flex-nowrap sm:gap-4 sm:px-5",
      )}
    >
      <span className={clsx("grid shrink-0 place-items-center rounded-full bg-marker/80 text-[#1B2440]", large ? "h-14 w-14" : "h-10 w-10")}>
        <FileUp className={large ? "h-6 w-6" : "h-5 w-5"} />
      </span>
      <div className={clsx(!large && "min-w-[11rem] flex-1")}>
        <p className={clsx("font-bold", large && "font-display text-xl")}>
          {/* Phones can't drag files – say what they can do. */}
          <span className="sm:hidden">Add documents</span>
          <span className="hidden sm:inline">{over ? "Drop to upload" : large ? "Drop your documents here" : "Drop files here to add them"}</span>
        </p>
        <p className="text-sm text-slate">PDF, Word, TXT or Markdown · up to {MAX_MB} MB each · only you can see them</p>
      </div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={clsx("rounded-field bg-cobalt px-4 py-2 font-bold text-white hover:brightness-110", !large && "w-full sm:w-auto")}
      >
        Choose files
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        aria-label="Choose files to upload"
        onChange={(e) => {
          uploadFiles(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
    </div>
  );
}

function UploadStatus({ u }: { u: UploadItem }) {
  const docs = useDocuments();
  if (u.state === "uploading") return <span className="text-slate">{u.progress}%</span>;
  if (u.state === "error") return <span className="text-danger">Not uploaded</span>;
  const doc = docs.data?.find((d) => d.id === u.docId);
  const s = doc ? docState(doc) : { label: "Reading…", tone: "busy" };
  return s.tone === "ok" ? (
    <Link to={`/documents/${u.docId}`} className="font-bold text-ok hover:underline">Ready – open</Link>
  ) : (
    <span className={s.tone === "bad" ? "text-danger" : "text-slate"}>{s.label}</span>
  );
}

export function UploadList() {
  const { items, clearFinished } = useUploads();
  if (!items.length) return null;
  const finished = items.some((i) => i.state !== "uploading");
  return (
    <div className="rounded-panel border border-rule">
      <div className="flex items-center justify-between border-b border-rule px-4 py-2 text-sm">
        <span className="font-bold">Uploads</span>
        {finished && (
          <button onClick={clearFinished} className="text-slate hover:text-ink">
            Clear finished
          </button>
        )}
      </div>
      <ul className="divide-y divide-rule">
        {items.map((u) => (
          <li key={u.id} className="px-4 py-2.5 text-sm">
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              <span className="shrink-0"><UploadStatus u={u} /></span>
            </div>
            {u.state === "uploading" && (
              <div className="mt-1.5 h-1 overflow-hidden rounded bg-rule">
                <div className="h-full bg-cobalt transition-[width]" style={{ width: `${u.progress}%` }} />
              </div>
            )}
            {u.error && <p className="mt-1 text-danger">{u.error}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
