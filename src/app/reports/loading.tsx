import { ReportsSkeleton, SkeletonBox } from '@/components/ui/Skeleton';

export default function ReportsLoading() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between pb-5 border-b border-slate-200 dark:border-zinc-800">
        <div className="space-y-2">
          <SkeletonBox className="h-7 w-48" />
          <SkeletonBox className="h-4 w-72" />
        </div>
        <SkeletonBox className="h-9 w-64" />
      </div>
      <ReportsSkeleton />
    </div>
  );
}
