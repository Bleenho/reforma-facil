import { KeyRound } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { LogoutButton } from "@/components/logout-button";
import { ProfileCard } from "@/components/profile-card";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/server/auth/session";

/** "Minha conta" de donos e prestadores. */
export function AccountPage({ user }: { user: SessionUser }) {
  return (
    <>
      <PageHeader title="Minha conta" />
      <ProfileCard
        nome={user.name}
        rows={[
          { label: "Nome", value: user.name },
          { label: "E-mail", value: user.email },
        ]}
      >
        <Button asChild className="h-11">
          <Link href="/trocar-senha">
            <KeyRound aria-hidden />
            Trocar senha
          </Link>
        </Button>
        <LogoutButton className="h-11" />
      </ProfileCard>
    </>
  );
}
