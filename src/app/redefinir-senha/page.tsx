import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { FormMessage } from "@/components/form-message";
import { findValidResetToken, INVALID_LINK_ERROR } from "@/server/auth/password-reset";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Criar nova senha | Reforma Rápida Brasil" };

export default async function RedefinirSenhaPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw.slice(0, 200) : "";
  const valid = token ? await findValidResetToken(token) : null;

  return (
    <AuthCard title="Criar nova senha">
      {valid ? (
        <ResetForm token={token} />
      ) : (
        <div className="grid gap-4">
          <FormMessage error={INVALID_LINK_ERROR} />
          <Link href="/esqueci-senha" className="text-center text-sm underline underline-offset-4">
            Pedir um novo link
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
