import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { FilaCard } from "@/components/fila-card";
import { requireRole } from "@/server/auth/session";
import { filaDoPrestador } from "@/server/pedidos/consultas";

export const metadata: Metadata = { title: "Pedidos abertos | Reforma Rápida Brasil" };

export default async function FilaPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const user = await requireRole("prestador");
  const page = Number((await searchParams).pagina ?? "1") || 1;
  const fila = await filaDoPrestador(user, page);
  if (!fila) return <p>Seu cadastro de prestador não está ativo.</p>;
  return (
    <>
      <PageHeader
        title="Pedidos abertos"
        description="Pedidos dos seus serviços e cidades, do mais novo para o mais antigo. Pegue um para conversar com o cliente."
      />
      {fila.items.length === 0 ? (
        <p className="rounded-lg border p-4">
          Nenhum pedido aberto agora. Você recebe um aviso quando chegar um novo.
        </p>
      ) : (
        <ul className="grid gap-3">
          {fila.items.map((item) => (
            <li key={item.id}>
              <FilaCard item={item} pegar />
            </li>
          ))}
        </ul>
      )}
      {fila.pages > 1 ? (
        <nav aria-label="Páginas" className="mt-4 flex items-center justify-between">
          {fila.page > 1 ? (
            <Link
              href={`/prestador/fila?pagina=${fila.page - 1}`}
              className="underline underline-offset-4"
            >
              ← Mais novos
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {fila.page} de {fila.pages}
          </span>
          {fila.page < fila.pages ? (
            <Link
              href={`/prestador/fila?pagina=${fila.page + 1}`}
              className="underline underline-offset-4"
            >
              Mais antigos →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}
