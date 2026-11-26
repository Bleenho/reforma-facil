import { AppShell } from "@/components/app-shell";
import { requireCliente } from "@/server/clientes/clientes";

export default async function ClienteLayout({ children }: { children: React.ReactNode }) {
  await requireCliente();
  return <AppShell role="cliente">{children}</AppShell>;
}
