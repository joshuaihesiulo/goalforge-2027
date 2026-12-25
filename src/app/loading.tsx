export default function Loading() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="grid gap-6">
        <div className="grid gap-3">
          <div className="h-3 w-24 animate-pulse rounded bg-sand-deep" />
          <div className="h-8 w-64 max-w-full animate-pulse rounded bg-sand-deep" />
          <div className="h-4 w-full max-w-xl animate-pulse rounded bg-sand-deep" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-card border border-line bg-paper" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="h-80 animate-pulse rounded-card border border-line bg-paper" />
          <div className="h-64 animate-pulse rounded-card border border-line bg-paper" />
        </div>
      </div>
    </main>
  );
}
