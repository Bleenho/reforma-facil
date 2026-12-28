// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { parseDateOnly } from "@/lib/dates";
import { PlanoPagamentoField } from "./plano-pagamento-field";
import { PlanoPagamentoView } from "./plano-pagamento-view";

const plain = (el: HTMLElement) => el.textContent!.replace(/\s/g, " ");

describe("exibição do plano", () => {
  it("mostra Entrada, parcela com data e conclusão em reais", () => {
    render(
      <PlanoPagamentoView
        valorCentavos={150000}
        parcelas={[
          { tipo: "entrada", valorCentavos: 50000, venceEm: null },
          { tipo: "intermediaria", valorCentavos: 50000, venceEm: parseDateOnly("2027-01-10") },
          { tipo: "conclusao", valorCentavos: 50000, venceEm: null },
        ]}
      />,
    );
    const view = screen.getByTestId("plano-pagamento");
    expect(plain(view)).toContain("Entrada");
    expect(plain(view)).toContain("R$ 500,00");
    expect(plain(view)).toContain("10/01/2027");
    expect(plain(view)).toContain("Na conclusão");
  });

  it("sem plano (orçamento antigo): à vista na conclusão", () => {
    render(<PlanoPagamentoView valorCentavos={150000} parcelas={[]} />);
    expect(plain(screen.getByTestId("plano-pagamento"))).toContain("À vista na conclusão");
    expect(plain(screen.getByTestId("plano-pagamento"))).toContain("R$ 1.500,00");
  });
});

describe("campo do plano (calcula total e restante na tela)", () => {
  function setup() {
    render(
      <>
        <input id="orc-valor" aria-label="valor" />
        <PlanoPagamentoField name="plano" valorInputId="orc-valor" />
      </>,
    );
    const plano = () => (document.querySelector('input[name="plano"]') as HTMLInputElement).value;
    return { plano };
  }

  it("à vista não manda plano", () => {
    const { plano } = setup();
    expect(plano()).toBe("");
  });

  it("modelo entrada + restante usa o valor digitado e soma certo", () => {
    const { plano } = setup();
    fireEvent.input(screen.getByLabelText("valor"), { target: { value: "1.000,00" } });
    fireEvent.change(screen.getByLabelText("Modelo"), { target: { value: "entrada_restante" } });
    const resumo = screen.getByTestId("plano-resumo");
    expect(plain(resumo)).toContain("R$ 1.000,00");
    expect(plain(resumo)).toContain("nada sobra nem falta");
    const parcelas = JSON.parse(plano()) as { tipo: string; valorCentavos: number }[];
    expect(parcelas.map((p) => p.tipo)).toEqual(["entrada", "conclusao"]);
    expect(parcelas.reduce((s, p) => s + p.valorCentavos, 0)).toBe(100000);
  });

  it("ajustar a entrada mostra o que falta ou passou", () => {
    setup();
    fireEvent.input(screen.getByLabelText("valor"), { target: { value: "1.000,00" } });
    fireEvent.change(screen.getByLabelText("Modelo"), { target: { value: "entrada_restante" } });
    const entrada = document.getElementById("plano-v-0") as HTMLInputElement;
    fireEvent.change(entrada, { target: { value: "200,00" } });
    // 200 + 700 = 900: faltam 100
    expect(plain(screen.getByTestId("plano-resumo"))).toContain("Falta distribuir R$ 100,00");
    fireEvent.change(entrada, { target: { value: "400,00" } });
    expect(plain(screen.getByTestId("plano-resumo"))).toContain("Passou R$ 100,00");
  });

  it("valor incompleto vai como inválido para o servidor recusar", () => {
    const { plano } = setup();
    fireEvent.input(screen.getByLabelText("valor"), { target: { value: "1.000,00" } });
    fireEvent.change(screen.getByLabelText("Modelo"), { target: { value: "entrada_restante" } });
    fireEvent.change(document.getElementById("plano-v-0") as HTMLInputElement, {
      target: { value: "abc" },
    });
    expect(plano()).toBe("invalido");
  });

  it("modelo com parcelas cria as linhas e deixa acrescentar e tirar parcela do meio", () => {
    setup();
    fireEvent.input(screen.getByLabelText("valor"), { target: { value: "3.000,00" } });
    fireEvent.change(screen.getByLabelText("Modelo"), { target: { value: "entrada_parcelas" } });
    expect(screen.getAllByRole("button", { name: "Tirar" })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "+ Outra parcela" }));
    expect(screen.getAllByRole("button", { name: "Tirar" })).toHaveLength(3);
    fireEvent.click(screen.getAllByRole("button", { name: "Tirar" })[0]!);
    expect(screen.getAllByRole("button", { name: "Tirar" })).toHaveLength(2);
  });
});
