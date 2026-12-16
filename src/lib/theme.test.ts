import { describe, expect, it } from "vitest";
import { estiloTema, luminancia, textoSobre, validarHex } from "./theme";

describe("theme", () => {
  it("valida cores hexadecimais", () => {
    expect(validarHex("#B18A4A")).toBe(true);
    expect(validarHex("#b18a4a")).toBe(true);
    expect(validarHex("B18A4A")).toBe(false);
    expect(validarHex("#FFF")).toBe(false);
  });

  it("escolhe texto legível sobre a cor", () => {
    expect(textoSobre("#E9DFC9")).toBe("#171715");
    expect(textoSobre("#171715")).toBe("#E9DFC9");
    expect(textoSobre("#B18A4A")).toBe("#171715");
    expect(luminancia("#FFFFFF")).toBeGreaterThan(luminancia("#000000"));
  });

  it("gera variáveis de tema com fallback Deliave", () => {
    const estilo = estiloTema({
      cor_primaria: "#B18A4A",
      cor_secundaria: "#70452F",
      cor_destaque: "#B18A4A",
      cor_fundo: "#171715",
      cor_texto: "#E9DFC9",
      tipografia: "bebas_figtree",
    }) as Record<string, string>;
    expect(estilo["--app-primary"]).toBe("#B18A4A");
    expect(estilo["--app-background"]).toBe("#171715");
    expect(estilo["--app-font-display"]).toContain("Bebas Neue");

    const invalido = estiloTema({
      cor_primaria: "vermelho",
      cor_secundaria: "madeira",
      cor_destaque: "ouro",
      cor_fundo: "carvao",
      cor_texto: "creme",
      tipografia: "desconhecida",
    }) as Record<string, string>;
    expect(invalido["--app-primary"]).toBe("#B18A4A");
    expect(invalido["--app-background"]).toBe("#171715");
    expect(invalido["--app-foreground"]).toBe("#E9DFC9");
    expect(invalido["--app-font-display"]).toContain("Bebas Neue");
  });
});
