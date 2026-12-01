import { Skeleton } from "@/components/ui/skeleton";

/** Esqueleto enquanto a tela carrega (o mesmo nas três áreas). */
export function LoadingScreen() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4 py-2">
      <span className="sr-only">Carregando...</span>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-72 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <Skeleton className="h-32 rounded-2xl" />
    </div>
  );
}
