import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { FormMessage } from "@/components/form-message";
import {
  findValidConfirmationToken,
  INVALID_CONFIRMATION_ERROR,
} from "@/server/auth/email-confirmation";
import { ConfirmarForm } from "./confirmar-form";

export const metadata: Metadata = { title: "Confirmar e-mail | De Forma Rápida" };

export default async function ConfirmarEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw.slice(0, 200) : "";
  const valid = token ? await findValidConfirmationToken(token) : null;

  return (
    <AuthCard title="Confirmar e-mail">
      {valid ? (
        <ConfirmarForm token={token} />
      ) : (
        <div className="grid gap-4">
          <FormMessage error={INVALID_CONFIRMATION_ERROR} />
          <Link href="/cliente" className="text-center text-sm underline underline-offset-4">
            Ir para o app
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
