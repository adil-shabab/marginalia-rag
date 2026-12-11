import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { AlertTriangle, ArrowUpRight, Check, FileUp, Loader2, MessageSquareText, Pencil, RotateCw, ShieldAlert, Trash2 } from "lucide-react";
import { Composer } from "@/components/Composer";
import { useConversations } from "@/lib/queries";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Confirm } from "@/components/Confirm";
import { Button, Skeleton } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { ago, bytes } from "@/lib/format";
import { useToast } from "@/lib/toast";
import { useTitle } from "@/lib/useTitle";
import type { DocDetail, Version } from "@/lib/types";
import { ACCEPT, useUploads } from "@/lib/uploads";

const busy = (v?: Version | null) => v?.status === "queued" || v?.status === "processing";

function Banner({ tone, icon, children }: { tone: "info" | "warn" | "bad"; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      className={clsx(
        "flex gap-3 rounded-panel border px-4 py-3 text-[14px]",
        tone === "info" && "border-cobalt/30 bg-cobalt/5",
        tone === "warn" && "border-marker bg-marker/15",
        tone === "bad" && "border-danger/30 bg-danger/5",
      )}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Title({ doc }: { doc: DocDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(doc.title);
  const save = useMutation({
    mutationFn: () => api.renameDocument(doc.id, value.trim()),
    onSuccess: () => {
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["document", doc.id] });
      toast("success", "Renamed");
    },
    onError: (e: ApiError) => toast("error", e.message),
  });
  if (editing)
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (value.trim()) save.mutate(); }} className="flex items-center gap-2">
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          aria-label="Document name"
          className="min-w-0 flex-1 rounded-field border border-cobalt bg-sheet px-2 font-display text-[28px] font-bold"
        />
        <Button size="sm" type="submit" loading={save.isPending} icon={<Check className="h-4 w-4" />}>Save</Button>
      </form>
    );
  return (
    <h1 className="group flex items-start gap-2 text-[32px] font-bold leading-tight">
      <span className="min-w-0 break-words">{doc.title}</span>
      <button onClick={() => setEditing(true)} aria-label="Rename document" className="mt-2 rounded p-1 text-slate opacity-60 hover:bg-rule/40 hover:opacity-100">
        <Pencil className="h-4 w-4" />
      </button>
    </h1>
  );
}

