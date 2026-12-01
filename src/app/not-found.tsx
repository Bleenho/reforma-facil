import { SearchX } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-hero px-4 py-10 text-center">
      <Logo href="/" />
      <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-brand">
        <SearchX className="size-7" aria-hidden />
      </span>
      <div className="grid gap-2">
        <h1 className="text-2xl font-bold">Página não encontrada</h1>
        <p className="max-w-sm text-muted-foreground">
          O endereço pode estar errado ou a página não está mais disponível.
        </p>
      </div>
      <Button asChild size="lg">
        <Link href="/">Voltar para o início</Link>
      </Button>
    </main>
  );
}
