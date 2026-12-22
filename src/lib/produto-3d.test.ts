import { describe, expect, it } from "vitest";
import {
  calcularEscalaModelo,
  dimensoesProduto,
  dimensoesVerificadas,
  parseHotspots,
  produtoTemModelo3d,
  rotuloDimensoes,
  serializarHotspots,
} from "./produto-3d";
import type { Produto } from "./types";

const baseProduto: Produto = {
  id: "p1",
  categoria_id: "c1",
  nome: "Picanha",
  descricao: null,
  preco: 100,
  preco_promocional: null,
  imagem_url: null,
  galeria: [],
  ingredientes: [],
  disponivel: true,
  destaque: false,
  tempo_preparo_min: null,
  ordem: 0,
  ativo: true,
  min_adicionais: 0,
  max_adicionais: 20,
  estoque: null,
  modelo_3d_glb_url: "https://exemplo.com/modelo.glb",
  modelo_3d_usdz_url: null,
  largura_real_cm: 30,
  altura_real_cm: 8,
  profundidade_real_cm: 22,
  escala_3d: 1,
  hotspots_json: [],
  modelo_3d_ativo: true,
  created_at: "",
  updated_at: "",
  adicionais: [],
};

describe("produto-3d", () => {
  it("considera modelo 3D apenas quando ativo e com arquivo", () => {
    expect(produtoTemModelo3d(baseProduto)).toBe(true);
    expect(produtoTemModelo3d({ ...baseProduto, modelo_3d_ativo: false })).toBe(false);
    expect(
      produtoTemModelo3d({
        ...baseProduto,
        modelo_3d_glb_url: null,
        modelo_3d_usdz_url: null,
      }),
    ).toBe(false);
  });

  it("só considera dimensões verificadas quando as três medidas são positivas", () => {
    expect(dimensoesVerificadas(baseProduto)).toBe(true);
    expect(dimensoesProduto(baseProduto)).toEqual({ largura: 30, altura: 8, profundidade: 22 });
    expect(dimensoesVerificadas({ ...baseProduto, altura_real_cm: null })).toBe(false);
    expect(dimensoesVerificadas({ ...baseProduto, largura_real_cm: 0 })).toBe(false);
  });

  it("formata o rótulo de dimensões em centímetros", () => {
    expect(rotuloDimensoes(baseProduto)).toBe("30 × 22 × 8 cm (L × P × A)");
    expect(rotuloDimensoes({ ...baseProduto, profundidade_real_cm: 22.5 })).toBe(
      "30 × 22,5 × 8 cm (L × P × A)",
    );
    expect(rotuloDimensoes({ ...baseProduto, profundidade_real_cm: null })).toBeNull();
  });

  it("normaliza a escala 1:1 a partir da largura real quando o modelo tem dimensões", () => {
    const resultado = calcularEscalaModelo({
      dimensoesModelo: { x: 2, y: 0.5, z: 1.5 },
      dimensoesReais: { largura: 30, altura: 8, profundidade: 22 },
      escalaAjuste: 1,
    });
    expect(resultado).toEqual({ escala: 0.15, normalizado: true });

    const comAjuste = calcularEscalaModelo({
      dimensoesModelo: { x: 2, y: 0.5, z: 1.5 },
      dimensoesReais: { largura: 30, altura: 8, profundidade: 22 },
      escalaAjuste: 2,
    });
    expect(comAjuste.escala).toBe(0.3);
  });

  it("usa a escala manual quando não há dimensões completas", () => {
    expect(
      calcularEscalaModelo({
        dimensoesModelo: { x: 2, y: 0.5, z: 1.5 },
        dimensoesReais: null,
        escalaAjuste: 1.5,
      }),
    ).toEqual({ escala: 1.5, normalizado: false });
  });

  it("descarta hotspots inválidos e preserva os válidos", () => {
    const hotspots = parseHotspots([
      { titulo: "Queijo artesanal", descricao: "Derretido", posicao: "0.1, 0.2, 0.3" },
      { titulo: "Sem posição" },
      { titulo: "Pão brioche", posicao: "invalido" },
      { id: "h3", titulo: "Molho especial", posicao: "0.4 0.5 0.6", normal: "0 1 0" },
    ]);
    expect(hotspots).toHaveLength(2);
    expect(hotspots[0]).toMatchObject({
      titulo: "Queijo artesanal",
      posicao: "0.1 0.2 0.3",
      descricao: "Derretido",
    });
    expect(hotspots[1]?.id).toBe("h3");
    expect(hotspots[1]?.normal).toBe("0 1 0");

    const serializados = serializarHotspots(hotspots);
    expect(serializados).toHaveLength(2);
  });
});
