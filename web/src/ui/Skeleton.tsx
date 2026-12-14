/** Placeholder lines while content loads. Static under reduced motion. */
export function Skeleton({ lines = [80, 100, 92, 60] }: { lines?: number[] }) {
  return (
    <div className="space-y-3" aria-hidden>
      {lines.map((w, i) => (
        <div key={i} className="h-3 animate-pulse rounded-sm bg-line motion-reduce:animate-none" style={{ width: `${w}%` }} />
      ))}
    </div>
  )
}