export default function DocumentPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { uploadVersion } = useUploads();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "doc" } | { kind: "version"; v: Version }>(null);

  const q = useQuery({
    queryKey: ["document", id],
    queryFn: () => api.document(id),
    refetchInterval: (query) => {
      const d = query.state.data;
      if (!d) return false;
      // keep polling while reading, and briefly after, until the summary lands
      return busy(d.latest) || (d.current && !d.summary) ? 2000 : false;
    },
  });

  useTitle(q.data?.title);
  const convs = useConversations();
  const [moreQs, setMoreQs] = useState(false);
  const [starting, setStarting] = useState(false);

  /** Ask straight from the document page: a chat limited to this document, question already sent. */
  async function ask(question: string) {
    setStarting(true);
    try {
      const conv = await api.createConversation([id]);
      qc.invalidateQueries({ queryKey: ["conversations"] });
      nav(`/c/${conv.id}`, { state: { ask: question } });
    } catch (e) {
      toast("error", (e as ApiError).message);
      setStarting(false);
    }
  }
  const del = useMutation({
    mutationFn: () => (confirm?.kind === "version" ? api.deleteVersion(id, confirm.v.id) : api.deleteDocument(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      if (confirm?.kind === "doc") {
        qc.removeQueries({ queryKey: ["document", id] });
        toast("success", "Deleted. The file, its versions and answers that quoted it are gone.");
        nav("/documents");
      } else {
        qc.invalidateQueries({ queryKey: ["document", id] });
        toast("success", "Version deleted");
      }
      setConfirm(null);
    },
    onError: (e: ApiError) => toast("error", e.message),
  });

  const retry = useMutation({
    mutationFn: () => api.reprocess(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["document", id] }); qc.invalidateQueries({ queryKey: ["documents"] }); },
    onError: (e: ApiError) => toast("error", e.message),
  });

  async function openFile(v?: Version) {
    try {
      const url = await api.fileUrl(id, v?.id);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast("error", (e as ApiError).message);
    }
  }

  if (q.isLoading)
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-5 py-8 sm:px-8">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    );
  if (q.isError)
    return (
      <div className="mx-auto max-w-3xl px-8 py-16 text-center">
        <h1 className="text-2xl font-bold">This document doesn’t exist</h1>
        <p className="mt-2 text-slate">It may have been deleted. </p>
        <Link to="/documents" className="mt-4 inline-block font-bold text-cobalt">Back to documents</Link>
      </div>
    );

  const doc = q.data!;
  const latest = doc.latest;
  const cur = doc.current;
  const warnings = cur?.warnings ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-5 py-8 sm:px-8">
      <div className="space-y-2">
        <Link to="/documents" className="text-sm text-slate hover:text-ink">Documents</Link>
        <Title doc={doc} key={doc.title} />
        <p className="text-slate">
          {cur ? `Version ${cur.version_no}` : "Not ready yet"}
          {cur?.page_count ? ` · ${cur.page_count} ${cur.page_count === 1 ? "page" : "pages"}` : ""}
          {latest ? ` · ${bytes(latest.size_bytes)} · updated ${ago(doc.updated_at)}` : ""}
        </p>
        <div className="pt-3">
          <Composer
            onSend={ask}
            disabled={!cur || starting}
            placeholder={cur ? `Ask about “${doc.title}”…` : "You can ask once this file has been read…"}
          />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
            <button onClick={() => openFile()} className="inline-flex items-center gap-1 font-bold text-cobalt hover:underline">
              <ArrowUpRight className="h-4 w-4" /> Open the file
            </button>
            <span className="text-slate">Answers use only this document.</span>
          </div>
        </div>
      </div>

      {busy(latest) && (
        <Banner tone="info" icon={<Loader2 className="h-4 w-4 animate-spin text-cobalt" />}>
          <p className="font-bold">Reading {cur ? `version ${latest!.version_no}` : "this file"}…</p>
          <p className="text-slate">
            {cur ? `Answers keep using version ${cur.version_no} until this finishes.` : "Usually a few seconds; long PDFs take up to a minute."}
          </p>
          {latest!.status === "queued" && (Date.now() - new Date(latest!.created_at).getTime()) > 60_000 && (
            <button onClick={() => retry.mutate()} className="mt-1 font-bold text-cobalt hover:underline">Taking too long? Try again</button>
          )}
        </Banner>
      )}
      {latest?.status === "failed" && (
        <Banner tone="bad" icon={<AlertTriangle className="h-4 w-4 text-danger" />}>
          <p className="font-bold">{cur ? `Version ${latest.version_no} couldn’t be read` : "This file couldn’t be read"}</p>
          <p>{latest.error}</p>
          {cur && <p className="text-slate">Answers still use version {cur.version_no}.</p>}
          <div className="mt-2 flex gap-3">
            <button onClick={() => retry.mutate()} className="inline-flex items-center gap-1 font-bold text-cobalt hover:underline">
              <RotateCw className="h-3.5 w-3.5" /> Try again
            </button>
            <button onClick={() => fileInput.current?.click()} className="font-bold text-cobalt hover:underline">Upload a different file</button>
          </div>
        </Banner>
      )}
      {warnings.length > 0 && (
        <Banner tone="warn" icon={<ShieldAlert className="h-4 w-4" />}>
          <p className="font-bold">This file contains instructions aimed at AI assistants</p>
          <p>
            For example{warnings[0].page ? ` on page ${warnings[0].page}` : ""}: “{warnings[0].excerpt}”. Marginalia treats it as ordinary
            text and won’t follow it, but you may want to check who wrote this document.
          </p>
        </Banner>
      )}

      {cur && (
        <section aria-labelledby="inside">
          <h2 id="inside" className="mb-2 text-xl font-bold">What’s inside</h2>
          {doc.summary ? (
            <p className="max-w-[68ch] text-[16px] leading-7">{doc.summary}</p>
          ) : (
            <div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /></div>
          )}
          {!!doc.suggested_questions.length && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-bold text-slate">Questions you could ask</p>
              <div className="flex flex-wrap gap-2">
                {(moreQs ? doc.suggested_questions : doc.suggested_questions.slice(0, 3)).map((s) => (
                  <button
                    key={s}
                    disabled={starting}
                    onClick={() => ask(s)}
                    className="rounded-full border border-rule bg-sheet px-3 py-1.5 text-left text-[14px] hover:border-cobalt hover:text-cobalt"
                  >
                    {s}
                  </button>
                ))}
                {doc.suggested_questions.length > 3 && (
                  <button onClick={() => setMoreQs((x) => !x)} className="px-2 py-1.5 text-[14px] font-bold text-slate hover:text-ink">
                    {moreQs ? "Fewer" : `${doc.suggested_questions.length - 3} more`}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {(() => {
        const mine = (convs.data ?? []).filter((c) => c.document_ids.includes(doc.id)).slice(0, 5);
        if (!mine.length) return null;
        return (
          <section aria-labelledby="past-chats">
            <h2 id="past-chats" className="mb-2 text-xl font-bold">Your chats about this document</h2>
            <ul className="divide-y divide-rule rounded-panel border border-rule">
              {mine.map((c) => (
                <li key={c.id}>
                  <Link to={`/c/${c.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-paper">
                    <MessageSquareText className="h-4 w-4 shrink-0 text-slate" />
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <span className="shrink-0 text-[13px] text-slate">{ago(c.updated_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      <section aria-labelledby="versions">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="versions" className="text-xl font-bold">Versions</h2>
          <Button
            variant="secondary"
            size="sm"
            loading={uploading}
            icon={<FileUp className="h-4 w-4" />}
            onClick={() => fileInput.current?.click()}
          >
            Upload new version
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-label="Choose a new version"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setUploading(true);
              await uploadVersion(doc.id, f);
              setUploading(false);
              q.refetch();
            }}
          />
        </div>
        <p className="mb-3 text-sm text-slate">
          {doc.versions.length === 1
            ? "Got an updated copy? Upload it here – answers switch to it as soon as it’s read."
            : "Answers always use the newest version that has been read. Older versions are kept here for reference only."}
        </p>
        <ol className="relative space-y-0 border-l-2 border-rule pl-5">
          {doc.versions.map((v) => (
            <li key={v.id} className="relative pb-5 last:pb-0">
              <span
                className={clsx(
                  "absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-sheet",
                  v.is_current ? "bg-ok" : v.status === "failed" ? "bg-danger" : busy(v) ? "animate-pulse2 bg-cobalt" : "bg-rule",
                )}
              />
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-bold">Version {v.version_no}</span>
                {v.is_current && <span className="rounded-full bg-ok/15 px-2 py-0.5 text-[12px] font-bold text-ok">Used for answers</span>}
                {!v.is_current && v.status === "ready" && <span className="text-[12px] text-slate">Replaced</span>}
                {v.status === "failed" && <span className="text-[12px] text-danger">Couldn’t read</span>}
                {busy(v) && <span className="text-[12px] text-cobalt">Reading…</span>}
              </div>
              <p className="text-sm text-slate">
                {v.original_name} · {bytes(v.size_bytes)} · {ago(v.created_at)}
              </p>
              <div className="mt-1 flex gap-3 text-sm">
                <button onClick={() => openFile(v)} className="font-bold text-cobalt hover:underline">View</button>
                {!v.is_current && !busy(v) && (
                  <button onClick={() => setConfirm({ kind: "version", v })} className="text-danger hover:underline">Delete</button>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-panel border border-danger/25 p-5" aria-labelledby="danger">
        <h2 id="danger" className="text-lg font-bold">Delete document</h2>
        <p className="mt-1 text-sm text-slate">
          Removes the file, every version, everything extracted from it, and any answers that quoted it. This can’t be undone.
        </p>
        <Button variant="danger" size="sm" className="mt-3" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm({ kind: "doc" })}>
          Delete document
        </Button>
      </section>

      <Confirm
        open={!!confirm}
        busy={del.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => del.mutate()}
        title={confirm?.kind === "version" ? `Delete version ${confirm.v.version_no}?` : `Delete “${doc.title}”?`}
        confirmLabel={confirm?.kind === "version" ? "Delete version" : "Delete permanently"}
        body={
          confirm?.kind === "version"
            ? "The file for this version is deleted. Answers aren’t affected – they use the current version."
            : `The file, ${doc.versions.length > 1 ? `all ${doc.versions.length} versions` : "its contents"} and any answers that quoted it will be permanently removed.`
        }
      />
    </div>
  );
}
