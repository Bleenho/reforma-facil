import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

describe("parseServerEnv", () => {
  it("aceita as variáveis mínimas e aplica os padrões", () => {
    const env = parseServerEnv({ DATABASE_URL: "postgresql://x@localhost/db" });
    expect(env.DATABASE_URL).toBe("postgresql://x@localhost/db");
    expect(env.APP_URL).toBe("http://localhost:3000");
    expect(env.NODE_ENV).toBe("development");
  });

  it("falha com o nome da variável que falta, sem mostrar valores", () => {
    expect(() => parseServerEnv({ APP_URL: "https://segredo.example.com" })).toThrow(
      /DATABASE_URL/,
    );
    try {
      parseServerEnv({ APP_URL: "https://segredo.example.com" });
    } catch (error) {
      expect(String(error)).not.toContain("segredo");
    }
  });

  it("recusa APP_URL que não é URL", () => {
    expect(() => parseServerEnv({ DATABASE_URL: "x", APP_URL: "não é url" })).toThrow(/APP_URL/);
  });

  it("SUPORTE_WHATSAPP: opcional, só dígitos com DDI e DDD", () => {
    expect(parseServerEnv({ DATABASE_URL: "x" }).SUPORTE_WHATSAPP).toBeUndefined();
    expect(
      parseServerEnv({ DATABASE_URL: "x", SUPORTE_WHATSAPP: "" }).SUPORTE_WHATSAPP,
    ).toBeUndefined();
    expect(
      parseServerEnv({ DATABASE_URL: "x", SUPORTE_WHATSAPP: "5511999999999" }).SUPORTE_WHATSAPP,
    ).toBe("5511999999999");
    for (const ruim of ["(11) 99999-9999", "+5511999999999", "11999999999", "55119999999990000"]) {
      expect(() => parseServerEnv({ DATABASE_URL: "x", SUPORTE_WHATSAPP: ruim })).toThrow(
        /SUPORTE_WHATSAPP/,
      );
    }
  });

  it("VAPID: opcionais, vazio conta como não configurado e formato conferido", () => {
    const base = { DATABASE_URL: "x" };
    expect(parseServerEnv(base).VAPID_PUBLIC_KEY).toBeUndefined();
    expect(parseServerEnv({ ...base, VAPID_PRIVATE_KEY: "" }).VAPID_PRIVATE_KEY).toBeUndefined();
    const ok = parseServerEnv({
      ...base,
      VAPID_PUBLIC_KEY: "B".repeat(87),
      VAPID_PRIVATE_KEY: "a".repeat(43),
      VAPID_SUBJECT: "mailto:contato@exemplo.com",
    });
    expect(ok.VAPID_SUBJECT).toBe("mailto:contato@exemplo.com");
    expect(() => parseServerEnv({ ...base, VAPID_SUBJECT: "contato@exemplo.com" })).toThrow(
      /VAPID_SUBJECT/,
    );
    expect(() => parseServerEnv({ ...base, VAPID_PUBLIC_KEY: "curta" })).toThrow(
      /VAPID_PUBLIC_KEY/,
    );
  });
});
