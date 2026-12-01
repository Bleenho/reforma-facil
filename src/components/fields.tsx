import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Campo de texto com rótulo (simples, para formulários dos donos e prestadores). */
export function TextField({
  name,
  label,
  defaultValue,
  required,
  maxLength = 200,
  type = "text",
  hint,
  inputMode,
  autoComplete,
  placeholder,
  id,
}: {
  name: string;
  label: string;
  defaultValue?: string | number | null;
  required?: boolean;
  maxLength?: number;
  type?: "text" | "email" | "tel" | "number" | "date" | "datetime-local";
  hint?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  placeholder?: string;
  id?: string;
}) {
  const fieldId = id ?? `campo-${name}`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>{label}</Label>
      <Input
        id={fieldId}
        name={name}
        type={type}
        defaultValue={defaultValue ?? undefined}
        required={required}
        maxLength={type === "number" ? undefined : maxLength}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="h-11 text-base"
        aria-describedby={hint ? `${fieldId}-dica` : undefined}
      />
      {hint ? (
        <p id={`${fieldId}-dica`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextAreaField({
  name,
  label,
  defaultValue,
  required,
  maxLength = 2000,
  rows = 3,
  hint,
  id,
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  required?: boolean;
  maxLength?: number;
  rows?: number;
  hint?: string;
  id?: string;
}) {
  const fieldId = id ?? `campo-${name}`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>{label}</Label>
      <textarea
        id={fieldId}
        name={name}
        defaultValue={defaultValue ?? undefined}
        required={required}
        maxLength={maxLength}
        rows={rows}
        aria-describedby={hint ? `${fieldId}-dica` : undefined}
        className={cn(
          "w-full rounded-lg border border-input bg-card px-3 py-2 text-base shadow-xs outline-none",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        )}
      />
      {hint ? (
        <p id={`${fieldId}-dica`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
  required,
  id,
  placeholder,
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  defaultValue?: string;
  required?: boolean;
  id?: string;
  placeholder?: string;
}) {
  const fieldId = id ?? `campo-${name}`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>{label}</Label>
      <select
        id={fieldId}
        name={name}
        defaultValue={defaultValue ?? ""}
        required={required}
        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
  id,
  value = "on",
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  id?: string;
  value?: string;
}) {
  const fieldId = id ?? `campo-${name}-${value}`;
  return (
    <label htmlFor={fieldId} className="flex min-h-11 items-center gap-3 text-base">
      <input
        id={fieldId}
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="size-5 accent-primary"
      />
      {label}
    </label>
  );
}

export function StatusBadge({
  active,
  labels = ["Ativo", "Inativo"],
}: {
  active: boolean;
  labels?: [string, string];
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        active
          ? "border-success/40 bg-success/10 text-success"
          : "border-border bg-muted text-muted-foreground",
      )}
    >
      {active ? labels[0] : labels[1]}
    </span>
  );
}
