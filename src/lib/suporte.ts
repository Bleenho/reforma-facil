import { getServerEnv } from "@/lib/env";

export const SUPORTE_MENSAGEM = "Olá! Preciso de ajuda com o Reforma Rápida Brasil.";

/** Link do WhatsApp do suporte, ou null quando SUPORTE_WHATSAPP não está configurada. */
export function suporteWhatsappUrl(): string | null {
  const numero = getServerEnv().SUPORTE_WHATSAPP;
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(SUPORTE_MENSAGEM)}`;
}
