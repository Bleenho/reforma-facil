import { PRAZO_LABEL, STATUS_LABEL } from "@/server/pedidos/labels";
import type { PrazoDesejado, StatusPedido } from "@/generated/prisma/enums";

export type PedidoResumoData = {
  id: number;
  status: StatusPedido;
  createdAt: Date;
  bairro: string;
  descricao: string;
  prazo: PrazoDesejado;
  cidade: { nome: string; uf: string };
  subsegmento: { nome: string; segmento: { nome: string } };
  respostas: { valor: string; pergunta: { texto: string; tipo: string } }[];
  fotos: { id: number; etapa: "pedido" | "conclusao" }[];
};

const formatAnswer = (tipo: string, valor: string) =>
  tipo === "sim_nao" ? (valor === "sim" ? "Sim" : "Não") : valor;

/**
 * Informações do pedido (sem dados de contato do cliente). Usado por cliente,
 * prestador e donos. Fotos vêm pela rota que confere o acesso.
 */
export function PedidoResumo({ pedido }: { pedido: PedidoResumoData }) {
  return (
    <div className="grid gap-4">
      <div>
        <p className="text-sm text-muted-foreground">{pedido.subsegmento.segmento.nome}</p>
        <p className="text-xl font-semibold">{pedido.subsegmento.nome}</p>
        <p className="mt-1 inline-flex rounded-full bg-muted px-2 py-0.5 text-sm font-medium">
          {STATUS_LABEL[pedido.status]}
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Local</dt>
          <dd>
            {pedido.bairro}, {pedido.cidade.nome}/{pedido.cidade.uf}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Prazo desejado</dt>
          <dd>{PRAZO_LABEL[pedido.prazo]}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Pedido em</dt>
          <dd>{pedido.createdAt.toLocaleDateString("pt-BR")}</dd>
        </div>
      </dl>
      <div>
        <p className="text-sm text-muted-foreground">Descrição</p>
        <p className="whitespace-pre-wrap break-words">{pedido.descricao}</p>
      </div>
      {pedido.respostas.length > 0 ? (
        <dl className="grid gap-2">
          {pedido.respostas.map((r) => (
            <div key={r.pergunta.texto}>
              <dt className="text-sm text-muted-foreground">{r.pergunta.texto}</dt>
              <dd className="break-words">{formatAnswer(r.pergunta.tipo, r.valor)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <FotoGrade
        titulo="Fotos"
        fotos={pedido.fotos.filter((f) => f.etapa === "pedido")}
        vazio="Sem fotos."
      />
      {pedido.fotos.some((f) => f.etapa === "conclusao") ? (
        <FotoGrade
          titulo="Fotos do serviço feito"
          fotos={pedido.fotos.filter((f) => f.etapa === "conclusao")}
          vazio=""
        />
      ) : null}
    </div>
  );
}

function FotoGrade({
  titulo,
  fotos,
  vazio,
}: {
  titulo: string;
  fotos: { id: number }[];
  vazio: string;
}) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">{titulo}</p>
      {fotos.length === 0 ? (
        <p className="text-sm">{vazio}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {fotos.map((f, i) => (
            <li key={f.id}>
              <a href={`/api/fotos/${f.id}`} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/fotos/${f.id}`}
                  alt={`${titulo} ${i + 1}`}
                  loading="lazy"
                  className="aspect-square w-full rounded-md border object-cover"
                  data-testid="foto-pedido"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const pedidoResumoSelect = {
  id: true,
  status: true,
  createdAt: true,
  bairro: true,
  descricao: true,
  prazo: true,
  cidade: { select: { nome: true, uf: true } },
  subsegmento: { select: { nome: true, segmento: { select: { nome: true } } } },
  respostas: {
    orderBy: { pergunta: { ordem: "asc" } },
    select: { valor: true, pergunta: { select: { texto: true, tipo: true } } },
  },
  fotos: { orderBy: { id: "asc" }, select: { id: true, etapa: true } },
} as const;
