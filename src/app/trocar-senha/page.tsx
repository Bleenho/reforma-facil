import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { requireRole } from "@/server/auth/session";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Trocar senha | De Forma Rápida" };

export default async function TrocarSenhaPage() {
  const user = await requireRole(["dono", "prestador", "cliente"], {
    allowPendingPasswordChange: true,
  });
  return (
    <AuthCard
      title="Trocar senha"
      description={
        user.mustChangePassword
          ? "É seu primeiro acesso. Crie uma senha só sua para continuar."
          : "Escolha uma nova senha."
      }
    >
      <ChangePasswordForm />
    </AuthCard>
  );
}
