import { FileText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Dropzone, UploadList } from "@/components/Dropzone";
import { StatusDot } from "@/components/StatusBadge";
import { Skeleton } from "@/components/ui";
import { ago } from "@/lib/format";
import { useDocuments } from "@/lib/queries";
import { useTitle } from "@/lib/useTitle";

export default function Library() {
  useTitle("Documents");
  const docs = useDocuments();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const list = useMemo(
    () => (docs.data || []).filter((d) => d.title.toLowerCase().includes(q.toLowerCase())),
    [docs.data, q],
  );
  const empty = docs.data?.length === 0;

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
      <UploadList />

      {docs.isLoading && (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}
        </div>
      )}

      {!!list.length && (
        <div className="overflow-hidden rounded-panel border border-rule">
          <div className="hidden grid-cols-[1fr_140px_80px_110px] gap-4 border-b border-rule bg-paper px-4 py-2 text-[13px] font-bold text-slate sm:grid">
            <span>Name</span>
            <span>Status</span>
            <span>Pages</span>
            <span>Updated</span>
          </div>
          <ul className="divide-y divide-rule">
            {list.map((d) => (
              <li key={d.id}>
                <Link
                  to={`/documents/${d.id}`}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-paper sm:grid-cols-[1fr_140px_80px_110px]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <FileText className="h-5 w-5 shrink-0 text-slate" />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{d.title}</span>
                      <span className="block truncate text-[13px] text-slate">
                        {d.latest?.original_name}
                        {d.version_count > 1 && ` · version ${d.current?.version_no ?? d.latest?.version_no}`}
                      </span>
                    </span>
                  </span>
                  <StatusDot doc={d} withLabel />
                  <span className="hidden text-sm text-slate sm:block">{d.current?.page_count ?? "–"}</span>
                  <span className="hidden text-sm text-slate sm:block">{ago(d.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!docs.data?.length && !list.length && <p className="text-slate">No documents match “{q}”.</p>}
    </div>
  );
}
