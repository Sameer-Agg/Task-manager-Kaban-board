import React from 'react';

export function SkeletonBox({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-shimmer rounded-lg bg-slate-200/70 dark:bg-zinc-800/70 ${className}`}
    />
  );
}

export function BoardSkeleton() {
  return (
    <div className="space-y-5 animate-fade-in">
      {/* Summary strip skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 space-y-2 ${
              i === 5 ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <SkeletonBox className="h-3 w-16" />
            <SkeletonBox className="h-6 w-10" />
          </div>
        ))}
      </div>

      {/* Kanban columns skeleton (stacked on mobile, 3-col on md+) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[1, 2, 3].map((col) => (
          <div
            key={col}
            className={`rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100/70 dark:bg-zinc-900/60 p-3.5 space-y-3 ${
              col === 3 ? 'hidden md:block' : ''
            }`}
          >
            <div className="flex items-center justify-between px-1">
              <SkeletonBox className="h-5 w-28" />
              <SkeletonBox className="h-5 w-5 rounded-md" />
            </div>
            {[1, 2].map((card) => (
              <div
                key={card}
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 space-y-3"
              >
                <SkeletonBox className="h-4 w-3/4" />
                <SkeletonBox className="h-3 w-full" />
                <div className="flex gap-2">
                  <SkeletonBox className="h-5 w-14 rounded-md" />
                  <SkeletonBox className="h-5 w-20 rounded-md" />
                </div>
                <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100 dark:border-zinc-800">
                  <SkeletonBox className="h-6 w-6 rounded-full shrink-0" />
                  <SkeletonBox className="h-3.5 w-24" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmployeesTableSkeleton() {
  return (
    <div className="animate-fade-in">
      {/* Mobile card skeleton */}
      <div className="space-y-3 md:hidden">
        {[1, 2, 3].map((card) => (
          <div
            key={card}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <SkeletonBox className="h-4 w-36" />
              <SkeletonBox className="h-5 w-16 rounded-full" />
            </div>
            <SkeletonBox className="h-3.5 w-48 max-w-full" />
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800">
              <SkeletonBox className="h-4 w-20" />
              <div className="flex gap-2">
                <SkeletonBox className="h-7 w-16 rounded-lg" />
                <SkeletonBox className="h-7 w-8 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop table skeleton */}
      <div className="hidden md:block rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 overflow-hidden">
        <div className="grid grid-cols-6 gap-4 pb-2 border-b border-slate-100 dark:border-zinc-800">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonBox key={i} className="h-3.5 w-3/4" />
          ))}
        </div>
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="grid grid-cols-6 gap-4 py-2 items-center">
            <SkeletonBox className="h-4 w-4/5" />
            <SkeletonBox className="h-4 w-full" />
            <SkeletonBox className="h-4 w-3/4" />
            <SkeletonBox className="h-5 w-16 rounded-full" />
            <SkeletonBox className="h-5 w-14 rounded-full" />
            <SkeletonBox className="h-7 w-20 ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportsSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
          >
            <SkeletonBox className="h-4 w-44" />
            <SkeletonBox className="h-60 w-full" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
        <SkeletonBox className="h-5 w-48" />
        {[1, 2, 3].map((r) => (
          <SkeletonBox key={r} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}
