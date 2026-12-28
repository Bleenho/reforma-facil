import { AppShell } from "@/components/app-shell";
import { ConfirmarEmailBanner } from "@/components/confirmar-email-banner";
import { precisaConfirmarEmail } from "@/server/auth/email-confirmation";
import { requireCliente } from "@/server/clientes/clientes";

export default async function ClienteLayout({ children }: { children: React.ReactNode }) {
  const cliente = await requireCliente();
  const confirmar = await precisaConfirmarEmail(cliente.id);
  return (
    <AppShell role="cliente">
      {confirmar ? <ConfirmarEmailBanner email={cliente.email} /> : null}
      {children}
    </AppShell>
  );
}
