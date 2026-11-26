import type { StatusPedido } from "@/generated/prisma/enums";
import { STATUS_LABEL } from "@/server/pedidos/labels";

const ROLE_LABEL: Record<string, string> = {
  dono: "equipe",
  prestador: "prestador",
  cliente: "cliente",
};

/** Linha do tempo do pedido: cada mudança com data, hora e quem fez. */
export function StatusTimeline({
  items,
}: {
  items: {
    id: number;
    para: StatusPedido;
    observacao: string | null;
    createdAt: Date;
    autor: { name: string; role: string };
  }[];
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="titulo-historico" className="rounded-lg border p-4">
      <h2 id="titulo-historico" className="mb-3 text-lg font-semibold">
        Andamento
      </h2>
      <ol className="grid gap-3 border-l-2 pl-4">
        {items.map((h) => (
          <li key={h.id} className="relative" data-testid="historico">
            <span
              className="absolute -left-[1.4rem] top-1.5 size-3 rounded-full bg-primary"
              aria-hidden
            />
            <p className="font-medium">{STATUS_LABEL[h.para]}</p>
            <p className="text-sm text-muted-foreground">
              {h.createdAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} ·
              por {h.autor.name} ({ROLE_LABEL[h.autor.role] ?? h.autor.role})
            </p>
            {h.observacao ? <p className="text-sm break-words">{h.observacao}</p> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
