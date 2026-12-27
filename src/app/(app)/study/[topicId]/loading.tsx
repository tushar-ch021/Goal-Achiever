export default function StudyLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <div className="h-[61px] border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-md bg-[var(--surface-muted)] animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-40 rounded bg-[var(--surface-muted)] animate-pulse" />
            <div className="h-2.5 w-28 rounded bg-[var(--surface-muted)] animate-pulse" />
          </div>
        </div>
        <div className="flex gap-2">
          <div className="h-7 w-24 rounded-md bg-[var(--surface-muted)] animate-pulse" />
          <div className="h-7 w-16 rounded-md bg-[var(--surface-muted)] animate-pulse" />
        </div>
      </div>

      <div className="flex-1 flex">
        <div className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="h-64 rounded-lg border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
            <div className="h-12 rounded-lg border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
            <div className="h-14 rounded-lg border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
          </div>
        </div>
        <div className="hidden lg:block w-72 border-l border-[var(--border)] bg-[var(--surface)] p-3 space-y-3">
          <div className="h-24 rounded-md bg-[var(--surface-muted)] animate-pulse" />
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 25 }).map((_, i) => (
              <div key={i} className="h-8 rounded bg-[var(--surface-muted)] animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
