import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { UFS, whatsappUrl } from "@/lib/br";
import type { SessionUser } from "@/server/auth/session";
import {
  avaliacaoDoPedido,
  listarParaModeracao,
  moderarAvaliacao,
  resumoPrestador,
} from "@/server/avaliacoes/avaliacoes";
import {
  createPergunta,
  createSegmento,
  createSubsegmento,
  getSubsegmentoForOwners,
  listCatalogForOwners,
  move,
  setPerguntaAtiva,
  setSegmentoAtivo,
  setSubsegmentoAtivo,
  updatePergunta,
  updateSegmento,
  updateSubsegmento,
} from "@/server/catalog/catalog";
import { painelDonos, parsePeriodo } from "@/server/donos/painel";
import {
  detalheParaDonos,
  filtrosOptions,
  listPedidosDonos,
  parseFiltros,
  pedidosDoPrestador,
} from "@/server/donos/pedidos";
import { getNegocio } from "@/server/orcamento/negocio";
import { listOrcamentos } from "@/server/orcamento/orcamentos";
import { cancelarPedidoPelaEquipe, enviarMensagem, listMensagens } from "@/server/pedidos/fluxo";
import { createInvite } from "@/server/prestadores/convites";
import {
  addCidade,
  createPrestador,
  getPrestador,
  listPrestadores,
  removeCidade,
  setPrestadorAtivo,
  updatePrestador,
} from "@/server/prestadores/prestadores";
import type { Result } from "@/server/result";

// ---------------------------------------------------------------------------
// Ferramentas do MCP dos donos. Cada uma chama as MESMAS funções das telas dos
// donos (nenhuma regra de negócio nova). O usuário vem do token, checado em
// /api/mcp; nunca dos argumentos. Telefone e e-mail de clientes nunca saem daqui.
// ---------------------------------------------------------------------------

const id = z.number().int().positive().max(2_147_483_647);
const data = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD.")
  .optional();
const nome = z.string().max(200);
const descricao = z.string().max(1000).optional();
const STATUS = [
  "aberto",
  "pego",
  "visita_marcada",
  "orcado",
  "em_negociacao",
  "fechado",
  "concluido",
  "cancelado",
] as const;
const TIPOS = ["texto_curto", "texto_longo", "numero", "sim_nao", "opcoes"] as const;

export type ToolOutput = { ok: true; data: unknown } | { ok: false; error: string };

export type DonoTool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject;
  /** Altera dados: o Claude pede confirmação e a ação vai para o log. */
  write: boolean;
  /** Pode apagar algo (desativar, remover cidade, ocultar). */
  destructive?: boolean;
  run: (args: never, user: SessionUser) => Promise<ToolOutput>;
};

const fromResult = <T>(r: Result<T>, data?: unknown): ToolOutput =>
  r.ok ? { ok: true, data: data ?? r.data ?? "Feito." } : { ok: false, error: r.error };

function tool<S extends z.ZodObject>(def: {
  name: string;
  title: string;
  description: string;
  input: S;
  write?: boolean;
  destructive?: boolean;
  run: (args: z.output<S>, user: SessionUser) => Promise<ToolOutput>;
}): DonoTool {
  return { write: false, ...def, run: def.run as DonoTool["run"] };
}

