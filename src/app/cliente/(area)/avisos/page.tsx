import type { Metadata } from "next";
import { AvisosPage } from "@/components/avisos-page";
import { requireCliente } from "@/server/clientes/clientes";

export const metadata: Metadata = { title: "Avisos | Reforma Rápida Brasil" };

export default async function ClienteAvisosPage() {
  const cliente = await requireCliente("/cliente/avisos");
  return <AvisosPage userId={cliente.id} />;
}
