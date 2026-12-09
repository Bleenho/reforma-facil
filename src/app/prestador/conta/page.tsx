import type { Metadata } from "next";
import { AccountPage } from "@/components/account-page";
import { NotificacoesCard } from "@/components/pwa/app-setup";
import { getPushPublicKey } from "@/lib/push";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Minha conta | De Forma Rápida" };

export default async function PrestadorContaPage() {
  const user = await requireRole("prestador");
  return (
    <>
      <AccountPage user={user} />
      <NotificacoesCard publicKey={getPushPublicKey()} userId={user.id} />
    </>
  );
}
