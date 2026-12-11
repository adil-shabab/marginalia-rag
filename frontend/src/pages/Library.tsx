import { useMutation, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { FileText, MessageSquareText, Pencil, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Confirm } from "@/components/Confirm";
import { Dropzone, UploadList } from "@/components/Dropzone";
import { RenameDialog } from "@/components/RenameDialog";
import { RowMenu } from "@/components/RowMenu";
import { TrySamples } from "@/components/TrySamples";
import { docState, StatusDot } from "@/components/StatusBadge";
import { Skeleton } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { ago } from "@/lib/format";
import { useDocuments } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { Doc } from "@/lib/types";
import { useTitle } from "@/lib/useTitle";

type Filter = "all" | "ready" | "reading" | "attention";
const FILTERS: { key: Filter; label: string; test: (d: Doc) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "ready", label: "Ready", test: (d) => docState(d).tone === "ok" },
  { key: "reading", label: "Reading", test: (d) => d.latest?.status === "queued" || d.latest?.status === "processing" },
  { key: "attention", label: "Needs attention", test: (d) => d.latest?.status === "failed" || !!d.current?.warnings.length },
];

export default function Library() {
  useTitle("Documents");
  const docs = useDocuments();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"recent" | "name">("recent");
  const [filter, setFilter] = useState<Filter>("all");
  const [renaming, setRenaming] = useState<Doc | null>(null);
  const [deleting, setDeleting] = useState<Doc | null>(null);

  const all = docs.data || [];
  const list = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter)!;
    const xs = all.filter((d) => f.test(d) && d.title.toLowerCase().includes(q.toLowerCase()));
    return sort === "name" ? [...xs].sort((a, b) => a.title.localeCompare(b.title)) : xs;
  }, [all, q, sort, filter]);
  const empty = docs.data?.length === 0;

  const rename = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => api.renameDocument(id, title),
    onSuccess: (_d, v) => { qc.invalidateQueries({ queryKey: ["documents"] }); qc.invalidateQueries({ queryKey: ["document", v.id] }); setRenaming(null); toast("success", "Renamed"); },
    onError: (e: ApiError) => toast("error", e.message),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.deleteDocument(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      toast("success", `Deleted “${deleting?.title}” and everything taken from it`);
      setDeleting(null);
    },
    onError: (e: ApiError) => toast("error", e.message),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-bold leading-tight">Documents</h1>
          <p className="text-slate">
            {empty ? "Add the files you want to ask questions about." : `${docs.data?.length ?? "…"} files. Answers only ever come from these.`}
          </p>
        </div>
        {!empty && (
          <label className="relative block w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
            <span className="sr-only">Filter documents</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by name"
              className="h-10 w-full rounded-field border border-rule bg-sheet pl-9 pr-3 focus:border-cobalt"
            />
          </label>
        )}
      </div>

      <Dropzone large={empty} autoOpen={params.get("upload") === "1" && !empty} />
      {empty && <TrySamples />}
      <UploadList />

      {docs.isLoading && (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}
        </div>
      )}

      {!empty && !!all.length && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const n = all.filter(f.test).length;
              if (f.key !== "all" && !n) return null;
              return (
                <button
                  key={f.key}
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={clsx(
                    "rounded-full border px-3 py-1 text-[13px] font-bold transition",
                    filter === f.key ? "border-ink bg-ink text-paper" : "border-rule text-slate hover:border-slate/50 hover:text-ink",
                  )}
                >
                  {f.label} <span className="font-normal opacity-70">{n}</span>
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-[13px] text-slate">
            Sort by
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "recent" | "name")}
              className="h-8 rounded-field border border-rule bg-sheet px-2 text-[13px] text-ink"
            >
              <option value="recent">Recently updated</option>
              <option value="name">Name</option>
            </select>
          </label>
        </div>
      )}

      {!!list.length && (
        <div className="rounded-panel border border-rule">
          <div className="hidden grid-cols-[1fr_140px_70px_110px_40px] gap-4 border-b border-rule bg-paper px-4 py-2 text-[13px] font-bold text-slate sm:grid">
            <span>Name</span>
            <span>Status</span>
            <span>Pages</span>
            <span>Updated</span>
            <span className="sr-only">Actions</span>
          </div>
          <ul className="divide-y divide-rule">
            {list.map((d) => {
              const ready = !!d.current;
              return (
                <li key={d.id} className="group grid grid-cols-[1fr_auto_auto] items-center gap-x-3 px-4 py-3 hover:bg-paper sm:grid-cols-[1fr_140px_70px_110px_40px] sm:gap-x-4">
                  <Link to={`/documents/${d.id}`} className="flex min-w-0 items-center gap-3 rounded-field">
                    <FileText className="h-5 w-5 shrink-0 text-slate" />
                    <span className="min-w-0">
                      <span className="block truncate font-bold group-hover:text-cobalt">{d.title}</span>
                      <span className="block truncate text-[13px] text-slate">
                        {d.latest?.original_name}
                        {d.version_count > 1 && `, version ${d.current?.version_no ?? d.latest?.version_no}`}
                      </span>
                    </span>
                  </Link>
                  <StatusDot doc={d} withLabel />
                  <span className="hidden text-sm text-slate sm:block">{d.current?.page_count ?? "–"}</span>
                  <span className="hidden text-sm text-slate sm:block">{ago(d.updated_at)}</span>
                  <RowMenu
                    label={`Actions for ${d.title}`}
                    items={[
                      ...(ready ? [{ label: "Ask about it", icon: <MessageSquareText className="h-4 w-4" />, onSelect: () => nav(`/?doc=${d.id}`) }] : []),
                      { label: "Rename", icon: <Pencil className="h-4 w-4" />, onSelect: () => setRenaming(d) },
                      { label: "Delete", icon: <Trash2 className="h-4 w-4" />, onSelect: () => setDeleting(d), danger: true },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!!docs.data?.length && !list.length && (
        <p className="text-slate">
          No documents match.{" "}
          <button className="font-bold text-cobalt hover:underline" onClick={() => { setQ(""); setFilter("all"); }}>Show all</button>
        </p>
      )}

      <RenameDialog
        open={!!renaming}
        initial={renaming?.title ?? ""}
        busy={rename.isPending}
        onClose={() => setRenaming(null)}
        onSave={(title) => renaming && rename.mutate({ id: renaming.id, title })}
      />
      <Confirm
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        busy={del.isPending}
        title={`Delete “${deleting?.title}”?`}
        confirmLabel="Delete permanently"
        body="Removes the file, every version, everything extracted from it, and any answers that quoted it. This can’t be undone."
      />
    </div>
  );
}
