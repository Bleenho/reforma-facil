import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { LogoutButton } from "@/components/logout-button";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/server/auth/session";

/** "Minha conta" de donos e prestadores. */
export function AccountPage({ user }: { user: SessionUser }) {
  return (
    <>
      <PageHeader title="Minha conta" />
      <dl className="mb-6 grid gap-3">
        <div>
          <dt className="text-sm text-muted-foreground">Nome</dt>
          <dd className="text-lg">{user.name}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">E-mail</dt>
          <dd className="text-lg break-all">{user.email}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Button asChild className="h-11">
          <Link href="/trocar-senha">Trocar senha</Link>
        </Button>
        <LogoutButton className="h-11" />
      </div>
    </>
  );
}
