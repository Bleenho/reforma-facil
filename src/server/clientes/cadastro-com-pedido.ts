import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { getAuth } from "@/server/auth/auth";
import { sendEmailConfirmation } from "@/server/auth/email-confirmation";
import { checkPasswordPolicy, hashPassword, normalizeEmail } from "@/server/auth/password";
import { notifyPrestadoresPedidoNovo } from "@/server/pedidos/fluxo";
import { criarPedidoTx, type PedidoInput, validarPedido } from "@/server/pedidos/pedidos";
import { findRascunho } from "@/server/pedidos/rascunhos";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { fail, isUniqueViolation, ok, type Result, zodError } from "@/server/result";
import { perfilInput } from "./clientes";

export const EMAIL_JA_CADASTRADO = "Este e-mail já tem cadastro. Toque em Já tenho conta.";
export const MUITAS_CONTAS = "Muitos cadastros em pouco tempo. Espere um pouco e tente de novo.";
const CONTAS_POR_IP_HORA = 5;

const contaInput = perfilInput.extend({
  email: z
    .string()
    .trim()
    .max(254, "E-mail muito longo.")
    .pipe(z.email("Informe um e-mail válido.")),
  senha: z.string().superRefine((value, ctx) => {
    const error = checkPasswordPolicy(value);
    if (error) ctx.addIssue({ code: "custom", message: error });
  }),
});
export type ContaInput = z.input<typeof contaInput>;

type Defer = (task: () => Promise<void>) => void | Promise<void>;

/**
 * Visitante sem conta: cria o cliente (ClientePerfil com nome e telefone, senha,
 * e-mail ainda não confirmado) e o pedido, com as fotos do rascunho, numa só
 * transação. Se qualquer passo falhar, nada é criado. Depois do commit abre a
 * sessão, avisa os prestadores e manda o e-mail de confirmação (sem travar nada).
 * E-mail que já existe: mensagem fixa, sem dados da conta.
 */
export async function cadastrarClienteComPedido(
  conta: ContaInput,
  pedido: PedidoInput,
  options: {
    ip: string;
    requestHeaders: Headers;
    rascunhoToken?: string | null;
    defer?: Defer;
    now?: Date;
  },
): Promise<Result<{ pedidoId: number; sessaoAberta: boolean }>> {
  const now = options.now ?? new Date();
  const defer: Defer = options.defer ?? ((task) => task());
  const parsed = contaInput.safeParse(conta);
  if (!parsed.success) return zodError(parsed.error);
  const dadosPedido = await validarPedido(pedido);
  if (!dadosPedido.ok) return dadosPedido;

  if (
    !(await consumeRateLimit(
      rateLimitKey("cadastro:ip", options.ip),
      CONTAS_POR_IP_HORA,
      60 * 60 * 1000,
      now,
    ))
  ) {
    return fail(MUITAS_CONTAS);
  }

  const email = normalizeEmail(parsed.data.email);
  const prisma = getPrisma();
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return fail(EMAIL_JA_CADASTRADO);
  }
  const rascunho = await findRascunho(options.rascunhoToken, now);
  const passwordHash = await hashPassword(parsed.data.senha);
  const userId = crypto.randomUUID();

  let pedidoId: number;
  try {
    pedidoId = await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id: userId,
          email,
          name: parsed.data.nome,
          role: "cliente",
          emailVerified: false,
          accounts: {
            create: {
              id: crypto.randomUUID(),
              accountId: userId,
              providerId: "credential",
              password: passwordHash,
            },
          },
          clientePerfil: { create: { nome: parsed.data.nome, telefone: parsed.data.telefone } },
        },
      });
      return (await criarPedidoTx(tx, userId, dadosPedido.data, rascunho?.id)).id;
    });
  } catch (error) {
    // Dois cadastros com o mesmo e-mail ao mesmo tempo: o segundo cai aqui.
    if (isUniqueViolation(error)) return fail(EMAIL_JA_CADASTRADO);
    throw error;
  }

  await notifyPrestadoresPedidoNovo(pedidoId);
  await defer(() => sendEmailConfirmation(userId, now));

  let sessaoAberta = true;
  try {
    await getAuth().api.signInEmail({
      body: { email, password: parsed.data.senha, rememberMe: true },
      headers: options.requestHeaders,
    });
  } catch {
    sessaoAberta = false;
  }
  return ok({ pedidoId, sessaoAberta });
}
