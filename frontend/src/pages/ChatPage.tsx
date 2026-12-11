import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, Trash2 } from "lucide-react";
import { FollowUps, MessageActions } from "@/components/MessageActions";
import { NotFoundHelp } from "@/components/NotFoundHelp";
import { NotFound } from "@/components/NotFound";
import { PassagesAnswer } from "@/components/PassagesAnswer";
import { focusQuestion } from "@/lib/passages";
import { useUploads } from "@/lib/uploads";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Answer } from "@/components/Answer";
import { Composer, type ComposerHandle } from "@/components/Composer";
import { Confirm } from "@/components/Confirm";
import { EvidencePanel, SourceList } from "@/components/EvidencePanel";
import { claimFor } from "@/lib/highlight";
import { ScopePicker } from "@/components/ScopePicker";
import { Skeleton } from "@/components/ui";
import { api, ApiError, ask } from "@/lib/api";
import { useToast } from "@/lib/toast";
import { useTitle } from "@/lib/useTitle";
import type { Citation, Message } from "@/lib/types";

export default function ChatPage() {
  const { id = "" } = useParams();
  const loc = useLocation();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const conv = useQuery({ queryKey: ["conversation", id], queryFn: () => api.conversation(id) });
  useTitle(conv.data?.title);
  const [live, setLive] = useState<Message[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [active, setActive] = useState<{ c: Citation; claim: string; msg: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const started = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [awayFromBottom, setAway] = useState(false);
  const { uploadFiles } = useUploads();

  const messages = [...(conv.data?.messages || []), ...live];

  // What the highlighter should look for: the answer sentence carrying [n], or – when there is
  // no written answer (passages-only mode) – the question that was asked.
  const claimOf = (m: Message, n: number) => {
    if (m.status !== "extractive") return claimFor(m.content, n);
    const i = messages.findIndex((x) => x.id === m.id);
    const q = [...messages.slice(0, i)].reverse().find((x) => x.role === "user")?.content ?? "";
    return focusQuestion(q, m.citations.find((c) => c.n === n)?.document_title ?? "");
  };

  const send = useCallback(
    async (question: string) => {
      const now = new Date().toISOString();
      const pending: Message = { id: "pending", role: "assistant", content: "", status: "", citations: [], created_at: now, pending: true };
      setLive([{ id: "q-" + now, role: "user", content: question, status: "", citations: [], created_at: now }, pending]);
      setStreaming(true);
      setActive(null);
      abort.current = new AbortController();
      try {
        await ask(id, question, (e) => {
          if (e.event === "sources") setLive((xs) => xs.map((m) => (m.pending ? { ...m, citations: e.data.sources } : m)));
          if (e.event === "delta") setLive((xs) => xs.map((m) => (m.pending ? { ...m, content: m.content + e.data.text } : m)));
          if (e.event === "done") setLive((xs) => xs.map((m) => (m.pending ? e.data.message : m)));
        }, abort.current.signal);
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          toast("error", (e as ApiError).message || "The answer was interrupted.");
          composer.current?.setValue(question);
        }
      } finally {
        setStreaming(false);
        abort.current = null;
        await qc.invalidateQueries({ queryKey: ["conversation", id] });
        setLive([]);
        qc.invalidateQueries({ queryKey: ["conversations"] });
        composer.current?.focus();
      }
    },
    [id, qc, toast],
  );

  // A question handed over from the new-chat screen.
  useEffect(() => {
    const q = (loc.state as { ask?: string } | null)?.ask;
    if (q && started.current !== id && conv.isSuccess) {
      started.current = id;
      nav(loc.pathname, { replace: true, state: null });
      send(q);
    }
  }, [conv.isSuccess, id, loc.pathname, loc.state, nav, send]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end", behavior: streaming ? "auto" : "smooth" });
  }, [messages.length, live[1]?.content, streaming]);

  useEffect(() => () => abort.current?.abort(), []);

  const questionBefore = (m: Message) => {
    const i = messages.findIndex((x) => x.id === m.id);
    return [...messages.slice(0, i)].reverse().find((x) => x.role === "user")?.content;
  };
  const asked = messages.filter((m) => m.role === "user").map((m) => m.content);
  const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant");

  async function setScope(ids: string[]) {
    try {
      await api.updateConversation(id, { document_ids: ids });
      qc.invalidateQueries({ queryKey: ["conversation", id] });
    } catch (e) {
      toast("error", (e as ApiError).message);
    }
  }

  async function del() {
    await api.deleteConversation(id);
    qc.invalidateQueries({ queryKey: ["conversations"] });
    toast("success", "Chat deleted");
    nav("/");
  }

  if (conv.isError)
    return (
      <NotFound
        title="This chat doesn’t exist"
        body="It may have been deleted, or the link is from another account."
        primary={{ label: "Start a new chat", to: "/" }}
        secondary={{ label: "Your documents", to: "/documents" }}
      />
    );

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-rule bg-sheet/90 px-5 py-2.5 backdrop-blur">
          {conv.data ? <ScopePicker value={conv.data.document_ids} onChange={setScope} /> : <Skeleton className="h-8 w-48" />}
          <h1 className="hidden min-w-0 flex-1 truncate text-center text-[15px] font-bold md:block">{conv.data?.title}</h1>
          <button onClick={() => setConfirmDel(true)} className="ml-auto rounded p-1.5 text-slate hover:bg-rule/40 hover:text-danger" aria-label="Delete chat">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div
          ref={scroller}
          onScroll={(e) => { const el = e.currentTarget; setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 300); }}
          className="relative flex-1 overflow-y-auto"
        >
          <div className="mx-auto max-w-[720px] space-y-6 px-5 py-8">
            {conv.isLoading && <Skeleton className="h-20" />}
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-[16px] rounded-br-[4px] bg-ink px-4 py-2.5 text-paper">{m.content}</p>
                </div>
              ) : (
                <div key={m.id} className="min-h-[28px]">
                  {m.pending && !m.content ? (
                    <p className="flex items-center gap-2 text-slate">
                      <span className="h-2 w-2 animate-pulse2 rounded-full bg-marker" />
                      {m.citations.length ? `Reading ${m.citations.length} passages…` : "Searching your documents…"}
                    </p>
                  ) : (
                    <>
                      {m.status === "extractive" && !m.pending ? (
                        <PassagesAnswer
                          citations={m.citations}
                          question={questionBefore(m) ?? ""}
                          active={active?.msg === m.id ? active.c.n : null}
                          onOpen={(c) => setActive({ c, claim: claimOf(m, c.n), msg: m.id })}
                        />
                      ) : (
                        <Answer
                          message={m}
                          active={active?.msg === m.id ? active.c.n : null}
                          onCite={(c) => setActive({ c, claim: claimOf(m, c.n), msg: m.id })}
                        />
                      )}
                      {!m.pending && (
                        <>
                          {m.status !== "extractive" && (
                            <SourceList
                              citations={m.citations}
                              active={active?.msg === m.id ? active.c.n : null}
                              onOpen={(c) => setActive({ c, claim: claimOf(m, c.n), msg: m.id })}
                            />
                          )}
                          {m.status === "not_found" && m === lastAnswer && !streaming && (
                            <NotFoundHelp
                              scoped={!!conv.data?.document_ids.length}
                              onSearchAll={async () => { await setScope([]); send(questionBefore(m)!); }}
                              onRephrase={() => { composer.current?.setValue(questionBefore(m) ?? ""); composer.current?.focus(); }}
                            />
                          )}
                          <MessageActions
                            message={m}
                            onAskAgain={!streaming && questionBefore(m) && m.status !== "not_found" ? () => send(questionBefore(m)!) : undefined}
                          />
                          {m === lastAnswer && !streaming && (m.status === "answered" || m.status === "extractive") && (
                            <FollowUps message={m} asked={asked} onAsk={send} />
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              ),
            )}
            <div ref={bottom} />
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[720px] px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
          {awayFromBottom && (
            <button
              onClick={() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" })}
              className="absolute -top-12 left-1/2 inline-flex -translate-x-1/2 animate-slide-in items-center gap-1.5 rounded-full border border-rule bg-sheet px-3 py-1.5 text-[13px] font-bold shadow-lg"
            >
              <ArrowDown className="h-4 w-4" /> Latest
            </button>
          )}
          <Composer
            ref={composer}
            onSend={send}
            streaming={streaming}
            onStop={() => abort.current?.abort()}
            autoFocus
            onAttach={(files) => uploadFiles(files, { quiet: false })}
          />
          <p className="mt-2 text-center text-[12px] text-slate">Answers use only your documents. Check the sources for anything important.</p>
        </div>
      </div>

      {active && <EvidencePanel key={`${active.msg}-${active.c.n}`} citation={active.c} claim={active.claim} onClose={() => setActive(null)} />}

      <Confirm
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        onConfirm={del}
        title="Delete this chat?"
        confirmLabel="Delete chat"
        body="The questions and answers in this chat are deleted. Your documents aren’t affected."
      />
    </div>
  );
}
