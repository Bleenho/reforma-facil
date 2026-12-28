"use server";

import { revalidatePath } from "next/cache";
import { parseDateOnly, parseDateTimeLocal } from "@/lib/dates";
import { parseBRL } from "@/lib/money";
import { requireRole } from "@/server/auth/session";
import { requireCliente } from "@/server/clientes/clientes";
import { type FormState, int, str, successState } from "@/server/form";
import {
  cancelarServico,
  confirmarConclusao,
  marcarServicoFeito,
  remarcarServico,
} from "@/server/orcamento/negocio";
import {
  aceitarOrcamento,
  contraproposta,
  enviarOrcamento,
  recusarOrcamento,
  responderContraproposta,
} from "@/server/orcamento/orcamentos";
import {
  aprovarEtapa,
  enviarEtapa,
  pedirAjusteEtapa,
  reenviarEtapa,
} from "@/server/orcamento/etapas";
import { liberarParcela, marcarParcelaPaga } from "@/server/orcamento/parcelas";
import { lerPlanoJson } from "@/server/orcamento/plano";
import { cancelarVisita, proporVisita, responderVisita } from "@/server/orcamento/visitas";
import { consumeRateLimit } from "@/server/rate-limit";
import type { Result } from "@/server/result";

// Papel e id do usuário vêm sempre da sessão; o formulário só traz os dados.

function done(result: Result<unknown>, pedidoId: number): FormState {
  revalidatePath(`/prestador/pedidos/${pedidoId}`);
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
  revalidatePath(`/donos/pedidos/${pedidoId}`);
  if (!result.ok) return { error: result.error };
  const data = result.data as { alerta?: string | null } | undefined;
  return successState(data?.alerta);
}

const datasDe = (formData: FormData) =>
  formData
    .getAll("datas")
    .slice(0, 10)
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
    .map(parseDateOnly);

const valorDe = (formData: FormData) => {
  const raw = str(formData, "valor", 30).trim();
  return raw ? parseBRL(raw) : null;
};

const MUITAS: FormState = {
  error: "Muitas ações em pouco tempo. Espere um pouco e tente de novo.",
};
/** No máximo 40 ações de negociação por usuário por hora (propostas, orçamentos, remarcações). */
const dentroDoLimite = (userId: string) =>
  consumeRateLimit(`negociacao:user:${userId}`, 40, 60 * 60 * 1000);

const visitaUser = () => requireRole(["cliente", "prestador"]);

export async function proporVisitaAction(_p: FormState, fd: FormData) {
  const user = await visitaUser();
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  const id = int(fd, "pedidoId");
  return done(await proporVisita(user, id, parseDateTimeLocal(str(fd, "dataHora", 20))), id);
}

export async function responderVisitaAction(_p: FormState, fd: FormData) {
  const user = await visitaUser();
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(
    await responderVisita(user, int(fd, "visitaId"), str(fd, "aceitar", 5) === "sim"),
    int(fd, "pedidoId"),
  );
}

export async function cancelarVisitaAction(_p: FormState, fd: FormData) {
  const user = await visitaUser();
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(await cancelarVisita(user, int(fd, "visitaId")), int(fd, "pedidoId"));
}

export async function enviarOrcamentoAction(_p: FormState, fd: FormData) {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  const id = int(fd, "pedidoId");
  const valor = valorDe(fd);
  if (valor === null) return { error: "Informe o valor, ex.: 1.500,00." };
  const plano = lerPlanoJson(str(fd, "plano", 4000));
  if ("error" in plano) return { error: plano.error };
  return done(
    await enviarOrcamento(user, id, {
      valorCentavos: valor,
      plano: plano.plano,
      datas: datasDe(fd),
      observacao: str(fd, "observacao", 1500),
      validadeDias: int(fd, "validadeDias") || undefined,
    }),
    id,
  );
}

export async function aceitarOrcamentoAction(_p: FormState, fd: FormData) {
  const cliente = await requireCliente();
  if (!(await dentroDoLimite(cliente.id))) return MUITAS;
  return done(
    await aceitarOrcamento(cliente, int(fd, "orcamentoId"), parseDateOnly(str(fd, "data", 12))),
    int(fd, "pedidoId"),
  );
}

