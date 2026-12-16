/** Estado devolvido pelas server actions de formulário. */
export type FormState = { error: string | null; ok?: boolean; at?: number; aviso?: string };

export const initialFormState: FormState = { error: null };

export function successState(aviso?: string | null): FormState {
  return { error: null, ok: true, at: Date.now(), ...(aviso ? { aviso } : {}) };
}

export function str(formData: FormData, name: string, max = 5000): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, max) : "";
}

export function int(formData: FormData, name: string): number {
  const value = Number(str(formData, name, 20));
  // Ids são inteiros de 32 bits no banco.
  return Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647 ? value : 0;
}

export function bool(formData: FormData, name: string): boolean {
  const value = str(formData, name, 10);
  return value === "on" || value === "true" || value === "1";
}

export function lines(formData: FormData, name: string, max = 5000): string[] {
  return str(formData, name, max)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}
