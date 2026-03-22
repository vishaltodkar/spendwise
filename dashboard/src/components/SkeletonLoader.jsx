const Shimmer = ({ className = '' }) => (
  <div className={`animate-pulse bg-white/10 rounded-lg ${className}`} />
);

export const StatsSkeleton = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
    {[1, 2, 3, 4].map(i => (
      <div key={i} className="card">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <Shimmer className="h-4 w-24 mb-3" />
            <Shimmer className="h-8 w-32 mb-3" />
            <Shimmer className="h-3 w-28" />
          </div>
          <Shimmer className="w-12 h-12 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const ChartSkeleton = () => (
  <div className="card">
    <div className="flex items-center gap-3 mb-6">
      <Shimmer className="w-10 h-10 rounded-lg" />
      <div>
        <Shimmer className="h-5 w-40 mb-2" />
        <Shimmer className="h-3 w-24" />
      </div>
    </div>
    <div className="h-[300px] flex items-end gap-2 px-4 pb-4">
      {[40, 65, 45, 80, 55, 70, 35, 90, 60, 50, 75, 85].map((h, i) => (
        <div key={i} className="flex-1">
          <Shimmer className="rounded-t-sm" style={{ height: `${h}%` }} />
        </div>
      ))}
    </div>
  </div>
);

export const ListSkeleton = ({ rows = 5 }) => (
  <div className="card">
    <div className="flex items-center gap-3 mb-6">
      <Shimmer className="w-10 h-10 rounded-lg" />
      <div>
        <Shimmer className="h-5 w-36 mb-2" />
        <Shimmer className="h-3 w-20" />
      </div>
    </div>
    <div className="space-y-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-4 bg-white/5 rounded-lg">
          <Shimmer className="w-10 h-10 rounded-full" />
          <div className="flex-1">
            <Shimmer className="h-4 w-40 mb-2" />
            <Shimmer className="h-3 w-24" />
          </div>
          <Shimmer className="h-6 w-16" />
        </div>
      ))}
    </div>
  </div>
);

export const DashboardSkeleton = () => (
  <div className="space-y-8">
    {/* Filter bar skeleton */}
    <div className="card">
      <div className="flex items-center gap-4">
        <Shimmer className="h-10 w-36" />
        <Shimmer className="h-10 w-36" />
        <Shimmer className="h-10 flex-1" />
        <div className="flex gap-2">
          {[1, 2, 3, 4].map(i => (
            <Shimmer key={i} className="h-9 w-20 rounded-full" />
          ))}
        </div>
      </div>
    </div>

    <StatsSkeleton />

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <ChartSkeleton />
      <ListSkeleton rows={4} />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <ListSkeleton rows={3} />
      <ListSkeleton rows={3} />
    </div>
  </div>
);

export default DashboardSkeleton;