export async function contrapropostaAction(_p: FormState, fd: FormData) {
  const cliente = await requireCliente();
  if (!(await dentroDoLimite(cliente.id))) return MUITAS;
  const valorRaw = str(fd, "valor", 30).trim();
  const valor = valorRaw ? parseBRL(valorRaw) : null;
  if (valorRaw && valor === null) return { error: "Valor inválido, ex.: 1.200,00." };
  const plano = lerPlanoJson(str(fd, "plano", 4000));
  if ("error" in plano) return { error: plano.error };
  return done(
    await contraproposta(cliente, int(fd, "orcamentoId"), {
      valorCentavos: valor,
      plano: plano.plano,
      datas: datasDe(fd),
      mensagem: str(fd, "mensagem", 800),
    }),
    int(fd, "pedidoId"),
  );
}

export async function recusarOrcamentoAction(_p: FormState, fd: FormData) {
  const cliente = await requireCliente();
  if (!(await dentroDoLimite(cliente.id))) return MUITAS;
  return done(
    await recusarOrcamento(cliente, int(fd, "orcamentoId"), str(fd, "motivo", 300)),
    int(fd, "pedidoId"),
  );
}

export async function responderContrapropostaAction(_p: FormState, fd: FormData) {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  const aceitar = str(fd, "aceitar", 5) === "sim";
  return done(
    await responderContraproposta(
      user,
      int(fd, "rodadaId"),
      aceitar,
      aceitar ? parseDateOnly(str(fd, "data", 12)) : null,
    ),
    int(fd, "pedidoId"),
  );
}

export async function remarcarServicoAction(_p: FormState, fd: FormData) {
  const user = await visitaUser();
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(
    await remarcarServico(
      user,
      int(fd, "negocioId"),
      parseDateOnly(str(fd, "data", 12)),
      str(fd, "motivo", 300),
    ),
    int(fd, "pedidoId"),
  );
}

export async function cancelarServicoAction(_p: FormState, fd: FormData) {
  const user = await visitaUser();
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(
    await cancelarServico(user, int(fd, "negocioId"), str(fd, "motivo", 300)),
    int(fd, "pedidoId"),
  );
}

export async function marcarFeitoAction(_p: FormState, fd: FormData) {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(await marcarServicoFeito(user, int(fd, "negocioId")), int(fd, "pedidoId"));
}

export async function confirmarConclusaoAction(_p: FormState, fd: FormData) {
  const cliente = await requireCliente();
  if (!(await dentroDoLimite(cliente.id))) return MUITAS;
  return done(await confirmarConclusao(cliente, int(fd, "negocioId")), int(fd, "pedidoId"));
}

export async function liberarParcelaAction(_p: FormState, fd: FormData) {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(await liberarParcela(user, int(fd, "parcelaId")), int(fd, "pedidoId"));
}

export async function marcarParcelaPagaAction(_p: FormState, fd: FormData) {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(await marcarParcelaPaga(user, int(fd, "parcelaId")), int(fd, "pedidoId"));
}

export type EnviarEtapaState = FormState & { etapaId?: number };

/** Cria a etapa; a tela envia as fotos em seguida (uma por vez, pela rota de fotos). */
export async function enviarEtapaAction(
  _p: EnviarEtapaState,
  fd: FormData,
): Promise<EnviarEtapaState> {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  const pedidoId = int(fd, "pedidoId");
  const result = await enviarEtapa(user, int(fd, "negocioId"), {
    descricao: str(fd, "descricao", 600),
    parcelaId: int(fd, "parcelaId") || null,
  });
  done(result, pedidoId);
  return result.ok ? { ...successState(), etapaId: result.data.id } : { error: result.error };
}

export async function reenviarEtapaAction(_p: FormState, fd: FormData) {
  const user = await requireRole("prestador");
  if (!(await dentroDoLimite(user.id))) return MUITAS;
  return done(await reenviarEtapa(user, int(fd, "etapaId")), int(fd, "pedidoId"));
}

export async function aprovarEtapaAction(_p: FormState, fd: FormData) {
  const cliente = await requireCliente();
  if (!(await dentroDoLimite(cliente.id))) return MUITAS;
  return done(await aprovarEtapa(cliente, int(fd, "etapaId")), int(fd, "pedidoId"));
}

export async function pedirAjusteEtapaAction(_p: FormState, fd: FormData) {
  const cliente = await requireCliente();
  if (!(await dentroDoLimite(cliente.id))) return MUITAS;
  return done(
    await pedirAjusteEtapa(cliente, int(fd, "etapaId"), str(fd, "motivo", 600)),
    int(fd, "pedidoId"),
  );
}
