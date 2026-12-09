"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { cancelarPushAction, inscreverPushAction, testarPushAction } from "@/app/push-actions";
import { canPromptInstall, onInstallPromptChange, promptInstall } from "./install-prompt";
import { base64UrlToBytes, detectPlatform, resumoAparelho, type Plataforma } from "./platform";

/**
 * - indisponivel: o servidor não tem as chaves (notificações desligadas);
 * - sem_suporte: este navegador não recebe notificações;
 * - instalar_antes: iPhone/iPad no Safari, só recebe com o app instalado;
 * - bloqueadas: a pessoa negou; só nas configurações do navegador;
 * - desativadas / ativadas: neste aparelho.
 */
export type EstadoNotificacao =
  | "carregando"
  | "indisponivel"
  | "sem_suporte"
  | "instalar_antes"
  | "bloqueadas"
  | "desativadas"
  | "ativadas";

export type AppSetup = {
  pronto: boolean;
  plataforma: Plataforma;
  instalado: boolean;
  podeInstalar: boolean;
  notificacao: EstadoNotificacao;
  ocupado: boolean;
  erro: string | null;
  instalar: () => Promise<void>;
  ativar: () => Promise<void>;
  desativar: () => Promise<void>;
  testar: () => Promise<{ ok: boolean; mensagem: string }>;
};

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Espera o service worker ficar pronto (ou desiste depois de alguns segundos). */
async function swRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000));
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

function dadosDaInscricao(sub: PushSubscription) {
  const json = sub.toJSON();
  return {
    endpoint: sub.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
    aparelho: resumoAparelho(navigator.userAgent, navigator.maxTouchPoints),
  };
}

/** Lê o estado das notificações neste aparelho (e reconfere a inscrição com o servidor). */
async function lerNotificacao(
  publicKey: string | null,
  userId: string,
): Promise<EstadoNotificacao> {
  if (!publicKey) return "indisponivel";
  if (!pushSupported()) {
    const ios = detectPlatform(navigator.userAgent, navigator.maxTouchPoints) === "ios";
    return ios && !isStandalone() ? "instalar_antes" : "sem_suporte";
  }
  if (Notification.permission === "denied") return "bloqueadas";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted") return "desativadas";
  // Garante que o servidor manda para quem está logado agora neste aparelho.
  const chave = chaveConferida(userId, sub.endpoint);
  if (!sessionStorage.getItem(chave)) {
    const r = await inscreverPushAction(dadosDaInscricao(sub));
    if (r.ok) sessionStorage.setItem(chave, "1");
  }
  return "ativadas";
}

const chaveConferida = (userId: string, endpoint: string) =>
  `dfr-push-ok:${userId}:${endpoint.slice(-24)}`;

// Fatos do navegador (tipo de aparelho, app instalado, "pode instalar"), lidos sem efeito.
function subscribeBrowser(onChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onChange);
  const off = onInstallPromptChange(onChange);
  return () => {
    media.removeEventListener("change", onChange);
    off();
  };
}
const browserSnapshot = () =>
  [
    detectPlatform(navigator.userAgent, navigator.maxTouchPoints),
    isStandalone() ? "1" : "0",
    canPromptInstall() ? "1" : "0",
  ].join("|");
const serverSnapshot = () => "ssr";

/**
 * Estado do aparelho para instalar o app e ativar as notificações.
 * `userId` só serve para lembrar, nesta aba, que a inscrição já foi conferida
 * com o servidor (quando outra pessoa entra no mesmo aparelho, confere de novo).
 */
export function useAppSetup(publicKey: string | null, userId: string): AppSetup {
  const snapshot = useSyncExternalStore(subscribeBrowser, browserSnapshot, serverSnapshot);
  const [plat, standalone, prompt] = snapshot.split("|");
  const plataforma: Plataforma = plat === "ios" || plat === "android" ? plat : "desktop";
  const [instaladoAgora, setInstaladoAgora] = useState(false);
  const instalado = standalone === "1" || instaladoAgora;
  const podeInstalar = prompt === "1";
  const [notificacao, setNotificacao] = useState<EstadoNotificacao>("carregando");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pronto = snapshot !== "ssr" && notificacao !== "carregando";

  useEffect(() => {
    let vivo = true;
    lerNotificacao(publicKey, userId)
      .catch((): EstadoNotificacao => "sem_suporte")
      .then((estado) => vivo && setNotificacao(estado));
    return () => {
      vivo = false;
    };
  }, [publicKey, userId, standalone]);

  const instalar = useCallback(async () => {
    setErro(null);
    const aceitou = await promptInstall();
    if (aceitou) setInstaladoAgora(true);
  }, []);

  const ativar = useCallback(async () => {
    if (!publicKey) return;
    setErro(null);
    setOcupado(true);
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setNotificacao(permissao === "denied" ? "bloqueadas" : "desativadas");
        return;
      }
      const reg = await swRegistration();
      if (!reg) throw new Error("sw");
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToBytes(publicKey),
        }));
      const r = await inscreverPushAction(dadosDaInscricao(sub));
      if (!r.ok) {
        setErro(r.error);
        return;
      }
      sessionStorage.setItem(chaveConferida(userId, sub.endpoint), "1");
      setNotificacao("ativadas");
    } catch {
      setErro("Não foi possível ativar neste aparelho. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }, [publicKey, userId]);

  const desativar = useCallback(async () => {
    setErro(null);
    setOcupado(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await cancelarPushAction({ endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setNotificacao("desativadas");
    } catch {
      setErro("Não foi possível desativar. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }, []);

  const testar = useCallback(async () => {
    setErro(null);
    setOcupado(true);
    try {
      const r = await testarPushAction();
      if (!r.ok) return { ok: false, mensagem: r.error };
      const n = r.data.aparelhos;
      return {
        ok: true,
        mensagem: `Enviamos para ${n} aparelho${n > 1 ? "s" : ""}. Chegou? Se não chegou, confira se o celular não está no modo "Não perturbe".`,
      };
    } catch {
      return { ok: false, mensagem: "Não foi possível enviar agora. Tente de novo." };
    } finally {
      setOcupado(false);
    }
  }, []);

  return {
    pronto,
    plataforma,
    instalado,
    podeInstalar,
    notificacao,
    ocupado,
    erro,
    instalar,
    ativar,
    desativar,
    testar,
  };
}
