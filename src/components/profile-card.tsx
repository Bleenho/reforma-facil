import { ThemeToggle } from "@/components/theme/theme-toggle";

/** Cartão de "Minha conta": iniciais, dados e ações. */
export function ProfileCard({
  nome,
  rows,
  children,
}: {
  nome: string;
  rows: { label: string; value: string }[];
  children?: React.ReactNode;
}) {
  return (
    <div className="grid gap-4">
      <section className="panel">
        <div className="mb-4 flex items-center gap-4">
          <span
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-2xl font-extrabold text-brand"
            aria-hidden
          >
            {nome.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <p className="min-w-0 truncate font-display text-xl font-bold">{nome}</p>
        </div>
        <dl className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.label}>
              <dt className="text-sm text-muted-foreground">{r.label}</dt>
              <dd className="text-lg break-all">{r.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="panel flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Aparência</p>
          <p className="text-sm text-muted-foreground">Tema escuro ou claro, como preferir.</p>
        </div>
        <ThemeToggle withLabel />
      </section>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
