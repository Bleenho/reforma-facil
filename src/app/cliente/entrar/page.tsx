import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { FormMessage } from "@/components/form-message";
import { getServerEnv } from "@/lib/env";
import { safeClientNext } from "@/server/auth/client-login";
import { getSessionUser, homeFor } from "@/server/auth/session";
import { ClientLoginForm } from "./client-login-form";

export const metadata: Metadata = { title: "Entrar | De Forma Rápida" };

const ERRORS: Record<string, string> = {
  link: "Este link não vale mais (já foi usado ou venceu). Peça um novo abaixo.",
  google:
    "Não deu para entrar com essa conta Google. Se você já criou conta com e-mail e senha, entre com a senha ou com o link por e-mail.",
};

export default async function ClienteEntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; erro?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeClientNext(params.next);
  const user = await getSessionUser();
  if (user?.role === "cliente") redirect(next);
  if (user) redirect(homeFor(user));

  const env = getServerEnv();
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const errorKey = params.erro ?? (params.error ? "link" : undefined);

  return (
    <AuthCard
      title="Entrar para pedir orçamento"
      description="Entre com e-mail e senha, com sua conta Google ou receba um link no seu e-mail."
    >
      <div className="grid gap-4">
        {errorKey && ERRORS[errorKey] ? <FormMessage error={ERRORS[errorKey]} /> : null}
        <ClientLoginForm next={next} googleEnabled={googleEnabled} />
        <p className="text-center text-sm text-muted-foreground">
          É prestador ou dono?{" "}
          <Link href="/entrar" className="underline underline-offset-4">
            Entre por aqui
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}
