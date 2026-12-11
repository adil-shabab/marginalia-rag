import { DropAnywhere } from "@/components/DropAnywhere";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { ReadyNotifier } from "@/components/ReadyNotifier";
import clsx from "clsx";
import { FileText, Keyboard, LogOut, Menu, MessageSquarePlus, Moon, MoreHorizontal, Sun, Upload, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useConversations, useDocuments } from "@/lib/queries";
import { useTheme } from "@/lib/theme";
import { StatusDot } from "./StatusBadge";
import { Kbd, Logo, Skeleton } from "./ui";

function SectionHead({ title, to, action }: { title: string; to?: string; action?: ReactNode }) {
  return (
    <div className="mb-1 mt-6 flex items-center justify-between px-3">
      {to ? (
        <Link to={to} className="text-[13px] font-bold text-slate hover:text-ink">
          {title}
        </Link>
      ) : (
        <span className="text-[13px] font-bold text-slate">{title}</span>
      )}
      {action}
    </div>
  );
}

const itemCls = ({ isActive }: { isActive: boolean }) =>
  clsx(
    "group flex min-w-0 items-center gap-2 rounded-field px-3 py-1.5 text-[14px] transition",
    isActive ? "bg-sheet font-bold text-ink shadow-[inset_3px_0_0_rgb(var(--cobalt))]" : "text-ink/80 hover:bg-rule/40",
  );

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const docs = useDocuments();
  const convs = useConversations();
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [menu, setMenu] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <Link to="/" onClick={onNavigate}>
          <Logo />
        </Link>
      </div>
      <div className="px-3 pt-2">
        <button
          onClick={() => { nav("/"); onNavigate(); }}
          className="flex h-10 w-full items-center gap-2 rounded-field bg-ink px-3 font-bold text-paper transition hover:brightness-125"
        >
          <MessageSquarePlus className="h-4 w-4" /> New chat
          <span className="ml-auto opacity-60"><Kbd>⌘K</Kbd></span>
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto pb-4" aria-label="Library and chats">
        <SectionHead
          title="Documents"
          to="/documents"
          action={
            <Link to="/documents?upload=1" onClick={onNavigate} className="rounded p-1 text-slate hover:bg-rule/50 hover:text-ink" aria-label="Upload documents">
              <Upload className="h-4 w-4" />
            </Link>
          }
        />
        <div className="space-y-0.5 px-2">
          {docs.isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="mx-1 h-7" />)}
          {docs.data?.length === 0 && (
            <Link to="/documents?upload=1" onClick={onNavigate} className="block px-3 py-2 text-[13px] text-slate hover:text-ink">
              No documents yet. <span className="font-bold text-cobalt">Upload one</span>
            </Link>
          )}
          {docs.data?.slice(0, 12).map((d) => (
            <NavLink key={d.id} to={`/documents/${d.id}`} onClick={onNavigate} className={itemCls}>
              <FileText className="h-4 w-4 shrink-0 text-slate" />
              <span className="truncate">{d.title}</span>
              <span className="ml-auto"><StatusDot doc={d} /></span>
            </NavLink>
          ))}
          {(docs.data?.length ?? 0) > 12 && (
            <Link to="/documents" onClick={onNavigate} className="block px-3 py-1 text-[13px] font-bold text-cobalt">
              All {docs.data!.length} documents
            </Link>
          )}
        </div>

        <SectionHead title="Chats" />
        <div className="space-y-0.5 px-2">
          {convs.data?.length === 0 && <p className="px-3 py-1 text-[13px] text-slate">Your questions will appear here.</p>}
          {convs.data?.map((c) => (
            <NavLink key={c.id} to={`/c/${c.id}`} onClick={onNavigate} className={itemCls}>
              <span className="truncate">{c.title}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="relative border-t border-rule p-2">
        <button
          onClick={() => setMenu((m) => !m)}
          aria-expanded={menu}
          className="flex w-full items-center gap-2 rounded-field px-2 py-2 text-left hover:bg-rule/40"
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-marker font-display font-bold text-[#1B2440]">
            {(user?.name || user?.email || "?")[0].toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-bold">{user?.name || "Your account"}</span>
            <span className="block truncate text-[12px] text-slate">{user?.email}</span>
          </span>
          <MoreHorizontal className="h-4 w-4 text-slate" />
        </button>
        {menu && (
          <div className="absolute bottom-14 left-2 right-2 z-20 animate-slide-in rounded-panel border border-rule bg-sheet p-1 shadow-xl" role="menu">
            <button role="menuitem" onClick={toggle} className="flex w-full items-center gap-2 rounded-field px-3 py-2 text-[14px] hover:bg-rule/40">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
            <button role="menuitem" onClick={() => { setMenu(false); window.dispatchEvent(new Event("marginalia:shortcuts")); }} className="hidden w-full items-center gap-2 rounded-field px-3 py-2 text-[14px] hover:bg-rule/40 md:flex">
              <Keyboard className="h-4 w-4" /> Keyboard shortcuts
            </button>
            <Link role="menuitem" to="/account" onClick={() => { setMenu(false); onNavigate(); }} className="flex items-center gap-2 rounded-field px-3 py-2 text-[14px] hover:bg-rule/40">
              <UserRound className="h-4 w-4" /> Account & privacy
            </Link>
            <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2 rounded-field px-3 py-2 text-[14px] text-danger hover:bg-danger/10">
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const drawer = useRef<HTMLDivElement>(null);
  const [help, setHelp] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    const show = () => setHelp(true);
    window.addEventListener("marginalia:shortcuts", show);
    return () => window.removeEventListener("marginalia:shortcuts", show);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        nav("/");
      }
      if (e.key === "Escape") setOpen(false);
      // "/" jumps to the question box, unless the user is already typing somewhere.
      const t = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable;
      if (e.key === "?" && !typing) { e.preventDefault(); setHelp(true); }
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(t.tagName) && !t.isContentEditable) {
        const box = document.getElementById("composer");
        if (box) { e.preventDefault(); box.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <a href="#main" className="sr-only z-50 rounded-field bg-cobalt px-3 py-2 font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <aside className="hidden w-[272px] shrink-0 border-r border-rule bg-paper lg:block">
        <Sidebar onNavigate={() => {}} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-[#1B2440]/40" onClick={() => setOpen(false)} />
          <div ref={drawer} className="absolute inset-y-0 left-0 w-[86%] max-w-[300px] animate-slide-in bg-paper shadow-2xl">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded p-1 text-slate" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col bg-sheet">
        <header className="flex h-14 items-center gap-3 border-b border-rule px-4 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded p-1.5 hover:bg-rule/40">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
        </header>
        <DropAnywhere />
        <ShortcutsDialog open={help} onClose={() => setHelp(false)} />
        <ReadyNotifier />
        <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">{children}</main>
      </div>
    </div>
  );
}
