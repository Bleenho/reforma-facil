import type { Metadata } from "next";
import { AccountPage } from "@/components/account-page";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Minha conta | Reforma Rápida Brasil" };

export default async function PrestadorContaPage() {
  const user = await requireRole("prestador");
  return <AccountPage user={user} />;
}
