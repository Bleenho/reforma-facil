import Link from "next/link";
import { pegarDaFilaAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";
import type { PrazoDesejado, StatusPedido } from "@/generated/prisma/enums";
import { PRAZO_LABEL, STATUS_LABEL } from "@/server/pedidos/labels";

export type FilaItem = {
  id: number;
  createdAt: Date;
  bairro: string;
  descricao: string;
  prazo: PrazoDesejado;
  status: StatusPedido;
  cidade: { nome: string; uf: string };
  subsegmento: { nome: string; segmento: { nome: string } };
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
    <div className="grid gap-2 rounded-lg border p-4" data-testid="pedido-fila">
      <Link href={`/prestador/pedidos/${item.id}`} className="block rounded-md hover:bg-accent">
        <p className="font-semibold">
          {item.subsegmento.nome}
          <span className="font-normal text-muted-foreground">
            {" "}
            · {item.subsegmento.segmento.nome}
          </span>
        </p>
        <p className="text-sm text-muted-foreground">
          {item.bairro}, {item.cidade.nome}/{item.cidade.uf} ·{" "}
          {item.createdAt.toLocaleDateString("pt-BR")} · {PRAZO_LABEL[item.prazo]}
        </p>
        <p className="mt-1 break-words">{resumo}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {item._count.fotos > 0 ? `${item._count.fotos} foto(s)` : "Sem fotos"}
          {showStatus ? ` · ${STATUS_LABEL[item.status]}` : ""}
        </p>
      </Link>
      {pegar ? (
        <ActionForm
          action={pegarDaFilaAction}
          submitLabel="Pegar pedido"
          pendingLabel="Pegando..."
          buttonClassName="h-11 w-full"
        >
          <input type="hidden" name="pedidoId" value={item.id} />
        </ActionForm>
      ) : null}
    </div>
  );
}
