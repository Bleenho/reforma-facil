import { describe, expect, it } from "vitest";
import { decideAccess, type SessionUser } from "./session";

const user = (role: SessionUser["role"], mustChangePassword = false): SessionUser => ({
  id: "1",
  name: "Teste",
  email: "t@exemplo.com",
  role,
  mustChangePassword,
});

describe("decideAccess", () => {
  it("sem sessão manda para o login do perfil exigido", () => {
    expect(decideAccess(null, "dono")).toEqual({ kind: "unauthenticated", loginPath: "/entrar" });
    expect(decideAccess(null, "prestador")).toEqual({
      kind: "unauthenticated",
      loginPath: "/entrar",
    });
    expect(decideAccess(null, "cliente")).toEqual({
      kind: "unauthenticated",
      loginPath: "/cliente/entrar",
    });
  });

  it("papel certo passa; papel errado é negado", () => {
    expect(decideAccess(user("dono"), "dono").kind).toBe("ok");
    expect(decideAccess(user("prestador"), "dono").kind).toBe("forbidden");
    expect(decideAccess(user("cliente"), "dono").kind).toBe("forbidden");
    expect(decideAccess(user("cliente"), ["prestador", "dono"]).kind).toBe("forbidden");
    expect(decideAccess(user("prestador"), ["prestador", "dono"]).kind).toBe("ok");
  });

  it("troca de senha pendente bloqueia tudo menos a tela de troca", () => {
    expect(decideAccess(user("dono", true), "dono")).toEqual({ kind: "must-change-password" });
    expect(
      decideAccess(user("dono", true), "dono", { allowPendingPasswordChange: true }).kind,
    ).toBe("ok");
  });
});
