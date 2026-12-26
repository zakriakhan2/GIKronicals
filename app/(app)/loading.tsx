export default function Loading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="h-9 w-56 animate-pulse rounded-lg bg-navy-800 motion-reduce:animate-none" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-navy-900 motion-reduce:animate-none" />)}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-navy-900 motion-reduce:animate-none" />
    </div>
  );
}
