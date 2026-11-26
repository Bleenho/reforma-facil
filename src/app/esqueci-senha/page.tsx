import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Esqueci a senha | Reforma Rápida Brasil" };

export default function EsqueciSenhaPage() {
  return (
    <AuthCard
      title="Esqueci a senha"
      description="Informe seu e-mail. Se ele tiver cadastro, enviamos um link para criar uma nova senha."
    >
      <ForgotForm />
    </AuthCard>
  );
}
