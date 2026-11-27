import { MessageCircle } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import { AppMenu } from "@/components/menu/app-menu";
import { BottomBar } from "@/components/menu/bottom-bar";
import { AVISOS_HREF, getBottomItems, getMenuItems, type MenuRole } from "@/components/menu/config";
import { suporteWhatsappUrl } from "@/lib/suporte";
import { countUnread } from "@/server/avisos/avisos";
import { getSessionUser } from "@/server/auth/session";

const TITLES: Record<MenuRole, string> = {
  dono: "Área dos donos",
  prestador: "Área do prestador",
  cliente: "Minha área",
};

/** Moldura das áreas logadas: menu do perfil (com avisos não lidos) + conteúdo. */
export async function AppShell({ role, children }: { role: MenuRole; children: React.ReactNode }) {
  const user = await getSessionUser();
  const unread = user ? await countUnread(user.id) : 0;
  const suporte = role === "dono" ? null : suporteWhatsappUrl();
  const items = getMenuItems(role).map((item) =>
    item.icon === "avisos" && unread > 0 ? { ...item, label: `${item.label} (${unread})` } : item,
  );
  const avisosHref = AVISOS_HREF[role];
  return (
    <div className="min-h-dvh md:flex">
      <AppMenu
        items={items}
        title={TITLES[role]}
        avisos={avisosHref ? { href: avisosHref, unread } : null}
        footer={
          <>
            {suporte ? (
              <a
                href={suporte}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold hover:bg-accent"
              >
                <MessageCircle className="size-4" aria-hidden />
                Falar com o suporte
              </a>
            ) : null}
            <LogoutButton className="h-11 w-full" />
          </>
        }
      />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-bottom-bar md:px-10 md:pt-10 md:pb-12">
        {children}
      </main>
      <BottomBar items={getBottomItems(role, suporte)} />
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold md:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
