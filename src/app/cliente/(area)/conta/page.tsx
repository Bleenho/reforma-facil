import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { LogoutButton } from "@/components/logout-button";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/br";
import { requireCliente } from "@/server/clientes/clientes";

export const metadata: Metadata = { title: "Minha conta | Reforma Rápida Brasil" };

export default async function ClienteContaPage() {
  const cliente = await requireCliente("/cliente/conta");
  return (
    <>
      <PageHeader title="Minha conta" />
      <dl className="mb-6 grid gap-3">
        <div>
          <dt className="text-sm text-muted-foreground">Nome</dt>
          <dd className="text-lg">{cliente.perfil.nome}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Telefone</dt>
          <dd className="text-lg">{formatPhone(cliente.perfil.telefone)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">E-mail</dt>
          <dd className="text-lg break-all">{cliente.email}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Button asChild className="h-11">
          <Link href="/cliente/cadastro?next=/cliente/conta">Alterar nome ou telefone</Link>
        </Button>
        <LogoutButton className="h-11" />
      </div>
    </>
  );
}
