import { logoutAction } from "@/app/sair/actions";
import { Button } from "@/components/ui/button";

export function LogoutButton({ className }: { className?: string }) {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="outline" className={className}>
        Sair
      </Button>
    </form>
  );
}
