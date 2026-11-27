import { ChevronLeft, ChevronRight, MapPin, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PedidoStatusBadge } from "@/components/pedido-status";
import { SegmentIcon } from "@/components/segment-icon";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/server/auth/session";
import { filtrosOptions, listPedidosDonos, parseFiltros } from "@/server/donos/pedidos";
import { STATUS_LABEL } from "@/server/pedidos/labels";

export const metadata: Metadata = { title: "Pedidos | Donos | Reforma Rápida Brasil" };

const selectClass =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export default async function DonosPedidosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole("dono");
  const params = await searchParams;
  const filtros = parseFiltros(params);
  const [lista, options] = await Promise.all([listPedidosDonos(filtros), filtrosOptions()]);
  const raw = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const pageLink = (page: number) => {
    const q = new URLSearchParams();
    for (const k of ["status", "prestador", "cidade", "subsegmento", "de", "ate"])
      if (raw(k)) q.set(k, raw(k));
    q.set("pagina", String(page));
    return `/donos/pedidos?${q.toString()}`;
  };

  return (
    <>
      <PageHeader title="Pedidos" description={`${lista.total} pedido(s) encontrado(s).`} />

      <form
        method="get"
        className="mb-6 grid gap-3 panel sm:grid-cols-2 lg:grid-cols-3"
        aria-label="Filtros"
      >
        <label className="grid gap-1 text-sm">
          Status
          <select name="status" defaultValue={raw("status")} className={selectClass}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Prestador
          <select name="prestador" defaultValue={raw("prestador")} className={selectClass}>
            <option value="">Todos</option>
            <option value="nenhum">Sem prestador</option>
            {options.prestadores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Cidade
          <select name="cidade" defaultValue={raw("cidade")} className={selectClass}>
            <option value="">Todas</option>
            {options.cidades.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}/{c.uf}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Serviço
          <select name="subsegmento" defaultValue={raw("subsegmento")} className={selectClass}>
            <option value="">Todos</option>
            {options.subsegmentos.map((s) => (
              <option key={s.id} value={s.id}>
                {s.segmento.nome} › {s.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          De
          <input type="date" name="de" defaultValue={raw("de")} className={selectClass} />
        </label>
        <label className="grid gap-1 text-sm">
          Até
          <input type="date" name="ate" defaultValue={raw("ate")} className={selectClass} />
        </label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
          <Button type="submit" className="min-h-11">
            Filtrar
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/donos/pedidos">Limpar</Link>
          </Button>
        </div>
      </form>

      {lista.items.length === 0 ? (
        <EmptyState icon={SearchX} title="Nenhum pedido com esses filtros." />
      ) : null}
      <ul className="grid gap-3">
        {lista.items.map((p) => (
          <li key={p.id} data-testid="pedido-dono">
            <Link
              href={`/donos/pedidos/${p.id}`}
              className="panel flex items-center gap-3 transition-colors hover:border-primary/50 hover:bg-accent"
            >
              <SegmentIcon slug={p.subsegmento.segmento.slug} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                  <span>
                    #{p.id} · {p.subsegmento.segmento.nome} › {p.subsegmento.nome}
                  </span>
                  <PedidoStatusBadge status={p.status} />
                </p>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  {p.bairro}, {p.cidade.nome}/{p.cidade.uf} ·{" "}
                  {p.createdAt.toLocaleDateString("pt-BR")} · cliente {p.cliente.name}
                </p>
                <p className="text-sm">
                  {p.prestador ? `Prestador: ${p.prestador.user.name}` : "Ninguém pegou ainda"}
                </p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {lista.pages > 1 ? (
        <nav aria-label="Páginas" className="mt-4 flex items-center justify-between">
          {lista.page > 1 ? (
            <Button asChild variant="outline" className="h-11">
              <Link href={pageLink(lista.page - 1)}>
                <ChevronLeft aria-hidden />
                Anterior
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {lista.page} de {lista.pages}
          </span>
          {lista.page < lista.pages ? (
            <Button asChild variant="outline" className="h-11">
              <Link href={pageLink(lista.page + 1)}>
                Próxima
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
