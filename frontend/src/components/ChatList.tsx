import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Pencil, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Confirm } from "./Confirm";
import { RowMenu } from "./RowMenu";
import { Skeleton } from "./ui";
import { api, ApiError } from "@/lib/api";
import { dateGroup, type DateGroup } from "@/lib/format";
import { useConversations } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { Conversation } from "@/lib/types";

const GROUPS: DateGroup[] = ["Today", "Yesterday", "Previous 7 days", "Earlier"];
const COLLAPSED = 10;

/** Sidebar chats: grouped by day, searchable, renamable and deletable in place. */
export function ChatList({ onNavigate }: { onNavigate: () => void }) {
  const convs = useConversations();
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState<Conversation | null>(null);

  const list = convs.data ?? [];
  const matches = useMemo(() => list.filter((c) => c.title.toLowerCase().includes(q.trim().toLowerCase())), [list, q]);
  const shown = q || all ? matches : matches.slice(0, COLLAPSED);
  const groups = GROUPS.map((g) => [g, shown.filter((c) => dateGroup(c.updated_at) === g)] as const).filter(([, xs]) => xs.length);

  async function saveTitle(c: Conversation) {
    const title = draft.trim();
    setEditing(null);
    if (!title || title === c.title) return;
    try {
      await api.updateConversation(c.id, { title });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["conversation", c.id] });
    } catch (e) {
      toast("error", (e as ApiError).message);
    }
  }

  async function remove(c: Conversation) {
    try {
      await api.deleteConversation(c.id);
      qc.invalidateQueries({ queryKey: ["conversations"] });
      setDeleting(null);
      toast("success", "Chat deleted");
      if (loc.pathname === `/c/${c.id}`) nav("/");
    } catch (e) {
      toast("error", (e as ApiError).message);
    }
  }

  if (convs.isLoading) return <div className="space-y-1 px-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-7" />)}</div>;
  if (!list.length) return <p className="px-5 py-1 text-[13px] text-slate">Your questions will appear here.</p>;

  return (
    <div className="px-2">
      {list.length > 6 && (
        <label className="relative mx-1 mb-2 block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate" />
          <span className="sr-only">Search chats</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQ("")}
            placeholder="Search chats"
            className="h-8 w-full rounded-field border border-rule bg-sheet pl-8 pr-7 text-[13px] focus:border-cobalt"
          />
          {q && (
            <button onClick={() => setQ("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate hover:text-ink">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      )}

      {q && !matches.length && <p className="px-3 py-1 text-[13px] text-slate">No chats match “{q}”.</p>}

      {groups.map(([g, xs]) => (
        <section key={g} aria-label={g} className="mb-2">
          <h3 className="px-3 pb-0.5 pt-1.5 text-[11px] font-bold text-slate/80">{g}</h3>
          <ul className="space-y-0.5">
            {xs.map((c) => (
              <li key={c.id} className="group/chat relative focus-within:z-30">
                {editing === c.id ? (
                  <input
                    autoFocus
                    aria-label="Chat name"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => saveTitle(c)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveTitle(c);
                      if (e.key === "Escape") setEditing(null);
                    }}
                    className="h-8 w-full rounded-field border border-cobalt bg-sheet px-3 text-[14px]"
                  />
                ) : (
                  <>
                    <NavLink
                      to={`/c/${c.id}`}
                      onClick={onNavigate}
                      title={c.title}
                      className={({ isActive }) =>
                        clsx(
                          "flex min-w-0 items-center rounded-field py-1.5 pl-3 pr-9 text-[14px] transition",
                          isActive ? "bg-sheet font-bold text-ink shadow-[inset_3px_0_0_rgb(var(--cobalt))]" : "text-ink/80 hover:bg-rule/40",
                        )
                      }
                    >
                      <span className="truncate">{c.title}</span>
                    </NavLink>
                    <div className="absolute right-0.5 top-1/2 -translate-y-1/2 opacity-0 transition focus-within:opacity-100 group-hover/chat:opacity-100 [@media(hover:none)]:opacity-100">
                      <RowMenu
                        label={`Actions for chat ${c.title}`}
                        items={[
                          { label: "Rename", icon: <Pencil className="h-4 w-4" />, onSelect: () => { setDraft(c.title); setEditing(c.id); } },
                          { label: "Delete", icon: <Trash2 className="h-4 w-4" />, onSelect: () => setDeleting(c), danger: true },
                        ]}
                      />
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {!q && matches.length > COLLAPSED && (
        <button onClick={() => setAll((x) => !x)} className="px-3 py-1 text-[13px] font-bold text-cobalt hover:underline">
          {all ? "Show fewer" : `Show ${matches.length - COLLAPSED} older chats`}
        </button>
      )}

      <Confirm
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
        title="Delete this chat?"
        confirmLabel="Delete chat"
        body="The questions and answers in this chat are deleted. Your documents aren’t affected."
      />
    </div>
  );
}
