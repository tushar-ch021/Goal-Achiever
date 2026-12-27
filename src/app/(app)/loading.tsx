import { cn } from "@/components/ui/primitives";

function Block({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-md bg-[var(--surface-muted)] border border-[var(--border)]/50",
        className
      )}
    />
  );
}

export default function AppLoading() {
  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 space-y-5">
      <div className="flex items-end justify-between border-b border-[var(--border)] pb-4">
        <div className="space-y-2">
          <Block className="h-3 w-36" />
          <Block className="h-6 w-28" />
        </div>
        <div className="flex gap-2">
          <Block className="h-8 w-20" />
          <Block className="h-8 w-24" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Block className="h-24" />
        <Block className="h-24" />
        <Block className="h-24" />
        <Block className="h-24" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 space-y-4">
          <Block className="h-72" />
          <Block className="h-44" />
        </div>
        <div className="xl:col-span-5 space-y-4">
          <Block className="h-72" />
          <Block className="h-36" />
        </div>
      </div>
    </div>
  );
}
