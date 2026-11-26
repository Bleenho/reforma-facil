import type { Metadata } from "next";
import { AccountPage } from "@/components/account-page";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Minha conta | Donos | Reforma Rápida Brasil" };

export default async function DonoContaPage() {
  const user = await requireRole("dono");
  return <AccountPage user={user} />;
}
