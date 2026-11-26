import Link from "next/link";
import { listActiveCatalog } from "@/server/catalog/catalog";
import { getSessionUser, homeFor } from "@/server/auth/session";
import { SegmentPicker } from "./segment-picker";

export const dynamic = "force-dynamic";

export default async function Home() {
  let catalog: Awaited<ReturnType<typeof listActiveCatalog>> = [];
  let failed = false;
  try {
    catalog = await listActiveCatalog();
  } catch {
    failed = true;
  }
  const user = await getSessionUser().catch(() => null);

  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <span className="text-lg font-bold">Reforma Rápida Brasil</span>
        {user ? (
          <Link href={homeFor(user)} className="text-sm font-medium underline underline-offset-4">
            {user.role === "cliente" ? "Meus pedidos" : "Minha área"}
          </Link>
        ) : (
          <Link href="/cliente/entrar" className="text-sm font-medium underline underline-offset-4">
            Entrar
          </Link>
        )}
      </header>
      <main className="mx-auto grid max-w-lg gap-6 px-4 py-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reforma Rápida Brasil</h1>
          <p className="mt-2 text-lg text-muted-foreground">
            Peça orçamento de reforma, limpeza, frete e guincho para o seu imóvel. É grátis.
          </p>
        </div>
        {failed ? (
          <p role="alert" className="rounded-md border border-destructive p-3 text-destructive">
            Não conseguimos carregar os serviços agora. Tente de novo em alguns minutos.
          </p>
        ) : (
          <SegmentPicker
            catalog={catalog.map((s) => ({
              slug: s.slug,
              nome: s.nome,
              descricao: s.descricao,
              subsegmentos: s.subsegmentos.map((sub) => ({
                slug: sub.slug,
                nome: sub.nome,
                descricao: sub.descricao,
              })),
            }))}
          />
        )}
      </main>
    </div>
  );
}
