import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { MessageSquareOff } from "lucide-react";
import Link from "next/link";
import { moderarAction } from "@/app/avaliacao-actions";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { Stars } from "@/components/avaliacao/stars";
import { TextField } from "@/components/fields";
import { formatDate, formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { requireRole } from "@/server/auth/session";
import { listarParaModeracao } from "@/server/avaliacoes/avaliacoes";

export const metadata: Metadata = { title: "Comentários | Donos | Reforma Rápida Brasil" };

const FILTROS = [
  ["todas", "Todos"],
  ["visiveis", "Visíveis"],
  ["ocultas", "Ocultos"],
] as const;

export default async function ComentariosPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string; prestador?: string }>;
}) {
  await requireRole("dono");
  const sp = await searchParams;
  const filtro =
    (["todas", "visiveis", "ocultas"] as const).find((f) => f === sp.filtro) ?? "todas";
  const prestadorId = Number(sp.prestador) || undefined;
  const avaliacoes = await listarParaModeracao(filtro, prestadorId);
  return (
    <>
      <PageHeader
        title="Comentários"
        description="Todos os comentários dos clientes. Oculte os ofensivos (com motivo); dá para reexibir depois."
      />
      <nav aria-label="Filtro" className="mb-4 flex flex-wrap gap-2">
        {FILTROS.map(([value, label]) => (
          <Link
            key={value}
            href={`/donos/comentarios?filtro=${value}${prestadorId ? `&prestador=${prestadorId}` : ""}`}
            aria-current={filtro === value ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              filtro === value && "bg-primary text-primary-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {avaliacoes.length === 0 ? (
        <EmptyState icon={MessageSquareOff} title="Nenhum comentário." />
      ) : null}
      <ul className="grid gap-3">
        {avaliacoes.map((a) => (
          <li
            key={a.id}
            className={cn("grid gap-2 panel", !a.visivel && "bg-muted/50")}
            data-testid="comentario-moderacao"
          >
            <p className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Stars value={a.nota} /> {a.visivel ? "Visível" : "Oculto"}
              </span>
              <Link
                href={`/donos/pedidos/${a.negocio.pedidoId}`}
                className="text-sm underline underline-offset-4"
              >
                Pedido #{a.negocio.pedidoId}
              </Link>
            </p>
            {a.comentario ? (
              <p className="whitespace-pre-wrap break-words">{a.comentario}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Sem comentário.</p>
            )}
            <p className="text-xs text-muted-foreground">
              {a.cliente.name} sobre{" "}
              <Link href={`/donos/prestadores/${a.prestador.id}`} className="underline">
                {a.prestador.user.name}
              </Link>{" "}
              · {formatDate(a.createdAt)}
            </p>
            {a.resposta ? (
              <p className="rounded-xl bg-muted/60 p-2 text-sm">Resposta: {a.resposta.texto}</p>
            ) : null}
            {a.moderacoes.length > 0 ? (
              <ul className="text-xs text-muted-foreground">
                {a.moderacoes.map((m, i) => (
                  <li key={i}>
                    {m.acao === "ocultar" ? "Ocultado" : "Reexibido"} por {m.dono.name} em{" "}
                    {formatDateTime(m.createdAt)}: {m.motivo}
                  </li>
                ))}
              </ul>
            ) : null}
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
                {a.visivel ? "Ocultar" : "Reexibir"}
              </summary>
              <ActionForm
                action={moderarAction}
                submitLabel={a.visivel ? "Ocultar comentário" : "Reexibir comentário"}
                buttonVariant={a.visivel ? "destructive" : "default"}
                className="mt-2"
              >
                <input type="hidden" name="avaliacaoId" value={a.id} />
                <input type="hidden" name="acao" value={a.visivel ? "ocultar" : "reexibir"} />
                <TextField
                  name="motivo"
                  label="Motivo (obrigatório)"
                  required
                  maxLength={300}
                  id={`motivo-${a.id}`}
                />
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
