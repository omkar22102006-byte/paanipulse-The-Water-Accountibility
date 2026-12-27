export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading view">
      <div className="surface-panel rounded-xl h-28 animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="surface-panel rounded-xl h-28 animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 surface-panel rounded-xl h-80 animate-pulse" />
        <div className="xl:col-span-5 surface-panel rounded-xl h-80 animate-pulse" />
      </div>
    </div>
  );
}
