import { z } from "zod";

// Variáveis do servidor. Os nomes estão no .env.example; valores reais só no Dokploy.
// Cada objetivo acrescenta aqui as variáveis que passa a usar.
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "obrigatória"),
  APP_URL: z.url().default("http://localhost:3000"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Lê e valida as variáveis. Falha com a lista dos nomes que faltam, sem mostrar valores. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes:\n${problems}`);
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Variáveis validadas do processo atual (lidas uma vez, na primeira chamada). */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
