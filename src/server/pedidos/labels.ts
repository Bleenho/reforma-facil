import type { PrazoDesejado, StatusPedido } from "@/generated/prisma/enums";

export const PRAZO_LABEL: Record<PrazoDesejado, string> = {
  urgente: "O quanto antes",
  uma_semana: "Em até 1 semana",
  um_mes: "Em até 1 mês",
  sem_pressa: "Sem pressa",
};

export const STATUS_LABEL: Record<StatusPedido, string> = {
  aberto: "Aberto",
  pego: "Com prestador",
  visita_marcada: "Visita marcada",
  orcado: "Orçamento enviado",
  em_negociacao: "Em negociação",
  fechado: "Negócio fechado",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
