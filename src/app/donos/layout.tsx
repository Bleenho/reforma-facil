import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/server/auth/session";

// A checagem do layout monta o menu; cada página e action checa de novo no servidor.
export default async function DonosLayout({ children }: { children: React.ReactNode }) {
  await requireRole("dono");
  return <AppShell role="dono">{children}</AppShell>;
}
