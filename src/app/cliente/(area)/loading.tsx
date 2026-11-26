/** Enquanto a tela carrega. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-3 py-6">
      <span className="sr-only">Carregando...</span>
      <div className="h-7 w-48 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-lg bg-muted" />
      <div className="h-24 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
