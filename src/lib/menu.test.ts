import { describe, expect, it } from "vitest";
import type { Produto } from "./types";
import { selecionarNovidades } from "./menu";

function produto(id: string, patch: Partial<Produto> = {}): Produto {
  return {
    id,
    categoria_id: "c1",
    nome: `Produto ${id}`,
    descricao: null,
    preco: 10,
    preco_promocional: null,
    imagem_url: `https://exemplo.com/${id}.webp`,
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
    modelo_3d_glb_url: null,
    modelo_3d_usdz_url: null,
    largura_real_cm: null,
    altura_real_cm: null,
    profundidade_real_cm: null,
    escala_3d: 1,
    hotspots_json: [],
    modelo_3d_ativo: false,
    created_at: "2026-12-17T16:42:00Z",
    updated_at: "2026-12-17T16:42:00Z",
    adicionais: [],
    ...patch,
  };
}

describe("selecionarNovidades", () => {
  it("prioriza experiências 3D ativas e depois os itens mais recentes", () => {
    const lista = selecionarNovidades([
      produto("antigo", { ordem: 1 }),
      produto("novo", { ordem: 2, created_at: "2026-12-20T10:00:00Z" }),
      produto("3d", {
        ordem: 99,
        modelo_3d_ativo: true,
        modelo_3d_glb_url: "https://exemplo.com/3d.glb",
      }),
    ]);
    expect(lista.map((item) => item.id)).toEqual(["3d", "novo", "antigo"]);
  });

  it("não inclui produtos ocultos e respeita o limite", () => {
    const lista = selecionarNovidades(
      [
        produto("a", { ordem: 2 }),
        produto("b", { ordem: 1, ativo: false }),
        produto("c", { ordem: 0 }),
      ],
      1,
    );
    expect(lista.map((item) => item.id)).toEqual(["c"]);
    expect(selecionarNovidades([])).toEqual([]);
  });
});
