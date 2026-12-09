import { z } from "zod";

// Variáveis do servidor. Os nomes estão no .env.example; valores reais só no Dokploy.
// Cada objetivo acrescenta aqui as variáveis que passa a usar.
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "obrigatória"),
  APP_URL: z.url().default("http://localhost:3000"),
  BETTER_AUTH_SECRET: z.string().min(32, "precisa de pelo menos 32 caracteres").optional(),
  BETTER_AUTH_URL: z.url().optional(),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).default(15),
  PASSWORD_RESET_MINUTES: z.coerce.number().int().min(5).default(60),
  MAGIC_LINK_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  // WhatsApp do suporte (DDI + DDD + número, só dígitos). Sem ele, o botão Suporte não aparece.
  SUPORTE_WHATSAPP: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .regex(/^\d{12,13}$/, "só dígitos, com DDI e DDD (ex.: 5511999999999)")
      .optional(),
  ),
  // Notificações no celular (Web Push). Gere com `npx web-push generate-vapid-keys`.
  // Sem as três, as notificações ficam desligadas (o resto do app funciona).
  VAPID_PUBLIC_KEY: emptyAsUnset(
    z.string().regex(/^[A-Za-z0-9_-]{80,100}$/, "chave pública VAPID"),
  ),
  VAPID_PRIVATE_KEY: emptyAsUnset(
    z.string().regex(/^[A-Za-z0-9_-]{40,50}$/, "chave privada VAPID"),
  ),
  VAPID_SUBJECT: emptyAsUnset(
    z.string().regex(/^(mailto:\S+@\S+|https:\/\/\S+)$/, "mailto:email ou https://"),
  ),
});

function emptyAsUnset<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
}

export type ServerEnv = z.infer<typeof serverEnvSchema>;

const productionRequired = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL"] as const;

/** Lê e valida as variáveis. Falha com a lista dos nomes que faltam, sem mostrar valores. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes:\n${problems}`);
  }
  if (result.data.NODE_ENV === "production") {
    const missing = productionRequired.filter((name) => !result.data[name]);
    if (missing.length > 0) {
      const problems = missing.map((name) => `- ${name}: obrigatória em produção`).join("\n");
      throw new Error(`Variáveis de ambiente inválidas ou ausentes:\n${problems}`);
    }
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Variáveis validadas do processo atual (lidas uma vez, na primeira chamada). */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
