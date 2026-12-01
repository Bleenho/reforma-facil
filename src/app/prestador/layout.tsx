import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/server/auth/session";

export default async function PrestadorLayout({ children }: { children: React.ReactNode }) {
  await requireRole("prestador");
  return <AppShell role="prestador">{children}</AppShell>;
}
