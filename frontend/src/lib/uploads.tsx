import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";
import { useToast } from "./toast";

export const ACCEPT = ".pdf,.docx,.txt,.md";
export const MAX_MB = 25;

export type UploadItem = {
  id: string;
  name: string;
  size: number;
  progress: number;
  state: "uploading" | "done" | "error";
  error?: string;
  docId?: string;
};

type Ctx = {
  items: UploadItem[];
  /** quiet=false: report through toasts too (for uploads started outside the Documents page). */
  uploadFiles: (files: File[], opts?: { quiet?: boolean }) => void;
  uploadVersion: (docId: string, file: File) => Promise<boolean>;
  clearFinished: () => void;
};

const UploadCtx = createContext<Ctx | null>(null);

export function validateFile(f: File): string | null {
  const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
  if (![".pdf", ".docx", ".txt", ".md"].includes(ext)) return "Only PDF, DOCX, TXT and MD files are supported.";
  if (f.size === 0) return "This file is empty.";
  if (f.size > MAX_MB * 1024 * 1024) return `Larger than ${MAX_MB} MB.`;
  return null;
}

/** Lives above the router so uploads keep going (and stay visible) while the user navigates. */
export function UploadsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const qc = useQueryClient();
  const toast = useToast();
  const patch = (id: string, p: Partial<UploadItem>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const uploadFiles = useCallback(
    (files: File[], opts: { quiet?: boolean } = { quiet: true }) => {
      const loud = opts.quiet === false;
      const ok = files.filter((f) => !validateFile(f));
      if (loud) {
        files.filter((f) => validateFile(f)).forEach((f) => toast("error", `“${f.name}”: ${validateFile(f)}`));
        if (ok.length) toast("info", ok.length === 1 ? `Adding “${ok[0].name}”. You can ask about it once it’s read.` : `Adding ${ok.length} files. You can ask about them once they’re read.`);
      }
      for (const f of files) {
        const id = crypto.randomUUID();
        const invalid = validateFile(f);
        setItems((xs) => [...xs, { id, name: f.name, size: f.size, progress: 0, state: invalid ? "error" : "uploading", error: invalid ?? undefined }]);
        if (invalid) continue;
        api
          .upload(f, (p) => patch(id, { progress: p }))
          .then((doc) => {
            patch(id, { state: "done", progress: 100, docId: doc.id });
            qc.invalidateQueries({ queryKey: ["documents"] });
            if (doc.duplicate_of) toast("info", `“${f.name}” has the same content as “${doc.duplicate_of.title}”.`);
          })
          .catch((e: ApiError) => {
            patch(id, { state: "error", error: e.field?.("file") || e.message });
            if (loud) toast("error", `“${f.name}”: ${e.field?.("file") || e.message}`);
          });
      }
    },
    [qc, toast],
  );

  const uploadVersion = useCallback(
    async (docId: string, file: File) => {
      const invalid = validateFile(file);
      if (invalid) {
        toast("error", invalid);
        return false;
      }
      try {
        const v = await api.uploadVersion(docId, file, () => {});
        toast("success", `Uploaded version ${v.version_no}. Answers switch to it once it’s read.`);
        qc.invalidateQueries({ queryKey: ["documents"] });
        qc.invalidateQueries({ queryKey: ["document", docId] });
        return true;
      } catch (e) {
        const err = e as ApiError;
        toast("error", err.field?.("file") || err.message);
        return false;
      }
    },
    [qc, toast],
  );

  const clearFinished = () => setItems((xs) => xs.filter((x) => x.state === "uploading"));
  return <UploadCtx.Provider value={{ items, uploadFiles, uploadVersion, clearFinished }}>{children}</UploadCtx.Provider>;
}

export function useUploads() {
  const v = useContext(UploadCtx);
  if (!v) throw new Error("useUploads outside provider");
  return v;
}
