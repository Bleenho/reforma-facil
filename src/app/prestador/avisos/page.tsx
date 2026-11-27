import type { Metadata } from "next";
import { AvisosPage } from "@/components/avisos-page";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Avisos | De Forma Rápida" };

export default async function PrestadorAvisosPage() {
  const user = await requireRole("prestador");
  return <AvisosPage userId={user.id} />;
}
