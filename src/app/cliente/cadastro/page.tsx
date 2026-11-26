import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/auth-card";
import { TextField } from "@/components/fields";
import { formatPhone } from "@/lib/br";
import { safeClientNext } from "@/server/auth/client-login";
import { requireRole } from "@/server/auth/session";
import { getClientePerfil } from "@/server/clientes/clientes";
import { saveProfileAction } from "./actions";

export const metadata: Metadata = { title: "Seu cadastro | Reforma Rápida Brasil" };

export default async function ClienteCadastroPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await requireRole("cliente");
  const next = safeClientNext((await searchParams).next);
  const perfil = await getClientePerfil(user.id);
  return (
    <AuthCard
      title={perfil ? "Seus dados" : "Falta pouco"}
      description={`Você entrou como ${user.email}. Seu nome e telefone só aparecem para o prestador que pegar o seu pedido.`}
    >
      <ActionForm
        action={saveProfileAction}
        submitLabel="Continuar"
        buttonClassName="h-12 text-base"
      >
        <input type="hidden" name="next" value={next} />
        <TextField
          name="nome"
          label="Seu nome"
          required
          maxLength={120}
          autoComplete="name"
          defaultValue={perfil?.nome ?? (user.name && !user.name.includes("@") ? user.name : "")}
        />
        <TextField
          name="telefone"
          label="Telefone / WhatsApp"
          type="tel"
          inputMode="tel"
          required
          maxLength={20}
          autoComplete="tel"
          placeholder="(11) 98765-4321"
          defaultValue={perfil ? formatPhone(perfil.telefone) : undefined}
        />
      </ActionForm>
    </AuthCard>
  );
}
