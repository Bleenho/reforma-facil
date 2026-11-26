import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { getSessionUser, homeFor } from "@/server/auth/session";

export const metadata: Metadata = { title: "Acesso negado | Reforma Rápida Brasil" };

export default async function AcessoNegadoPage() {
  const user = await getSessionUser();
  return (
    <AuthCard title="Acesso negado" description="Esta página não faz parte do seu acesso.">
      <Button asChild className="h-11 w-full text-base">
        <Link href={user ? homeFor(user) : "/"}>Voltar para o início</Link>
      </Button>
    </AuthCard>
  );
}
