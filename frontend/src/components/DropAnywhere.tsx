import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useUploads } from "@/lib/uploads";

/** Drag files over any screen to add them – no need to find the upload box first. */
export function DropAnywhere() {
  const { uploadFiles } = useUploads();
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const loc = useLocation();

  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; depth.current++; setOver(true); };
    const leave = (e: DragEvent) => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const overH = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = 0;
      setOver(false);
      // A dropzone or the version uploader on the page handles its own drops.
      if ((e.target as HTMLElement).closest("[data-dropzone]")) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer!.files);
      if (!files.length) return;
      // On the Documents page the upload list shows progress; elsewhere, stay put and report by toast.
      uploadFiles(files, { quiet: loc.pathname === "/documents" });
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overH);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overH);
      window.removeEventListener("drop", drop);
    };
  }, [uploadFiles, loc.pathname]);

  if (!over) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-ink/40 p-6 backdrop-blur-[2px]" aria-hidden>
      <div className="grid w-full max-w-md animate-slide-in place-items-center gap-3 rounded-[24px] border-2 border-dashed border-marker bg-sheet px-8 py-12 text-center shadow-2xl">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-marker text-[#1B2440]">
          <FileUp className="h-8 w-8" />
        </span>
        <p className="font-display text-2xl font-bold">Drop to add to your documents</p>
        <p className="text-slate">PDF, Word, TXT or Markdown, up to 25 MB each</p>
      </div>
    </div>
  );
}
