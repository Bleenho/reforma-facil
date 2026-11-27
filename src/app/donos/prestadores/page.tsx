import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { UserPlus } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { StatusBadge } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/br";
import { requireRole } from "@/server/auth/session";
import { listPrestadores } from "@/server/prestadores/prestadores";

export const metadata: Metadata = { title: "Prestadores | Donos | Reforma Rápida Brasil" };

export default async function PrestadoresPage() {
  await requireRole("dono");
  const prestadores = await listPrestadores();
  return (
    <>
      <PageHeader
        title="Prestadores"
        description="Cadastre os prestadores, escolha os serviços e as cidades de cada um e envie o convite."
        action={
          <Button asChild className="min-h-11">
            <Link href="/donos/prestadores/novo">Novo prestador</Link>
          </Button>
        }
      />
      {prestadores.length === 0 ? (
        <EmptyState icon={UserPlus} title="Nenhum prestador cadastrado ainda." />
      ) : null}
      <ul className="grid gap-3">
        {prestadores.map((p) => (
          <li key={p.id} data-testid="prestador">
            <Link
              href={`/donos/prestadores/${p.id}`}
              className="block panel transition-colors hover:border-primary/50 hover:bg-accent"
            >
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {p.user.name} <StatusBadge active={p.user.active} />
              </p>
              <p className="text-sm text-muted-foreground">
                {formatPhone(p.telefone)} · {p.user.email}
              </p>
              <p className="text-sm text-muted-foreground">
                {p._count.subsegmentos} serviço(s) ·{" "}
                {p.cidades.length > 0
                  ? p.cidades.map((c) => `${c.cidade.nome}/${c.cidade.uf}`).join(", ")
                  : "sem cidade (não vê pedidos)"}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
