// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("página inicial", () => {
  it("mostra o nome do app e o aviso de em breve", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1, name: "De Forma Fácil" })).toBeInTheDocument();
    expect(screen.getByText(/em breve/i)).toBeInTheDocument();
  });
});
