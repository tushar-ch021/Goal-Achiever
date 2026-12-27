import Link from "next/link";

export default function StudyNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] p-4">
      <div className="max-w-sm w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-3">
        <h1 className="text-sm font-semibold text-[var(--fg)]">Topic set not found</h1>
        <p className="text-xs text-[var(--fg-subtle)]">
          This study set does not exist or belongs to another account.
        </p>
        <Link
          href="/library"
          className="inline-flex h-8 items-center rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
        >
          Back to Library
        </Link>
      </div>
    </div>
  );
}
