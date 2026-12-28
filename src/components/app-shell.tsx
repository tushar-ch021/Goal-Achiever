"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileUp,
  List,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "./theme-provider";
import { Button, cn } from "./ui/primitives";
import { VOCAB_PRODIGY_BOOK } from "@/lib/books/vocab-prodigy";

interface AppShellProps {
  user: {
    name: string;
    email: string;
    timezone: string;
  };
  children: React.ReactNode;
}

interface SidebarContextValue {
  desktopCollapsed: boolean;
  toggleDesktopSidebar: () => void;
  openMobileDrawer: () => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  desktopCollapsed: false,
  toggleDesktopSidebar: () => {},
  openMobileDrawer: () => {},
});

export function useAppSidebar() {
  return useContext(SidebarContext);
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: CheckSquare },
  { href: "/history", label: "History", icon: CalendarDays },
  { href: "/library", label: "Library", icon: BookOpen },
  { href: "/upload", label: "Upload PDF", icon: FileUp },
];

const BOOK_OPEN_STORAGE_KEY = "ga_sidebar_vocab_prodigy_open";

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [bookOpen, setBookOpen] = useState(true);
  const [tzOpen, setTzOpen] = useState(false);
  const [tzValue, setTzValue] = useState(user.timezone);
  const [tzSaving, setTzSaving] = useState(false);
  const [tzError, setTzError] = useState<string | null>(null);

  const isStudyView = pathname.startsWith("/study/");
  const isEnglishBookPath = pathname.startsWith(VOCAB_PRODIGY_BOOK.basePath);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(BOOK_OPEN_STORAGE_KEY);
      if (saved === "0" && !isEnglishBookPath) {
        setBookOpen(false);
      } else if (saved === "1" || isEnglishBookPath) {
        setBookOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [isEnglishBookPath]);

  // Reset desktop collapse automatically when leaving the reader routes
  useEffect(() => {
    if (!pathname.startsWith("/english/")) {
      setDesktopCollapsed(false);
    }
  }, [pathname]);

  const toggleBookGroup = () => {
    setBookOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(BOOK_OPEN_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSaveTimezone = async () => {
    setTzSaving(true);
    setTzError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: tzValue.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTzError(data.error || "Invalid timezone.");
        return;
      }
      setTzOpen(false);
      router.refresh();
    } catch {
      setTzError("Update failed.");
    } finally {
      setTzSaving(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  // Study environment renders full-width distraction-free with its own top bar.
  if (isStudyView) {
    return <div className="min-h-screen bg-[var(--bg)]">{children}</div>;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      {/* Top brand bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
        <Link
          href="/dashboard"
          className="text-sm font-semibold tracking-tight text-[var(--fg)]"
          onClick={() => setMobileOpen(false)}
        >
          Goal Achiever
        </Link>
        <button
          type="button"
          className="lg:hidden text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable navigation + English book tree */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-4">
        <nav className="space-y-0.5" aria-label="Workspace">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-[var(--surface-muted)] text-[var(--fg)] font-medium"
                    : "text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* English Book Column */}
        <div className="border-t border-[var(--border)] pt-3">
          <div className="px-2.5 pb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--fg-subtle)]">
              English
            </span>
            <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
              15 ch
            </span>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={toggleBookGroup}
              aria-expanded={bookOpen}
              className={cn(
                "w-full flex items-start gap-2 rounded-md px-2 py-2 text-left text-[13px] transition-colors cursor-pointer",
                isEnglishBookPath
                  ? "bg-[var(--surface-muted)]/70 text-[var(--fg)] font-medium"
                  : "text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
              )}
            >
              {bookOpen ? (
                <ChevronDown className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--fg-subtle)]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--fg-subtle)]" />
              )}
              <BookMarked className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--accent)]" />
              <span className="leading-snug">{VOCAB_PRODIGY_BOOK.title}</span>
            </button>

            {bookOpen && (
              <div
                className="ml-3 border-l border-[var(--border)] pl-2 py-0.5 space-y-0.5"
                role="group"
                aria-label="Vocab Prodigy chapters"
              >
                <Link
                  href={VOCAB_PRODIGY_BOOK.basePath}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors",
                    pathname === VOCAB_PRODIGY_BOOK.basePath
                      ? "bg-[var(--accent-bg)] text-[var(--accent-text)] font-medium"
                      : "text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                  )}
                >
                  <List className="h-3 w-3 shrink-0" />
                  <span>Book Index & Notes</span>
                </Link>

                {VOCAB_PRODIGY_BOOK.chapters.map((chapter) => {
                  const href = `${VOCAB_PRODIGY_BOOK.basePath}/${chapter.slug}`;
                  const active = pathname === href;
                  const hasWarning = chapter.notes?.some(
                    (n) => n.severity === "warning"
                  );

                  return (
                    <Link
                      key={chapter.slug}
                      href={href}
                      onClick={() => setMobileOpen(false)}
                      title={`Chapter ${chapter.chapterNumber}: ${chapter.title} (${chapter.printedPageLabel})`}
                      className={cn(
                        "group flex items-start gap-1.5 rounded-md px-2 py-1.5 text-[11.5px] leading-snug transition-colors",
                        active
                          ? "bg-[var(--surface-muted)] text-[var(--fg)] font-medium border border-[var(--border)]"
                          : "text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] border border-transparent"
                      )}
                    >
                      <span
                        className={cn(
                          "font-mono-num text-[10px] mt-[1px] shrink-0 w-4",
                          active
                            ? "text-[var(--accent-text)] font-semibold"
                            : "text-[var(--fg-subtle)] group-hover:text-[var(--fg-muted)]"
                        )}
                      >
                        {String(chapter.chapterNumber).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1 break-words">
                        {chapter.shortTitle}
                      </span>
                      {hasWarning && (
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--warn)]"
                          aria-label="Source PDF note"
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pinned footer */}
      <div className="shrink-0 border-t border-[var(--border)] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[var(--fg)]">{user.name}</p>
            <button
              type="button"
              onClick={() => {
                setTzValue(user.timezone);
                setTzError(null);
                setTzOpen((v) => !v);
              }}
              className="truncate max-w-full font-mono-num text-[11px] text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer text-left"
              title="Change timezone"
            >
              {user.timezone}
            </button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        {tzOpen && (
          <div className="space-y-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] p-2">
            <label
              htmlFor="sidebar-tz"
              className="block text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]"
            >
              IANA Timezone
            </label>
            <input
              id="sidebar-tz"
              value={tzValue}
              onChange={(e) => setTzValue(e.target.value)}
              placeholder="Asia/Kolkata"
              className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 font-mono-num text-[11px] text-[var(--fg)] focus:outline-none"
            />
            {tzError && <p className="text-[10px] text-[var(--danger)]">{tzError}</p>}
            <div className="flex justify-end gap-1">
              <Button variant="ghost" size="sm" onClick={() => setTzOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveTimezone}
                disabled={tzSaving}
              >
                Save
              </Button>
            </div>
          </div>
        )}

        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-start"
          onClick={handleLogout}
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </Button>
      </div>
    </div>
  );

  return (
    <SidebarContext.Provider
      value={{
        desktopCollapsed,
        toggleDesktopSidebar: () => setDesktopCollapsed((v) => !v),
        openMobileDrawer: () => setMobileOpen(true),
      }}
    >
      <div className="min-h-screen flex bg-[var(--bg)]">
        {/* Desktop sidebar */}
        {!desktopCollapsed && (
          <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border)] sticky top-0 h-screen">
            {sidebarContent}
          </aside>
        )}

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] border-r border-[var(--border)] h-full">
              {sidebarContent}
            </aside>
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile compact header */}
          <header className="lg:hidden flex h-12 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3 sticky top-0 z-30">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold text-[var(--fg)]">Goal Achiever</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </header>

          <main className="flex-1 min-w-0">{children}</main>
        </div>
      </div>
    </SidebarContext.Provider>
  );
}
