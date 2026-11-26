import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { FormMessage } from "@/components/form-message";
import { findValidInvite, INVALID_INVITE } from "@/server/prestadores/convites";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Convite | Reforma Rápida Brasil", robots: "noindex" };

export default async function ConvitePage({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.slice(0, 200);
  const invite = await findValidInvite(token);
  if (!invite) {
    return (
      <AuthCard title="Convite">
        <FormMessage error={INVALID_INVITE} />
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title={`Bem-vindo, ${invite.name}`}
      description={`Crie sua senha. Depois você entra com o e-mail ${invite.email} e essa senha.`}
    >
      <AcceptForm token={token} />
    </AuthCard>
  );
}
