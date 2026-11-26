import { LogoutButton } from "@/components/logout-button";
import { AppMenu } from "@/components/menu/app-menu";
import { getMenuItems, type MenuRole } from "@/components/menu/config";
import { countUnread } from "@/server/avisos/avisos";
import { getSessionUser } from "@/server/auth/session";

const TITLES: Record<MenuRole, string> = {
  dono: "Reforma Rápida Brasil · Donos",
  prestador: "Reforma Rápida Brasil",
  cliente: "Reforma Rápida Brasil",
};

/** Moldura das áreas logadas: menu do perfil (com avisos não lidos) + conteúdo. */
export async function AppShell({ role, children }: { role: MenuRole; children: React.ReactNode }) {
  const user = await getSessionUser();
  const unread = user ? await countUnread(user.id) : 0;
  const items = getMenuItems(role).map((item) =>
    item.icon === "avisos" && unread > 0 ? { ...item, label: `${item.label} (${unread})` } : item,
  );
  return (
    <div className="min-h-dvh md:flex">
      <AppMenu
        items={items}
        title={TITLES[role]}
        footer={<LogoutButton className="h-11 w-full" />}
      />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {description ? <p className="mt-1 text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
