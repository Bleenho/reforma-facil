import { getServerEnv } from "@/lib/env";

export const SUPORTE_MENSAGEM = "Olá! Preciso de ajuda com o De Forma Rápida.";

/** Link do WhatsApp do suporte, ou null quando SUPORTE_WHATSAPP não está configurada. */
export function suporteWhatsappUrl(): string | null {
  let numero: string | undefined;
  try {
    numero = getServerEnv().SUPORTE_WHATSAPP;
  } catch {
    // Ambiente sem configuração (ex.: teste de fumaça da imagem): a página abre sem o link.
    return null;
  }
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(SUPORTE_MENSAGEM)}`;
}
