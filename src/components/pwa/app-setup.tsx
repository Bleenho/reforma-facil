"use client";

import {
  Bell,
  BellOff,
  Check,
  Download,
  EllipsisVertical,
  Send,
  Share,
  Smartphone,
  SquarePlus,
  X,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type AppSetup, useAppSetup } from "./use-app-setup";

type Props = { publicKey: string | null; userId: string };

const CONVITE_ATE = "dfr-app-convite-ate";
const ESPERA_MS = 7 * 24 * 60 * 60 * 1000;

function Passo({
  numero,
  feito,
  icon: Icon,
  titulo,
  children,
}: {
  numero: number;
  feito: boolean;
  icon: typeof Bell;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
          feito ? "border-success bg-success/15 text-success" : "border-brand/50 text-brand",
        )}
      >
        {feito ? <Check className="size-5" /> : numero}
      </span>
      <div className="grid min-w-0 flex-1 gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <Icon aria-hidden className="size-4 text-muted-foreground" />
          {titulo}
          {feito && <span className="sr-only">(feito)</span>}
        </p>
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

function PassoInstalar({ s }: { s: AppSetup }) {
  let corpo: React.ReactNode;
  if (s.instalado) {
    corpo = <p>Pronto! Você está usando o aplicativo.</p>;
  } else if (s.podeInstalar) {
    corpo = (
      <>
        <p>Fica um ícone na tela do celular, e o app abre direto, sem o navegador.</p>
        <Button className="h-11 w-full sm:w-fit" onClick={s.instalar}>
          <Download aria-hidden />
          Instalar o aplicativo
        </Button>
      </>
    );
  } else if (s.plataforma === "ios") {
    corpo = (
      <ol className="grid gap-1">
        <li>
          1. Toque em <strong className="text-foreground">Compartilhar</strong>{" "}
          <Share aria-label="(ícone de compartilhar)" className="inline size-4 align-text-bottom" />{" "}
          na barra do Safari.
        </li>
        <li>
          2. Escolha <strong className="text-foreground">Adicionar à Tela de Início</strong>{" "}
          <SquarePlus aria-hidden className="inline size-4 align-text-bottom" />.
        </li>
        <li>
          3. Abra o <strong className="text-foreground">De Forma Rápida</strong> pelo ícone novo.
        </li>
      </ol>
    );
  } else if (s.plataforma === "android") {
    corpo = (
      <p>
        Toque no menu do navegador{" "}
        <EllipsisVertical
          aria-label="(três pontinhos)"
          className="inline size-4 align-text-bottom"
        />{" "}
        e escolha <strong className="text-foreground">Instalar app</strong> ou{" "}
        <strong className="text-foreground">Adicionar à tela inicial</strong>.
      </p>
    );
  } else {
    corpo = (
      <p>
        No computador é opcional. No navegador, procure{" "}
        <strong className="text-foreground">Instalar</strong> no menu ou no fim da barra de
        endereço.
      </p>
    );
  }
  return (
    <Passo numero={1} feito={s.instalado} icon={Smartphone} titulo="Instale o aplicativo">
      <div className="grid gap-2">{corpo}</div>
    </Passo>
  );
}

function PassoNotificacoes({ s }: { s: AppSetup }) {
  const ativadas = s.notificacao === "ativadas";
  let corpo: React.ReactNode;
  switch (s.notificacao) {
    case "carregando":
      corpo = <p>Verificando este aparelho...</p>;
      break;
    case "indisponivel":
      corpo = <p>As notificações ainda não estão disponíveis. Os avisos chegam por e-mail.</p>;
      break;
    case "instalar_antes":
      corpo = (
        <p>
          Primeiro instale o app (passo 1). No iPhone, as notificações só chegam pelo app instalado.
          Depois abra pelo ícone e volte aqui.
        </p>
      );
      break;
    case "sem_suporte":
      corpo = (
        <p>
          Este navegador não recebe notificações. Use o Chrome (Android) ou o Safari (iPhone), ou
          instale o app.
        </p>
      );
      break;
    case "bloqueadas":
      corpo = (
        <p>
          As notificações estão bloqueadas neste aparelho. Toque no cadeado ao lado do endereço (ou
          em Configurações do celular → Notificações), permita para o De Forma Rápida e volte aqui.
        </p>
      );
      break;
    case "desativadas":
      corpo = (
        <>
          <p>Receba na hora um aviso de pedido novo, mensagem, visita e orçamento.</p>
          <Button className="h-11 w-full sm:w-fit" onClick={s.ativar} disabled={s.ocupado}>
            <Bell aria-hidden />
            {s.ocupado ? "Ativando..." : "Ativar notificações"}
          </Button>
        </>
      );
      break;
    case "ativadas":
      corpo = <p>Ativadas neste aparelho.</p>;
      break;
  }
  return (
    <Passo numero={2} feito={ativadas} icon={Bell} titulo="Ative as notificações">
      <div className="grid gap-2">
        {corpo}
        {s.erro && (
          <p role="alert" className="text-destructive">
            {s.erro}
          </p>
        )}
      </div>
    </Passo>
  );
}

