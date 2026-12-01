/** "1.500,00", "1500", "1500.5", "R$ 1.500" -> centavos. null se inválido. */
export function parseBRL(input: string): number | null {
  const cleaned = input.replace(/[R$\s]/g, "").trim();
  if (!cleaned || cleaned.length > 20 || !/^[\d.,]+$/.test(cleaned)) return null;
  let normalized = cleaned;
  if (cleaned.includes(",")) {
    // Formato brasileiro: ponto separa milhar, vírgula separa centavos.
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if ((cleaned.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