export const DONO_TOOLS: DonoTool[] = [
  // ------------------------------ Leitura ------------------------------
  tool({
    name: "painel",
    title: "Painel dos donos",
    description:
      "Números do período: pedidos por status (criados no período), valor fechado, quantidade de negócios e comissão estimada. Sem datas, usa o mês atual (horário de Brasília).",
    input: z.object({ de: data, ate: data }),
    run: async ({ de, ate }) => {
      const p = parsePeriodo({ de, ate });
      return { ok: true, data: { periodo: p.label, ...(await painelDonos(p.de, p.ate)) } };
    },
  }),
  tool({
    name: "listar_pedidos",
    title: "Listar pedidos",
    description:
      "Lista pedidos (25 por página, mais novos primeiro) com filtros opcionais. Use opcoes_de_filtro para descobrir os ids de prestador, cidade e subsegmento.",
    input: z.object({
      status: z.enum(STATUS).optional(),
      prestadorId: id.optional(),
      semPrestador: z.boolean().optional().describe("Só pedidos que nenhum prestador pegou."),
      cidadeId: id.optional(),
      subsegmentoId: id.optional(),
      de: data,
      ate: data,
      pagina: z.number().int().min(1).max(1000).optional(),
    }),
    run: async (a) => {
      const f = parseFiltros({
        status: a.status,
        prestador: a.semPrestador ? "nenhum" : a.prestadorId?.toString(),
        cidade: a.cidadeId?.toString(),
        subsegmento: a.subsegmentoId?.toString(),
        de: a.de,
        ate: a.ate,
        pagina: a.pagina?.toString(),
      });
      return { ok: true, data: await listPedidosDonos(f) };
    },
  }),
  tool({
    name: "opcoes_de_filtro",
    title: "Opções de filtro",
    description: "Prestadores, cidades e subsegmentos com seus ids, para filtrar pedidos.",
    input: z.object({}),
    run: async () => ({ ok: true, data: await filtrosOptions() }),
  }),
  tool({
    name: "ver_pedido",
    title: "Ver pedido",
    description:
      "Detalhe completo de um pedido: serviço, cidade e bairro, descrição, respostas, status, prestador, histórico, conversa (chat), visitas, orçamentos e negociação, negócio fechado e avaliação. Telefone e e-mail do cliente não são enviados.",
    input: z.object({ pedidoId: id }),
    run: async ({ pedidoId }, user) => {
      const p = await detalheParaDonos(pedidoId);
      if (!p) return { ok: false, error: "Pedido não encontrado." };
      const historico = await getPrisma().pedidoHistorico.findMany({
        where: { pedidoId },
        orderBy: { createdAt: "asc" },
        take: 100,
        select: { de: true, para: true, observacao: true, createdAt: true },
      });
      const [mensagens, visitas, orcamentos, negocio, avaliacao] = await Promise.all([
        listMensagens(user, pedidoId),
        getPrisma().visitaTecnica.findMany({
          where: { pedidoId },
          orderBy: { createdAt: "asc" },
          select: { id: true, dataHora: true, situacao: true, respondidaEm: true, createdAt: true },
        }),
        listOrcamentos(pedidoId),
        getNegocio(pedidoId),
        avaliacaoDoPedido(pedidoId),
      ]);
      const { cliente, fotos, ...rest } = p;
      return {
        ok: true,
        data: {
          ...rest,
          cliente: { nome: cliente.clientePerfil?.nome ?? cliente.name },
          quantidadeDeFotos: fotos.length,
          historico,
          mensagens: (mensagens ?? []).map((m) => ({
            texto: m.texto,
            em: m.createdAt,
            autor: m.autor.role === "cliente" ? "cliente" : `${m.autor.role}: ${m.autor.name}`,
          })),
          visitas,
          orcamentos,
          negocio,
          avaliacao,
        },
      };
    },
  }),
  tool({
    name: "listar_segmentos",
    title: "Listar segmentos",
    description:
      "Catálogo completo (ativos e inativos): segmentos, subsegmentos, ordem e quantidade de perguntas ativas.",
    input: z.object({}),
    run: async () => ({ ok: true, data: await listCatalogForOwners() }),
  }),
  tool({
    name: "ver_subsegmento",
    title: "Ver subsegmento",
    description: "Um subsegmento com o segmento e todas as perguntas (ativas e inativas).",
    input: z.object({ subsegmentoId: id }),
    run: async ({ subsegmentoId }) => {
      const s = await getSubsegmentoForOwners(subsegmentoId);
      return s ? { ok: true, data: s } : { ok: false, error: "Subsegmento não encontrado." };
    },
  }),
  tool({
    name: "listar_prestadores",
    title: "Listar prestadores",
    description: "Todos os prestadores (ativos e inativos), com cidades atendidas.",
    input: z.object({}),
    run: async () => ({ ok: true, data: await listPrestadores() }),
  }),
  tool({
    name: "ver_prestador",
    title: "Ver prestador",
    description:
      "Um prestador: dados, subsegmentos, cidades, se já criou a senha, últimos pedidos e nota média dos clientes. O CPF/CNPJ não é enviado.",
    input: z.object({ prestadorId: id }),
    run: async ({ prestadorId }) => {
      const p = await getPrestador(prestadorId);
      if (!p) return { ok: false, error: "Prestador não encontrado." };
      const [pedidos, avaliacoes] = await Promise.all([
        pedidosDoPrestador(prestadorId),
        resumoPrestador(prestadorId),
      ]);
      // CPF/CNPJ fica fora.
      const { id, telefone, createdAt, subsegmentos, cidades, user } = p;
      const rest = { id, telefone, createdAt, subsegmentos, cidades };
      return {
        ok: true,
        data: {
          ...rest,
          nome: user.name,
          email: user.email,
          ativo: user.active,
          senhaCriada: user.accounts.length > 0,
          pedidos,
          avaliacoes: { media: avaliacoes.media, total: avaliacoes.total },
        },
      };
    },
  }),
  tool({
    name: "listar_comentarios",
    title: "Listar comentários",
    description: "Comentários dos clientes sobre prestadores (até 200), com moderações já feitas.",
    input: z.object({
      filtro: z.enum(["todas", "visiveis", "ocultas"]).optional(),
      prestadorId: id.optional(),
    }),
    run: async ({ filtro, prestadorId }) => ({
      ok: true,
      data: await listarParaModeracao(filtro ?? "todas", prestadorId),
    }),
  }),

  // ------------------------------ Segmentos ------------------------------
  tool({
    name: "criar_segmento",
    title: "Criar segmento",
    description: "Cria um segmento novo (entra no fim da lista, ativo).",
    input: z.object({ nome, descricao }),
    write: true,
    run: async (a) => fromResult(await createSegmento(a)),
  }),
  tool({
    name: "editar_segmento",
    title: "Editar segmento",
    description: "Troca nome e descrição de um segmento.",
    input: z.object({ segmentoId: id, nome, descricao }),
    write: true,
    run: async ({ segmentoId, ...a }) => fromResult(await updateSegmento(segmentoId, a)),
  }),
  tool({
    name: "ativar_segmento",
    title: "Ativar ou desativar segmento",
    description:
      "Desativa (ativo=false) ou reativa um segmento. Nada é excluído. Desativado, some para clientes e prestadores; os subsegmentos voltam como estavam ao reativar.",
    input: z.object({ segmentoId: id, ativo: z.boolean() }),
    write: true,
    destructive: true,
    run: async ({ segmentoId, ativo }) => fromResult(await setSegmentoAtivo(segmentoId, ativo)),
  }),
  tool({
    name: "criar_subsegmento",
    title: "Criar subsegmento",
    description: "Cria um subsegmento dentro de um segmento.",
    input: z.object({ segmentoId: id, nome, descricao }),
    write: true,
    run: async ({ segmentoId, ...a }) => fromResult(await createSubsegmento(segmentoId, a)),
  }),
  tool({
    name: "editar_subsegmento",
    title: "Editar subsegmento",
    description: "Troca nome e descrição de um subsegmento.",
    input: z.object({ subsegmentoId: id, nome, descricao }),
    write: true,
    run: async ({ subsegmentoId, ...a }) => fromResult(await updateSubsegmento(subsegmentoId, a)),
  }),
  tool({
    name: "ativar_subsegmento",
    title: "Ativar ou desativar subsegmento",
    description: "Desativa (ativo=false) ou reativa um subsegmento. Nada é excluído.",
    input: z.object({ subsegmentoId: id, ativo: z.boolean() }),
    write: true,
    destructive: true,
    run: async ({ subsegmentoId, ativo }) =>
      fromResult(await setSubsegmentoAtivo(subsegmentoId, ativo)),
  }),
  tool({
    name: "criar_pergunta",
    title: "Criar pergunta",
    description:
      "Cria uma pergunta do formulário de orçamento de um subsegmento. Tipo 'opcoes' precisa de pelo menos 2 opções.",
    input: z.object({
      subsegmentoId: id,
      texto: z.string().max(500),
      tipo: z.enum(TIPOS),
      obrigatoria: z.boolean().optional(),
      opcoes: z.array(z.string().max(100)).max(20).optional(),
    }),
    write: true,
    run: async ({ subsegmentoId, ...a }) => fromResult(await createPergunta(subsegmentoId, a)),
  }),
  tool({
    name: "editar_pergunta",
    title: "Editar pergunta",
    description:
      "Troca texto, tipo, obrigatoriedade e opções de uma pergunta (envie todos os campos).",
    input: z.object({
      perguntaId: id,
      texto: z.string().max(500),
      tipo: z.enum(TIPOS),
      obrigatoria: z.boolean().optional(),
      opcoes: z.array(z.string().max(100)).max(20).optional(),
    }),
    write: true,
    run: async ({ perguntaId, ...a }) => fromResult(await updatePergunta(perguntaId, a)),
  }),
  tool({
    name: "ativar_pergunta",
    title: "Ativar ou desativar pergunta",
    description: "Desativa (ativa=false) ou reativa uma pergunta. Nada é excluído.",
    input: z.object({ perguntaId: id, ativa: z.boolean() }),
    write: true,
    destructive: true,
    run: async ({ perguntaId, ativa }) => fromResult(await setPerguntaAtiva(perguntaId, ativa)),
  }),
  tool({
    name: "mover_item",
    title: "Mudar a ordem",
    description: "Sobe ou desce um segmento, subsegmento ou pergunta uma posição na lista.",
    input: z.object({
      tipo: z.enum(["segmento", "subsegmento", "pergunta"]),
      itemId: id,
      direcao: z.enum(["cima", "baixo"]),
    }),
    write: true,
    run: async ({ tipo, itemId, direcao }) =>
      fromResult(await move(tipo, itemId, direcao === "cima" ? "up" : "down")),
  }),

  // ------------------------------ Prestadores ------------------------------
  tool({
    name: "cadastrar_prestador",
    title: "Cadastrar prestador",
    description:
      "Cadastra um prestador (e-mail para entrar, telefone com DDD, CPF ou CNPJ válido, subsegmentos ativos). Depois, use gerar_convite para ele criar a senha.",
    input: z.object({
      nome: z.string().max(120),
      email: z.string().max(254),
      telefone: z.string().max(30),
      documento: z.string().max(30).describe("CPF ou CNPJ"),
      subsegmentoIds: z.array(id).max(100).optional(),
    }),
    write: true,
    run: async (a) => fromResult(await createPrestador(a)),
  }),
  tool({
    name: "editar_prestador",
    title: "Editar prestador",
    description:
      "Altera dados de um prestador. Só envie o que muda; subsegmentoIds substitui a lista inteira.",
    input: z.object({
      prestadorId: id,
      nome: z.string().max(120).optional(),
      email: z.string().max(254).optional(),
      telefone: z.string().max(30).optional(),
      documento: z.string().max(30).optional(),
      subsegmentoIds: z.array(id).max(100).optional(),
    }),
    write: true,
    run: async ({ prestadorId, ...a }) => {
      const p = await getPrestador(prestadorId);
      if (!p) return { ok: false, error: "Prestador não encontrado." };
      return fromResult(
        await updatePrestador(prestadorId, {
          nome: a.nome ?? p.user.name,
          email: a.email ?? p.user.email,
          telefone: a.telefone ?? p.telefone,
          documento: a.documento ?? p.documento,
          subsegmentoIds: a.subsegmentoIds ?? p.subsegmentos.map((s) => s.subsegmentoId),
        }),
      );
    },
  }),
  tool({
    name: "ativar_prestador",
    title: "Ativar ou desativar prestador",
    description:
      "Desativa (ativo=false) ou reativa um prestador. Desativado, ele sai do app na hora e os convites pendentes deixam de valer. Nada é excluído.",
    input: z.object({ prestadorId: id, ativo: z.boolean() }),
    write: true,
    destructive: true,
    run: async ({ prestadorId, ativo }) => fromResult(await setPrestadorAtivo(prestadorId, ativo)),
  }),
  tool({
    name: "adicionar_cidade",
    title: "Adicionar cidade atendida",
    description: "Inclui uma cidade (nome e UF) na lista de cidades que o prestador atende.",
    input: z.object({ prestadorId: id, cidade: z.string().max(80), uf: z.enum(UFS) }),
    write: true,
    run: async ({ prestadorId, cidade, uf }) =>
      fromResult(await addCidade(prestadorId, { nome: cidade, uf })),
  }),
  tool({
    name: "remover_cidade",
    title: "Remover cidade atendida",
    description: "Tira uma cidade da lista do prestador (veja o id em ver_prestador).",
    input: z.object({ prestadorId: id, cidadeId: id }),
    write: true,
    destructive: true,
    run: async ({ prestadorId, cidadeId }) => fromResult(await removeCidade(prestadorId, cidadeId)),
  }),
  tool({
    name: "gerar_convite",
    title: "Gerar convite",
    description:
      "Gera o link para o prestador criar a senha (vale 1 dia; o anterior deixa de valer). Entregue o link só ao próprio prestador.",
    input: z.object({ prestadorId: id }),
    write: true,
    run: async ({ prestadorId }, user) => {
      const r = await createInvite(prestadorId, user.id);
      if (!r.ok) return fromResult(r);
      const p = await getPrestador(prestadorId);
      const mensagem = `Olá, ${p?.user.name ?? ""}! Você foi cadastrado como prestador no De Forma Rápida. Abra o link para criar sua senha (vale por 1 dia): ${r.data.link}`;
      return {
        ok: true,
        data: { ...r.data, whatsapp: p ? whatsappUrl(p.telefone, mensagem) : null },
      };
    },
  }),

  // ------------------------------ Pedidos ------------------------------
  tool({
    name: "cancelar_pedido",
    title: "Cancelar pedido (equipe)",
    description:
      "Cancela um pedido em nome da equipe, com motivo obrigatório. Cliente e prestador são avisados. Pedido concluído ou já cancelado não muda.",
    input: z.object({ pedidoId: id, motivo: z.string().max(300) }),
    write: true,
    destructive: true,
    run: async ({ pedidoId, motivo }, user) =>
      fromResult(await cancelarPedidoPelaEquipe(user, pedidoId, motivo)),
  }),
  tool({
    name: "enviar_mensagem",
    title: "Mandar mensagem no pedido",
    description:
      "Escreve no chat do pedido como equipe (cliente e prestador veem). Só depois que um prestador pegou o pedido.",
    input: z.object({ pedidoId: id, texto: z.string().max(2000) }),
    write: true,
    run: async ({ pedidoId, texto }, user) =>
      fromResult(await enviarMensagem(user, pedidoId, texto)),
  }),

  // ------------------------------ Comentários ------------------------------
  tool({
    name: "moderar_comentario",
    title: "Moderar comentário",
    description:
      "Oculta ou reexibe um comentário de cliente, com motivo (fica registrado com o seu nome).",
    input: z.object({
      avaliacaoId: id,
      acao: z.enum(["ocultar", "reexibir"]),
      motivo: z.string().max(300),
    }),
    write: true,
    destructive: true,
    run: async ({ avaliacaoId, acao, motivo }, user) =>
      fromResult(await moderarAvaliacao(user, avaliacaoId, acao, motivo)),
  }),
];

