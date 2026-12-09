import { UserPen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { LogoutButton } from "@/components/logout-button";
import { ProfileCard } from "@/components/profile-card";
import { NotificacoesCard } from "@/components/pwa/app-setup";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/br";
import { getPushPublicKey } from "@/lib/push";
import { requireCliente } from "@/server/clientes/clientes";

export const metadata: Metadata = { title: "Minha conta | De Forma Rápida" };

export default async function ClienteContaPage() {
  const cliente = await requireCliente("/cliente/conta");
  return (
    <>
      <PageHeader title="Minha conta" />
      <ProfileCard
        nome={cliente.perfil.nome}
        rows={[
          { label: "Nome", value: cliente.perfil.nome },
          { label: "Telefone", value: formatPhone(cliente.perfil.telefone) },
          { label: "E-mail", value: cliente.email },
        ]}
      >
        <Button asChild className="h-11">
          <Link href="/cliente/cadastro?next=/cliente/conta">
            <UserPen aria-hidden />
            Alterar nome ou telefone
          </Link>
        </Button>
        <LogoutButton className="h-11" />
      </ProfileCard>
      <NotificacoesCard publicKey={getPushPublicKey()} userId={cliente.id} />
    </>
  );
}
