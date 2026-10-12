export default function Loading() {
  return (
    <div className="container-x py-16" aria-busy="true" aria-label="Yükleniyor">
      <div className="h-4 w-24 rounded bg-surface-2" />
      <div className="mt-4 h-10 w-72 max-w-full rounded-xl bg-surface-2" />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="card aspect-[4/6] animate-pulse bg-surface-2" />
        ))}
      </div>
    </div>
  );
}
