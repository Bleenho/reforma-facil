import { TextField } from "@/components/fields";
import { formatDocumento, formatPhone } from "@/lib/br";

type Catalog = {
  id: number;
  nome: string;
  subsegmentos: { id: number; nome: string; inativo?: boolean }[];
}[];

/** Campos do cadastro do prestador, com os subsegmentos agrupados por segmento. */
export function PrestadorFields({
  catalog,
  values,
}: {
  catalog: Catalog;
  values?: {
    nome: string;
    email: string;
    telefone: string;
    documento: string;
    subsegmentoIds: number[];
  };
}) {
  const selected = new Set(values?.subsegmentoIds ?? []);
  return (
    <>
      <TextField
        name="nome"
        label="Nome"
        defaultValue={values?.nome}
        required
        maxLength={120}
        autoComplete="off"
      />
      <TextField
        name="email"
        label="E-mail (para entrar no app)"
        type="email"
        defaultValue={values?.email}
        required
        maxLength={254}
        autoComplete="off"
      />
      <TextField
        name="telefone"
        label="Telefone / WhatsApp"
        type="tel"
        inputMode="tel"
        defaultValue={values ? formatPhone(values.telefone) : undefined}
        required
        maxLength={20}
        placeholder="(11) 98765-4321"
      />
      <TextField
        name="documento"
        label="CPF ou CNPJ"
        inputMode="numeric"
        defaultValue={values ? formatDocumento(values.documento) : undefined}
        required
        maxLength={20}
      />
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Em quais serviços ele atua</legend>
        {catalog.map((seg) => (
          <div key={seg.id} className="rounded-md border p-3">
            <p className="mb-2 font-medium">{seg.nome}</p>
            {seg.subsegmentos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem subsegmentos.</p>
            ) : (
              <div className="grid gap-1 sm:grid-cols-2">
                {seg.subsegmentos.map((sub) => (
                  <label key={sub.id} className="flex min-h-10 items-center gap-3">
                    <input
                      type="checkbox"
                      name="subsegmentoIds"
                      value={sub.id}
                      defaultChecked={selected.has(sub.id)}
                      className="size-5"
                    />
                    {sub.nome}
                    {sub.inativo ? (
                      <span className="text-xs text-muted-foreground">(inativo)</span>
                    ) : null}
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
      </fieldset>
    </>
  );
}
