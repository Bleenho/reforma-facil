import type { StatusPedido } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/server/pedidos/labels";

const STATUS_TONE: Record<StatusPedido, string> = {
  aberto: "var(--info)",
  pego: "var(--brand)",
  visita_marcada: "var(--brand)",
  orcado: "var(--warning)",
  em_negociacao: "var(--warning)",
  fechado: "var(--success)",
  concluido: "var(--success)",
  cancelado: "var(--muted-foreground)",
};

/** Status do pedido em selo colorido (mesmo texto de sempre). */
export function PedidoStatusBadge({
  status,
  className,
}: {
  status: StatusPedido;
  className?: string;
}) {
  return (
    <span
      style={{ "--tone": STATUS_TONE[status] } as React.CSSProperties}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_oklab,var(--tone)_45%,transparent)] bg-[color-mix(in_oklab,var(--tone)_12%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--tone)]",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-[var(--tone)]" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}
