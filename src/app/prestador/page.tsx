import { Bell, ClipboardList, Inbox } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { AppSetupCard } from "@/components/pwa/app-setup";
import { StatCard } from "@/components/stat-card";
import { getPushPublicKey } from "@/lib/push";
import { requireRole } from "@/server/auth/session";
import { countUnread } from "@/server/avisos/avisos";
import { filaDoPrestador, meusPedidosDoPrestador } from "@/server/pedidos/consultas";
import { EM_ANDAMENTO } from "@/server/pedidos/status";

export const metadata: Metadata = { title: "Início | De Forma Rápida" };

export default async function PrestadorPage() {
  const user = await requireRole("prestador");
  const [fila, meus, avisos] = await Promise.all([
    filaDoPrestador(user),
    meusPedidosDoPrestador(user),
    countUnread(user.id),
  ]);
  const emAndamento = (meus ?? []).filter((p) => EM_ANDAMENTO.includes(p.status)).length;
  return (
    <>
      <PageHeader title={`Olá, ${user.name}`} description="Área do prestador." />
      <AppSetupCard publicKey={getPushPublicKey()} userId={user.id} />
      <ul className="grid gap-3 sm:grid-cols-3">
        <li>
          <StatCard
            icon={Inbox}
            href="/prestador/fila"
            label="Pedidos abertos"
            value={fila?.total ?? 0}
          />
        </li>
        <li>
          <StatCard
            icon={ClipboardList}
            href="/prestador/meus-pedidos"
            label="Meus pedidos em andamento"
            value={emAndamento}
            tone="var(--warning)"
          />
        </li>
        <li>
          <StatCard
            icon={Bell}
            href="/prestador/avisos"
            label="Avisos novos"
            value={avisos}
            tone="var(--info)"
          />
        </li>
      </ul>
    </>
  );
}
