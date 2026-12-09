"use client";

import { logoutAction } from "@/app/sair/actions";
import { Button } from "@/components/ui/button";

/** Inscrição de notificações deste aparelho, se houver (sem travar o "Sair"). */
async function inscricaoDoAparelho(): Promise<PushSubscription | null> {
  try {
    if (!("serviceWorker" in navigator)) return null;
    const reg = await navigator.serviceWorker.getRegistration("/");
    return (await reg?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

export function LogoutButton({ className }: { className?: string }) {
  // Ao sair, este aparelho para de receber as notificações desta pessoa
  // (celular emprestado, da empresa ou perdido não mostra mais os avisos).
  async function sair(formData: FormData) {
    const sub = await inscricaoDoAparelho();
    if (sub) {
      formData.set("pushEndpoint", sub.endpoint);
      await sub.unsubscribe().catch(() => false);
    }
    await logoutAction(formData);
  }
  return (
    <form action={sair}>
      <Button type="submit" variant="outline" className={className}>
        Sair
      </Button>
    </form>
  );
}
