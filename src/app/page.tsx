import {
  BadgeCheck,
  ClipboardPen,
  MessageCircle,
  MessagesSquare,
  ShieldCheck,
  Star,
  ThumbsUp,
} from "lucide-react";
import Link from "next/link";
import { BrandName, Logo, LogoMark, SLOGAN } from "@/components/brand/logo";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { suporteWhatsappUrl } from "@/lib/suporte";
import { listActiveCatalog } from "@/server/catalog/catalog";
import { getSessionUser, homeFor } from "@/server/auth/session";
import { SegmentPicker } from "./segment-picker";

export const dynamic = "force-dynamic";

const PASSOS = [
  {
    icon: ClipboardPen,
    titulo: "Conte o que precisa",
    texto: "Escolha o serviço, responda umas perguntas rápidas e mande fotos, se quiser.",
  },
  {
    icon: MessagesSquare,
    titulo: "Um prestador da sua cidade responde",
    texto: "Vocês conversam pelo app, marcam visita se precisar e você recebe o orçamento.",
  },
  {
    icon: ThumbsUp,
    titulo: "Feche e avalie",
    texto: "Aceite, faça uma contraproposta ou recuse. Depois do serviço, conte como foi.",
  },
];

const CONFIANCA = [
  {
    icon: BadgeCheck,
    titulo: "Grátis e sem compromisso",
    texto: "Pedir orçamento não custa nada.",
  },
  {
    icon: Star,
    titulo: "Prestadores avaliados",
    texto: "Os clientes dão nota a cada serviço concluído.",
  },
  {
    icon: ShieldCheck,
    titulo: "Seus dados protegidos",
    texto: "Seu contato só aparece para o prestador que pegar o pedido e para a nossa equipe.",
  },
];

export default async function Home() {
  let catalog: Awaited<ReturnType<typeof listActiveCatalog>> = [];
  let failed = false;
  try {
    catalog = await listActiveCatalog();
  } catch {
    failed = true;
  }
  const user = await getSessionUser().catch(() => null);
  let suporte: string | null = null;
  try {
    suporte = suporteWhatsappUrl();
  } catch (error) {
    // sem configuração no servidor a home abre sem o link de suporte
    console.error("suporte indisponível na home", error instanceof Error ? error.message : error);
  }
  const primeiroNome = user?.role === "cliente" ? user.name.split(" ")[0] : null;

  return (
    <div className="min-h-dvh">
      <SiteHeader>
        {user ? (
          <Button asChild size="sm" variant="outline" className="h-11 rounded-full px-3 sm:px-4">
            <Link href={homeFor(user)}>
              {user.role === "cliente" ? "Meus pedidos" : "Minha área"}
            </Link>
          </Button>
        ) : (
          <Button asChild size="sm" variant="outline" className="h-11 rounded-full px-3 sm:px-4">
            <Link href="/cliente/entrar">Entrar</Link>
          </Button>
        )}
      </SiteHeader>

      <main>
        <section className="bg-hero">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-10 pb-12 md:grid-cols-[1.1fr_0.9fr] md:pt-16 md:pb-20">
            <div className="grid gap-5">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-brand">
                <BadgeCheck className="size-4" aria-hidden />
                Grátis e sem compromisso
              </span>
              <h1 className="text-4xl leading-[1.05] md:text-6xl">
                <BrandName />
              </h1>
              <p className="font-display text-xl font-semibold text-foreground/90 italic md:text-2xl">
                {SLOGAN}.
              </p>
              <p className="max-w-xl text-lg text-muted-foreground">
                {primeiroNome ? `Olá, ${primeiroNome}! ` : null}
                Peça orçamento de reforma, limpeza, frete e guincho para o seu imóvel. É grátis.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <a href="#servicos">Pedir orçamento grátis</a>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href="#como-funciona">Como funciona</a>
                </Button>
              </div>
            </div>
            <div className="relative hidden justify-center md:flex" aria-hidden>
              <div className="absolute inset-0 m-auto size-72 rounded-full bg-primary/20 blur-3xl" />
              <LogoMark className="relative h-64" priority />
            </div>
          </div>
        </section>

        <section id="servicos" aria-labelledby="titulo-servicos" className="scroll-mt-20">
          <div className="mx-auto grid max-w-6xl gap-5 px-4 py-10 md:py-14">
            <div>
              <h2 id="titulo-servicos" className="text-2xl font-extrabold md:text-3xl">
                O que você precisa hoje?
              </h2>
              <p className="mt-1 text-muted-foreground">Toque no serviço para ver as opções.</p>
            </div>
            {failed ? (
              <p role="alert" className="rounded-xl border border-destructive p-4 text-destructive">
                Não conseguimos carregar os serviços agora. Tente de novo em alguns minutos.
              </p>
            ) : (
              <SegmentPicker
                catalog={catalog.map((s) => ({
                  slug: s.slug,
                  nome: s.nome,
                  descricao: s.descricao,
                  subsegmentos: s.subsegmentos.map((sub) => ({
                    slug: sub.slug,
                    nome: sub.nome,
                    descricao: sub.descricao,
                  })),
                }))}
              />
            )}
          </div>
        </section>

        <section
          id="como-funciona"
          aria-labelledby="titulo-como-funciona"
          className="scroll-mt-20 border-y bg-card/40"
        >
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 md:py-16">
            <h2 id="titulo-como-funciona" className="text-2xl font-extrabold md:text-3xl">
              Como funciona
            </h2>
            <ol className="grid gap-4 md:grid-cols-3">
              {PASSOS.map((p, i) => (
                <li key={p.titulo} className="relative rounded-2xl border bg-card p-5">
                  <span className="absolute top-4 right-5 font-display text-4xl font-extrabold text-primary/20">
                    {i + 1}
                  </span>
                  <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-primary/10 text-brand">
                    <p.icon className="size-6" aria-hidden />
                  </span>
                  <h3 className="text-lg font-bold">{p.titulo}</h3>
                  <p className="mt-1 text-muted-foreground">{p.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-label="Por que usar" className="mx-auto max-w-6xl px-4 py-12">
          <ul className="grid gap-4 md:grid-cols-3">
            {CONFIANCA.map((c) => (
              <li key={c.titulo} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                  <c.icon className="size-6" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold">{c.titulo}</p>
                  <p className="text-sm text-muted-foreground">{c.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-14">
          <div className="card-tone flex flex-col items-start gap-4 rounded-3xl border p-6 md:flex-row md:items-center md:justify-between md:p-10">
            <div>
              <h2 className="text-2xl font-extrabold">Pronto para resolver?</h2>
              <p className="mt-1 text-muted-foreground">
                Em poucos minutos o seu pedido chega a prestadores da sua cidade.
              </p>
            </div>
            <Button asChild size="lg">
              <a href="#servicos">Escolher serviço</a>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
          <Logo size="sm" slogan />
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5 gap-y-2">
            {suporte ? (
              <a
                href={suporte}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-foreground"
              >
                <MessageCircle className="size-4" aria-hidden />
                Suporte pelo WhatsApp
              </a>
            ) : null}
            <Link href="/cliente/entrar" className="hover:text-foreground">
              Entrar como cliente
            </Link>
            <Link href="/entrar" className="hover:text-foreground">
              Sou prestador ou dono
            </Link>
          </nav>
          <p>© {new Date().getFullYear()} De Forma Rápida</p>
        </div>
      </footer>
    </div>
  );
}
