import { CalendarClock, CalendarDays, FileText, ImageIcon, MapPin } from "lucide-react";
import { PedidoStatusBadge } from "@/components/pedido-status";
import { SegmentIcon } from "@/components/segment-icon";
import { PRAZO_LABEL } from "@/server/pedidos/labels";
import type { PrazoDesejado, StatusPedido } from "@/generated/prisma/enums";

export type PedidoResumoData = {
  id: number;
  status: StatusPedido;
  createdAt: Date;
  bairro: string;
  descricao: string;
  prazo: PrazoDesejado;
  cidade: { nome: string; uf: string };
  subsegmento: { nome: string; segmento: { nome: string; slug?: string } };
  respostas: { valor: string; pergunta: { texto: string; tipo: string } }[];
  fotos: { id: number; etapa: "pedido" | "conclusao" | "etapa" }[];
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
      <div className="flex items-start gap-4">
        <SegmentIcon slug={pedido.subsegmento.segmento.slug} size="lg" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">
            {pedido.subsegmento.segmento.nome}
          </p>
          <p className="font-display text-2xl leading-tight font-extrabold">
            {pedido.subsegmento.nome}
          </p>
          <PedidoStatusBadge status={pedido.status} className="mt-2 text-sm" />
        </div>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Info icon={MapPin} label="Local">
          {pedido.bairro}, {pedido.cidade.nome}/{pedido.cidade.uf}
        </Info>
        <Info icon={CalendarClock} label="Prazo desejado">
          {PRAZO_LABEL[pedido.prazo]}
        </Info>
        <Info icon={CalendarDays} label="Pedido em">
          {pedido.createdAt.toLocaleDateString("pt-BR")}
        </Info>
      </dl>
      <div className="panel">
        <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <FileText className="size-4" aria-hidden />
          Descrição
        </p>
        <p className="whitespace-pre-wrap break-words">{pedido.descricao}</p>
        {pedido.respostas.length > 0 ? (
          <dl className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2">
            {pedido.respostas.map((r) => (
              <div key={r.pergunta.texto}>
                <dt className="text-sm text-muted-foreground">{r.pergunta.texto}</dt>
                <dd className="font-medium break-words">
                  {formatAnswer(r.pergunta.tipo, r.valor)}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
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

function Info({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-card px-3 py-2.5">
      <Icon className="mt-0.5 size-4.5 shrink-0 text-brand" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-medium break-words">{children}</dd>
      </div>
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
      <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <ImageIcon className="size-4" aria-hidden />
        {titulo}
      </p>
      {fotos.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vazio}</p>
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
                  className="aspect-square w-full rounded-xl border object-cover transition-opacity hover:opacity-90"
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
  subsegmento: { select: { nome: true, segmento: { select: { nome: true, slug: true } } } },
  respostas: {
    orderBy: { pergunta: { ordem: "asc" } },
    select: { valor: true, pergunta: { select: { texto: true, tipo: true } } },
  },
  fotos: { orderBy: { id: "asc" }, select: { id: true, etapa: true } },
} as const;
