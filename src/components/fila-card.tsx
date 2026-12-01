import { CalendarClock, Camera, ChevronRight, MapPin } from "lucide-react";
import Link from "next/link";
import { pegarDaFilaAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";
import { PedidoStatusBadge } from "@/components/pedido-status";
import { SegmentIcon } from "@/components/segment-icon";
import type { PrazoDesejado, StatusPedido } from "@/generated/prisma/enums";
import { PRAZO_LABEL } from "@/server/pedidos/labels";

export type FilaItem = {
  id: number;
  createdAt: Date;
  bairro: string;
  descricao: string;
  prazo: PrazoDesejado;
  status: StatusPedido;
  cidade: { nome: string; uf: string };
  subsegmento: { nome: string; segmento: { nome: string; slug?: string } };
  _count: { fotos: number };
};

/** Cartão do pedido na fila / meus pedidos do prestador (sem contato do cliente). */
export function FilaCard({
  item,
  showStatus = false,
  pegar = false,
}: {
  item: FilaItem;
  showStatus?: boolean;
  pegar?: boolean;
}) {
  const resumo = item.descricao.length > 140 ? `${item.descricao.slice(0, 140)}…` : item.descricao;
  return (
    <div className="panel grid gap-3" data-testid="pedido-fila">
      <Link href={`/prestador/pedidos/${item.id}`} className="group flex gap-3 rounded-lg">
        <SegmentIcon slug={item.subsegmento.segmento.slug} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {item.subsegmento.nome}
            <span className="font-normal text-muted-foreground">
              {" "}
              · {item.subsegmento.segmento.nome}
            </span>
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden />
              {item.bairro}, {item.cidade.nome}/{item.cidade.uf}
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5" aria-hidden />
              {item.createdAt.toLocaleDateString("pt-BR")} · {PRAZO_LABEL[item.prazo]}
            </span>
          </p>
          <p className="mt-2 break-words">{resumo}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Camera className="size-3.5" aria-hidden />
              {item._count.fotos > 0 ? `${item._count.fotos} foto(s)` : "Sem fotos"}
            </span>
            {showStatus ? <PedidoStatusBadge status={item.status} /> : null}
          </p>
        </div>
        <ChevronRight
          className="size-5 shrink-0 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
      {pegar ? (
        <ActionForm
          action={pegarDaFilaAction}
          submitLabel="Pegar pedido"
          pendingLabel="Pegando..."
          buttonClassName="h-12 w-full text-base"
        >
          <input type="hidden" name="pedidoId" value={item.id} />
        </ActionForm>
      ) : null}
    </div>
  );
}
