import { Bell, BellOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { marcarAvisosLidosAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { listAvisos } from "@/server/avisos/avisos";
import { cn } from "@/lib/utils";

/** Lista de avisos do usuário logado (só os dele). */
export async function AvisosPage({ userId }: { userId: string }) {
  const avisos = await listAvisos(userId);
  const unread = avisos.filter((a) => !a.lidaEm).length;
  return (
    <>
      <PageHeader
        title="Avisos"
        description={unread > 0 ? `${unread} não lido(s).` : "Tudo lido."}
        action={
          unread > 0 ? (
            <ActionForm
              action={marcarAvisosLidosAction}
              submitLabel="Marcar todos como lidos"
              buttonVariant="outline"
            >
              <input type="hidden" name="avisoId" value="0" />
            </ActionForm>
          ) : null
        }
      />
      {avisos.length === 0 ? <EmptyState icon={BellOff} title="Nenhum aviso ainda." /> : null}
      <ul className="grid gap-2">
        {avisos.map((a) => (
          <li
            key={a.id}
            data-testid="aviso"
            className={cn(
              "flex items-start gap-3 rounded-2xl border bg-card p-3.5",
              !a.lidaEm && "border-primary/50 bg-primary/5",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
                a.lidaEm ? "bg-muted text-muted-foreground" : "bg-primary/15 text-brand",
              )}
              aria-hidden
            >
              <Bell className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <Link href={a.link} className="font-medium underline-offset-4 hover:underline">
                {a.texto}
              </Link>
              <p className="text-xs text-muted-foreground">
                {a.createdAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                {a.lidaEm ? " · lido" : " · novo"}
              </p>
            </div>
            {!a.lidaEm ? (
              <ActionForm
                action={marcarAvisosLidosAction}
                submitLabel="Marcar como lido"
                buttonVariant="ghost"
                buttonClassName="min-h-9"
              >
                <input type="hidden" name="avisoId" value={a.id} />
              </ActionForm>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
