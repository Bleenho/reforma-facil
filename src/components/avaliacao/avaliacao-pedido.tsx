import { Star } from "lucide-react";
import { avaliarAction, responderAvaliacaoAction } from "@/app/avaliacao-actions";
import { ActionForm } from "@/components/action-form";
import { TextAreaField } from "@/components/fields";
import { formatDate } from "@/lib/dates";
import type { SessionUser } from "@/server/auth/session";
import { avaliacaoDoPedido } from "@/server/avaliacoes/avaliacoes";
import { getNegocio } from "@/server/orcamento/negocio";
import { prestadorIdOf } from "@/server/pedidos/acesso";
import { Stars } from "./stars";

/**
 * Avaliação do serviço no pedido: o cliente avalia depois da conclusão; o
 * prestador do pedido responde uma vez; os donos só leem. Texto puro.
 */
export async function AvaliacaoPedido({
  user,
  pedidoId,
  clienteId,
}: {
  user: SessionUser;
  pedidoId: number;
  clienteId?: string;
}) {
  const negocio = await getNegocio(pedidoId);
  if (!negocio || negocio.situacao !== "concluido") return null;
  const avaliacao = await avaliacaoDoPedido(pedidoId);
  const isCliente = user.role === "cliente" && user.id === clienteId;
  const myPrestadorId = user.role === "prestador" ? await prestadorIdOf(user) : null;
  const isPrestador = myPrestadorId !== null && avaliacao?.prestadorId === myPrestadorId;

  return (
    <section
      id="avaliar"
      aria-labelledby="titulo-avaliacao"
      className="panel"
      data-testid="avaliacao"
    >
      <h2 id="titulo-avaliacao" className="mb-3 text-lg font-bold">
        Avaliação do serviço
      </h2>
      {avaliacao ? (
        <div className="grid gap-2">
          <Stars value={avaliacao.nota} />
          {avaliacao.comentario ? (
            <p className="whitespace-pre-wrap break-words">{avaliacao.comentario}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {formatDate(avaliacao.createdAt)}
            {avaliacao.visivel ? "" : " · oculto pelos donos"}
          </p>
          {avaliacao.resposta ? (
            <div className="rounded-xl bg-muted/60 p-3 text-sm" data-testid="resposta-avaliacao">
              <p className="font-medium">Resposta do prestador</p>
              <p className="whitespace-pre-wrap break-words">{avaliacao.resposta.texto}</p>
            </div>
          ) : isPrestador ? (
            <ActionForm
              action={responderAvaliacaoAction}
              submitLabel="Responder"
              buttonVariant="outline"
            >
              <input type="hidden" name="avaliacaoId" value={avaliacao.id} />
              <input type="hidden" name="pedidoId" value={pedidoId} />
              <TextAreaField
                name="texto"
                label="Sua resposta (uma vez só)"
                required
                maxLength={1000}
                rows={2}
                id={`resposta-${avaliacao.id}`}
              />
            </ActionForm>
          ) : null}
        </div>
      ) : isCliente ? (
        <ActionForm
          action={avaliarAction}
          submitLabel="Enviar avaliação"
          buttonClassName="h-12 text-base"
        >
          <input type="hidden" name="pedidoId" value={pedidoId} />
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Sua nota</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="option-chip gap-2 px-3">
                  <input
                    type="radio"
                    name="nota"
                    value={n}
                    required
                    className="size-5 accent-primary"
                  />
                  <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
                  {n} {n === 1 ? "estrela" : "estrelas"}
                </label>
              ))}
            </div>
          </fieldset>
          <TextAreaField
            name="comentario"
            label="Comentário (opcional)"
            maxLength={1000}
            rows={3}
            id="avaliacao-comentario"
          />
        </ActionForm>
      ) : (
        <p className="text-sm text-muted-foreground">O cliente ainda não avaliou.</p>
      )}
    </section>
  );
}
