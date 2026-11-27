import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { FilaCard } from "@/components/fila-card";
import { Button } from "@/components/ui/button";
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
        <EmptyState
          icon={Inbox}
          title="Nenhum pedido aberto agora. Você recebe um aviso quando chegar um novo."
        />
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
            <Button asChild variant="outline" className="h-11">
              <Link href={`/prestador/fila?pagina=${fila.page - 1}`}>
                <ChevronLeft aria-hidden />
                Mais novos
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {fila.page} de {fila.pages}
          </span>
          {fila.page < fila.pages ? (
            <Button asChild variant="outline" className="h-11">
              <Link href={`/prestador/fila?pagina=${fila.page + 1}`}>
                Mais antigos
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}
