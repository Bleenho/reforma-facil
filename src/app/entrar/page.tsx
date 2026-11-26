import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { getSessionUser, homeFor } from "@/server/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar | Reforma Rápida Brasil" };

export default async function EntrarPage() {
  const user = await getSessionUser();
  if (user && user.role !== "cliente") redirect(homeFor(user));
  return (
    <AuthCard title="Entrar" description="Acesso de donos e prestadores, com e-mail e senha.">
      <LoginForm />
    </AuthCard>
  );
}
