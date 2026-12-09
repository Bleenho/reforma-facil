import type { Metadata } from "next";
import { AccountPage } from "@/components/account-page";
import { NotificacoesCard } from "@/components/pwa/app-setup";
import { getPushPublicKey } from "@/lib/push";
import { requireRole } from "@/server/auth/session";
import { McpPanel } from "./mcp-panel";

export const metadata: Metadata = { title: "Minha conta | Donos | De Forma Rápida" };

export default async function DonoContaPage() {
  const user = await requireRole("dono");
  return (
    <>
      <AccountPage user={user} />
      <NotificacoesCard publicKey={getPushPublicKey()} userId={user.id} />
      <div className="mt-6">
        <McpPanel userId={user.id} />
      </div>
    </>
  );
}
