import type { StatusPedido } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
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
    <section aria-labelledby="titulo-historico" className="panel">
      <h2 id="titulo-historico" className="mb-4 text-lg font-bold">
        Andamento
      </h2>
      <ol className="ml-1.5 grid gap-4 border-l-2 border-primary/30 pl-5">
        {items.map((h, i) => (
          <li key={h.id} className="relative" data-testid="historico">
            <span
              className={cn(
                "absolute top-1 -left-[1.69rem] size-3.5 rounded-full border-2 border-background",
                i === items.length - 1
                  ? "bg-brand shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand)_25%,transparent)]"
                  : "bg-primary/60",
              )}
              aria-hidden
            />
            <p className="font-semibold">{STATUS_LABEL[h.para]}</p>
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
