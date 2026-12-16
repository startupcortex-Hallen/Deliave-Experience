import { describe, expect, it } from "vitest";
import { estoqueBaixo, estoqueDisponivel, rotuloEstoque } from "./stock";

describe("estoque", () => {
  it("trata estoque nulo como ilimitado", () => {
    expect(estoqueDisponivel(null)).toBe(true);
    expect(estoqueBaixo(null)).toBe(false);
    expect(rotuloEstoque(null)).toBeNull();
  });

  it("bloqueia quando o estoque chega a zero", () => {
    expect(estoqueDisponivel(0)).toBe(false);
    expect(rotuloEstoque(0)).toBe("Sem estoque");
  });

  it("sinaliza estoque baixo até 5 unidades", () => {
    expect(estoqueBaixo(1)).toBe(true);
    expect(estoqueBaixo(5)).toBe(true);
    expect(estoqueBaixo(6)).toBe(false);
    expect(rotuloEstoque(3)).toBe("Últimas 3 un.");
    expect(rotuloEstoque(8)).toBe("8 em estoque");
  });
});
