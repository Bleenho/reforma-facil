import { describe, expect, it } from "vitest";
import {
  formatDocumento,
  formatPhone,
  isValidCnpj,
  isValidCpf,
  normalizeDocumento,
  normalizePhone,
  whatsappUrl,
} from "./br";

describe("telefone", () => {
  it("normaliza para DDI 55, só dígitos", () => {
    expect(normalizePhone("(11) 98765-4321")).toBe("5511987654321");
    expect(normalizePhone("11 3456-7890")).toBe("551134567890");
    expect(normalizePhone("+55 21 99876-5432")).toBe("5521998765432");
    expect(normalizePhone("021 99876-5432")).toBe("5521998765432");
  });

  it("recusa telefone inválido", () => {
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("(11) 88765-4321")).toBeNull(); // celular sem o 9
    expect(normalizePhone("+1 202 555 0100")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });

  it("formata para exibir", () => {
    expect(formatPhone("5511987654321")).toBe("(11) 98765-4321");
    expect(formatPhone("551134567890")).toBe("(11) 3456-7890");
  });

  it("monta o link do WhatsApp com a mensagem codificada", () => {
    expect(whatsappUrl("5511987654321", "Olá! Seu convite: https://x.com/convite/a b&c")).toBe(
      "https://wa.me/5511987654321?text=Ol%C3%A1!%20Seu%20convite%3A%20https%3A%2F%2Fx.com%2Fconvite%2Fa%20b%26c",
    );
  });
});

describe("CPF e CNPJ", () => {
  it("valida dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false);
  });

  it("normaliza e formata", () => {
    expect(normalizeDocumento("529.982.247-25")).toBe("52998224725");
    expect(normalizeDocumento("11222333000181")).toBe("11222333000181");
    expect(normalizeDocumento("123")).toBeNull();
    expect(formatDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatDocumento("11222333000181")).toBe("11.222.333/0001-81");
  });
});
