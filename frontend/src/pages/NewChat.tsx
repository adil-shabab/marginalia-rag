import { useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Composer } from "@/components/Composer";
import { Dropzone } from "@/components/Dropzone";
import { ScopePicker } from "@/components/ScopePicker";
import { TryAsking } from "@/components/TryAsking";
import { TrySamples } from "@/components/TrySamples";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useUploads } from "@/lib/uploads";
import { useDocuments } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import { useTitle } from "@/lib/useTitle";

export default function NewChat() {
  useTitle("New chat");
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const docs = useDocuments();
  const { uploadFiles } = useUploads();
  const [scope, setScope] = useState<string[]>(() => (params.get("doc") ? [params.get("doc")!] : []));
  const [starting, setStarting] = useState(false);
  const autoSent = useRef(false);
  // "Ask about it" links can arrive while this screen is already open – follow ?doc= changes.
  const docParam = params.get("doc");
  useEffect(() => {
    if (docParam) setScope([docParam]);
  }, [docParam]);

  async function start(question: string, onlyDoc?: string) {
    setStarting(true);
    try {
      const conv = await api.createConversation(onlyDoc ? [onlyDoc] : scope);
      qc.invalidateQueries({ queryKey: ["conversations"] });
      nav(`/c/${conv.id}`, { state: { ask: question } });
    } catch (e) {
      toast("error", (e as ApiError).message);
      setStarting(false);
    }
  }

  useEffect(() => {
    const q = params.get("q");
    if (q && !autoSent.current) {
      autoSent.current = true;
      start(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = (docs.data || []).filter((d) => d.current);
  const noDocs = docs.data?.length === 0;
  const firstName = user?.name?.split(" ")[0];

  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center px-5 py-10 sm:px-8">
      <h1 className="text-[34px] font-bold leading-tight sm:text-[40px]" style={{ textWrap: "balance" }}>
        {firstName ? `${firstName}, what do you want to find out?` : "What do you want to find out?"}
      </h1>
      <p className="mt-2 text-slate">Answers come only from your documents, with the page each one came from.</p>

      {noDocs ? (
        <div className="mt-8">
          <Dropzone large />
          <div className="mt-3">
            <TrySamples />
          </div>
          <ol className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              ["Add documents", "Contracts, policies, manuals, reports. Tables are read too."],
              ["Ask in plain words", "“How much notice do I need to give?”"],
              ["Check the source", "Every answer links to the passage and page it came from."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-rule font-display text-[14px] font-bold">{i + 1}</span>
                <span>
                  <span className="block font-bold">{t}</span>
                  <span className="block text-[14px] text-slate">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <>
          <div className="mt-8">
            <ScopePicker value={scope} onChange={setScope} />
          </div>
          <div className="mt-3">
            <Composer autoFocus onSend={(q) => start(q)} onAttach={(files) => uploadFiles(files, { quiet: false })} disabled={starting || ready.length === 0} placeholder={ready.length === 0 ? "Waiting for your documents to be read…" : undefined} />
          </div>
          <TryAsking docs={ready} onAsk={(q, docId) => start(q, docId)} />
          {ready.length > 0 && (
            <div className="mt-8">
              <p className="mb-2 text-sm font-bold text-slate">Recently added</p>
              <ul className="space-y-1">
                {ready.slice(0, 4).map((d) => (
                  <li key={d.id}>
                    <Link to={`/documents/${d.id}`} className="flex items-center gap-2 rounded-field px-2 py-1.5 text-[14px] hover:bg-paper">
                      <FileText className="h-4 w-4 text-slate" /> <span className="truncate">{d.title}</span>
                      <span className="ml-auto text-[12px] text-slate">{d.current?.page_count ? `${d.current.page_count} p.` : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