/** Campos que não vão inteiros para o log (dados pessoais do prestador). */
const MASKED_FIELDS = new Set(["documento", "telefone"]);

/** Mantém só os 2 últimos dígitos: "***25". */
const mask = (v: unknown) =>
  typeof v === "string" ? `***${v.replace(/D/g, "").slice(-2)}` : "***";

/** Argumentos para o log: sem CPF/CNPJ e telefone inteiros, sem valores longos. */
export function argsForLog(args: unknown): string {
  const safe =
    args && typeof args === "object" && !Array.isArray(args)
      ? Object.fromEntries(
          Object.entries(args).map(([k, v]) => [k, MASKED_FIELDS.has(k) ? mask(v) : v]),
        )
      : (args ?? {});
  return JSON.stringify(safe).slice(0, 2000);
}

/**
 * Roda uma ferramenta como o dono do token. Revalida os argumentos com zod e,
 * se a ferramenta altera dados, grava no log (acao_mcp) o resultado.
 */
export async function runDonoTool(
  toolName: string,
  rawArgs: unknown,
  user: SessionUser,
): Promise<ToolOutput> {
  if (user.role !== "dono") return { ok: false, error: "Só os donos usam estas ferramentas." };
  const def = DONO_TOOLS.find((t) => t.name === toolName);
  if (!def) return { ok: false, error: "Ferramenta desconhecida." };
  const parsed = def.input.safeParse(rawArgs ?? {});
  let out: ToolOutput;
  if (!parsed.success) {
    out = { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  } else {
    try {
      out = await def.run(parsed.data as never, user);
    } catch (error) {
      console.error(`[mcp] erro na ferramenta ${toolName}`, error);
      out = { ok: false, error: "Erro interno. Tente de novo em instantes." };
    }
  }
  if (def.write) {
    await getPrisma().acaoMcp.create({
      data: {
        userId: user.id,
        ferramenta: toolName,
        argumentos: argsForLog(rawArgs),
        ok: out.ok,
        erro: out.ok ? null : out.error.slice(0, 500),
      },
    });
  }
  return out;
}
