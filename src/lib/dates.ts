/** Datas do app no horário de Brasília (UTC-3, sem horário de verão). */
const OFFSET = "-03:00";
const TZ = "America/Sao_Paulo";

/** "2026-12-05" -> data do serviço (meio-dia em Brasília, para não "pular" de dia). */
export function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00${OFFSET}`);
  // "2026-02-31" viraria 03/03: recusa datas que não existem.
  return Number.isNaN(d.getTime()) || toDateInput(d) !== value ? null : d;
}

/** "2026-12-05T14:30" (input datetime-local) -> data e hora em Brasília. */
export function parseDateTimeLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString("pt-BR", {
    timeZone: TZ,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTime(d: Date): string {
  return d.toLocaleString("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });
}

/** "YYYY-MM-DD" de uma data, em Brasília (para valor padrão de input). */
export function toDateInput(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/** Começo do dia de hoje em Brasília. */
export function startOfTodayBR(now = new Date()): Date {
  return new Date(`${toDateInput(now)}T00:00:00${OFFSET}`);
}
