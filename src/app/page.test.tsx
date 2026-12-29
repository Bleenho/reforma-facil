// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SegmentPicker } from "./segment-picker";

vi.mock("@/server/catalog/catalog", () => ({ listActiveCatalog: vi.fn().mockResolvedValue([]) }));
vi.mock("@/server/auth/session", () => ({
  getSessionUser: vi.fn().mockResolvedValue(null),
  homeFor: vi.fn(),
}));

const catalog = [
  {
    slug: "reforma",
    nome: "Reforma",
    descricao: null,
    subsegmentos: [
      { slug: "pintura", nome: "Pintura", descricao: null },
      { slug: "alvenaria", nome: "Alvenaria", descricao: "pedreiro, muro" },
    ],
  },
  { slug: "frete", nome: "Frete", descricao: null, subsegmentos: [] },
];

describe("escolha de segmento e subsegmento (página inicial)", () => {
  it("mostra os segmentos e, ao escolher um, os subsegmentos com link para o pedido", () => {
    render(<SegmentPicker catalog={catalog} />);
    expect(screen.queryByRole("link", { name: /Pintura/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reforma" }));
    expect(screen.getByRole("button", { name: "Reforma" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: /Pintura/ })).toHaveAttribute(
      "href",
      "/orcamento?segmento=reforma&subsegmento=pintura",
    );
    expect(screen.getByText("pedreiro, muro")).toBeInTheDocument();
  });

  it("segmento sem subsegmentos mostra aviso; catálogo vazio também", () => {
    const { unmount } = render(<SegmentPicker catalog={catalog} />);
    fireEvent.click(screen.getByRole("button", { name: "Frete" }));
    expect(screen.getByText("Ainda não há opções disponíveis aqui.")).toBeInTheDocument();
    unmount();
    render(<SegmentPicker catalog={[]} />);
    expect(screen.getByText("Ainda não há serviços disponíveis.")).toBeInTheDocument();
  });
});

describe("home pública", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("abre mesmo sem variáveis de ambiente (container sem configuração)", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const { default: Home } = await import("./page");

    await expect(Home()).resolves.toBeDefined();
  });
});
