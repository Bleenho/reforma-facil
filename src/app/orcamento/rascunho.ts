/**
 * Rascunho do formulário de orçamento no navegador (sessionStorage), para o
 * preenchimento não se perder ao recarregar ou ao tocar em "Já tenho conta".
 * A senha nunca vai para o armazenamento.
 */
export type ValoresRascunho = Record<string, string>;

const NUNCA_GUARDAR = new Set(["senha"]);

export const chaveRascunho = (subsegmentoId: number) => `orcamento:${subsegmentoId}`;

/** Valores dos campos de texto, seleção e rádio do formulário (arquivos ficam de fora). */
export function valoresDoForm(form: HTMLFormElement): ValoresRascunho {
  const out: ValoresRascunho = {};
  for (const [name, value] of new FormData(form).entries()) {
    if (typeof value === "string" && name !== "subsegmentoId") out[name] = value;
  }
  return out;
}

/** Devolve ao formulário o que foi guardado. Campos que não existem mais são ignorados. */
export function aplicarValores(form: HTMLFormElement, valores: ValoresRascunho) {
  for (const [name, value] of Object.entries(valores)) {
    const fields = form.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >(`[name="${CSS.escape(name)}"]`);
    for (const field of fields) {
      if (
        field instanceof HTMLInputElement &&
        (field.type === "radio" || field.type === "checkbox")
      ) {
        field.checked = field.value === value;
      } else if (field instanceof HTMLInputElement && field.type === "file") {
        continue;
      } else {
        field.value = value;
      }
    }
  }
}

export function guardarRascunho(key: string, valores: ValoresRascunho) {
  const limpo: ValoresRascunho = {};
  for (const [name, value] of Object.entries(valores)) {
    if (!NUNCA_GUARDAR.has(name)) limpo[name] = value.slice(0, 3000);
  }
  try {
    sessionStorage.setItem(key, JSON.stringify(limpo));
  } catch {
    // Armazenamento cheio ou bloqueado: o pedido segue sem rascunho.
  }
}

export function lerRascunho(key: string): ValoresRascunho | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: ValoresRascunho = {};
    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === "string" && !NUNCA_GUARDAR.has(name)) out[name] = value;
    }
    return out;
  } catch {
    return null;
  }
}

export function apagarRascunho(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // sem rascunho, sem problema
  }
}