/** Concluído neste aparelho: instalado e com notificações (ou elas não existem aqui). */
function concluido(s: AppSetup) {
  const notificacaoResolvida =
    s.notificacao === "ativadas" ||
    s.notificacao === "indisponivel" ||
    s.notificacao === "sem_suporte";
  return (s.instalado || s.plataforma === "desktop") && notificacaoResolvida;
}

// "Agora não" fica guardado neste aparelho por 7 dias.
const adiadoListeners = new Set<() => void>();
function subscribeAdiado(fn: () => void) {
  adiadoListeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    adiadoListeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
const adiadoSnapshot = () => Number(localStorage.getItem(CONVITE_ATE) ?? 0) > Date.now();
const adiadoServer = () => true; // no servidor não sabemos: não mostra (sem piscar)

/** Cartão do Início (prestador e cliente): convida a instalar e a ativar as notificações. */
export function AppSetupCard({ publicKey, userId }: Props) {
  const s = useAppSetup(publicKey, userId);
  const adiado = useSyncExternalStore(subscribeAdiado, adiadoSnapshot, adiadoServer);

  if (!s.pronto || adiado || concluido(s)) return null;

  const agoraNao = () => {
    localStorage.setItem(CONVITE_ATE, String(Date.now() + ESPERA_MS));
    adiadoListeners.forEach((fn) => fn());
  };

  return (
    <section
      data-testid="convite-app"
      aria-labelledby="convite-app-titulo"
      className="panel card-tone relative mb-6 grid gap-4"
    >
      <button
        type="button"
        onClick={agoraNao}
        className="absolute top-2 right-2 flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        aria-label="Fechar"
      >
        <X aria-hidden className="size-5" />
      </button>
      <div className="pr-10">
        <h2 id="convite-app-titulo" className="text-lg font-bold">
          Use o De Forma Rápida como aplicativo
        </h2>
        <p className="text-sm text-muted-foreground">
          Dois passos rápidos para não perder nenhum pedido ou mensagem.
        </p>
      </div>
      <ol className="grid gap-4">
        <PassoInstalar s={s} />
        <PassoNotificacoes s={s} />
      </ol>
      <Button variant="ghost" className="h-11 w-full sm:w-fit" onClick={agoraNao}>
        Agora não
      </Button>
    </section>
  );
}

/** "Aplicativo e notificações" em Minha conta: instalar, ativar, desativar e testar. */
export function NotificacoesCard({ publicKey, userId }: Props) {
  const s = useAppSetup(publicKey, userId);
  const [teste, setTeste] = useState<{ ok: boolean; mensagem: string } | null>(null);

  return (
    <section
      data-testid="notificacoes-conta"
      aria-labelledby="notificacoes-titulo"
      className="panel mt-6 grid gap-4"
    >
      <div>
        <h2 id="notificacoes-titulo" className="text-lg font-bold">
          Aplicativo e notificações
        </h2>
        <p className="text-sm text-muted-foreground">
          Vale para este aparelho. Em outro celular ou computador, ative lá também.
        </p>
      </div>
      <ol className="grid gap-4">
        <PassoInstalar s={s} />
        <PassoNotificacoes s={s} />
      </ol>
      {s.notificacao === "ativadas" && (
        <div className="grid gap-3 border-t pt-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="h-11"
              disabled={s.ocupado}
              onClick={async () => setTeste(await s.testar())}
            >
              <Send aria-hidden />
              Enviar notificação de teste
            </Button>
            <Button
              variant="outline"
              className="h-11"
              disabled={s.ocupado}
              onClick={() => {
                setTeste(null);
                void s.desativar();
              }}
            >
              <BellOff aria-hidden />
              Desativar neste aparelho
            </Button>
          </div>
          {teste && (
            <p
              role="status"
              className={cn("text-sm", teste.ok ? "text-success" : "text-destructive")}
            >
              {teste.mensagem}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
