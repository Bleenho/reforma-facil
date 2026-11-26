import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { requireRole } from "@/server/auth/session";
import { listActiveCatalog } from "@/server/catalog/catalog";
import { createPrestadorAction } from "../actions";
import { PrestadorFields } from "../prestador-fields";

export const metadata: Metadata = { title: "Novo prestador | Donos | Reforma Rápida Brasil" };

export default async function NovoPrestadorPage() {
  await requireRole("dono");
  const catalog = await listActiveCatalog();
  return (
    <>
      <Link
        href="/donos/prestadores"
        className="mb-3 inline-block text-sm underline underline-offset-4"
      >
        ← Voltar para prestadores
      </Link>
      <PageHeader
        title="Novo prestador"
        description="Depois de salvar, adicione as cidades e gere o convite para ele criar a senha."
      />
      <ActionForm
        action={createPrestadorAction}
        submitLabel="Cadastrar prestador"
        className="max-w-xl"
      >
        <PrestadorFields catalog={catalog} />
      </ActionForm>
    </>
  );
}
