"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileUp,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "./theme-provider";
import { Button, cn } from "./ui/primitives";

interface AppShellProps {
  user: {
    name: string;
    email: string;
    timezone: string;
  };
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: CheckSquare },
  { href: "/history", label: "History", icon: CalendarDays },
  { href: "/library", label: "Library", icon: BookOpen },
  { href: "/upload", label: "Upload PDF", icon: FileUp },
];

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tzOpen, setTzOpen] = useState(false);
  const [tzValue, setTzValue] = useState(user.timezone);
  const [tzSaving, setTzSaving] = useState(false);
  const [tzError, setTzError] = useState<string | null>(null);

  const isStudyView = pathname.startsWith("/study/");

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
    <div className="flex h-full flex-col justify-between bg-[var(--surface)]">
      <div>
        <div className="flex h-12 items-center justify-between border-b border-[var(--border)] px-4">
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

        <nav className="p-2 space-y-0.5" aria-label="Workspace">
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
      </div>

      <div className="border-t border-[var(--border)] p-3 space-y-2.5">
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
    <div className="min-h-screen flex bg-[var(--bg)]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-52 shrink-0 border-r border-[var(--border)] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-60 max-w-[80vw] border-r border-[var(--border)] h-full">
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
  );
}
