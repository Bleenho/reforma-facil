import { KeyRound, UserPen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { LogoutButton } from "@/components/logout-button";
import { ProfileCard } from "@/components/profile-card";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/br";
import { CriarSenhaForm } from "./criar-senha-form";
import { FormMessage } from "@/components/form-message";
import { clienteTemSenha } from "@/server/auth/change-password";
import { requireCliente } from "@/server/clientes/clientes";

export const metadata: Metadata = { title: "Minha conta | De Forma Rápida" };

export default async function ClienteContaPage({
  searchParams,
}: {
  searchParams: Promise<{ senha?: string }>;
}) {
  const cliente = await requireCliente("/cliente/conta");
  const temSenha = await clienteTemSenha(cliente.id);
  const criada = (await searchParams).senha === "criada";
  return (
    <>
      <PageHeader title="Minha conta" />
      {criada ? (
        <FormMessage success="Senha criada. Agora você também pode entrar com ela." />
      ) : null}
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
        {temSenha ? (
          <Button asChild variant="outline" className="h-11">
            <Link href="/trocar-senha">
              <KeyRound aria-hidden />
              Trocar senha
            </Link>
          </Button>
        ) : null}
        <LogoutButton className="h-11" />
      </ProfileCard>
      {temSenha ? null : (
        <section className="panel mt-4 grid gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Criar uma senha</h2>
            <p className="text-sm text-muted-foreground">
              Opcional. Com senha você entra só com e-mail e senha, sem esperar o link.
            </p>
          </div>
          <CriarSenhaForm />
        </section>
      )}
    </>
  );
}
