import { beforeEach, describe, expect, it, vi } from "vitest";
import { produtoFixture } from "@/test/fixtures";
import { salvarProduto } from "./api";

const mocks = vi.hoisted(() => ({
  anterior: null as Record<string, unknown> | null,
  ultimoRegistro: null as Record<string, unknown> | null,
  removerImagens: vi.fn().mockResolvedValue(undefined),
  removerModelos3d: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./image-upload", () => ({
  removerImagens: mocks.removerImagens,
}));

vi.mock("./model-upload", () => ({
  removerModelos3d: mocks.removerModelos3d,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mocks.anterior, error: null }),
        }),
      }),
      update: (registro: Record<string, unknown>) => ({
        eq: (_coluna: string, id: string) => ({
          select: () => ({
            single: async () => {
              mocks.ultimoRegistro = registro;
              return { data: { id, ...registro }, error: null };
            },
          }),
        }),
      }),
      insert: (registro: Record<string, unknown>) => ({
        select: () => ({
          single: async () => {
            mocks.ultimoRegistro = registro;
            return { data: { id: "produto-novo", ...registro }, error: null };
          },
        }),
      }),
    }),
  },
}));

describe("salvarProduto — persistência 3D e limpeza de arquivos", () => {
  beforeEach(() => {
    mocks.anterior = null;
    mocks.ultimoRegistro = null;
    mocks.removerImagens.mockClear();
    mocks.removerModelos3d.mockClear();
  });

  it("cadastra produto convencional com os campos 3D padrão", async () => {
    const salvo = await salvarProduto({
      nome: "Produto convencional",
      categoria_id: "cat-1",
      preco: 25,
    });
    expect(mocks.ultimoRegistro).toMatchObject({
      nome: "Produto convencional",
      preco: 25,
      modelo_3d_glb_url: null,
      modelo_3d_usdz_url: null,
      modelo_3d_ativo: false,
      hotspots_json: [],
      escala_3d: 1,
    });
    expect(salvo.id).toBe("produto-novo");
  });

  it("persiste GLB, USDZ, dimensões, escala e hotspots", async () => {
    const hotspots = [
      { id: "h1", titulo: "Queijo", descricao: "Derretido", posicao: "0 0.1 0", normal: null },
    ];
    await salvarProduto({
      ...produtoFixture(),
      nome: "Hambúrguer 3D",
      modelo_3d_glb_url: "https://exemplo.com/hamburger.glb",
      modelo_3d_usdz_url: "https://exemplo.com/hamburger.usdz",
      largura_real_cm: 12,
      altura_real_cm: 8,
      profundidade_real_cm: 12,
      escala_3d: 1.25,
      hotspots_json: hotspots,
      modelo_3d_ativo: true,
    });
    expect(mocks.ultimoRegistro).toMatchObject({
      modelo_3d_glb_url: "https://exemplo.com/hamburger.glb",
      modelo_3d_usdz_url: "https://exemplo.com/hamburger.usdz",
      largura_real_cm: 12,
      altura_real_cm: 8,
      profundidade_real_cm: 12,
      escala_3d: 1.25,
      hotspots_json: hotspots,
      modelo_3d_ativo: true,
    });
  });

  it("substitui o modelo antigo e remove apenas o arquivo que saiu do cadastro", async () => {
    mocks.anterior = {
      imagem_url: null,
      galeria: [],
      modelo_3d_glb_url: "https://exemplo.com/antigo.glb",
      modelo_3d_usdz_url: "https://exemplo.com/antigo.usdz",
    };
    await salvarProduto({
      ...produtoFixture(),
      id: "produto-1",
      modelo_3d_glb_url: "https://exemplo.com/novo.glb",
      modelo_3d_usdz_url: "https://exemplo.com/antigo.usdz",
      modelo_3d_ativo: true,
      largura_real_cm: 30,
      altura_real_cm: 8,
      profundidade_real_cm: 26,
      escala_3d: 1,
      hotspots_json: [],
    });
    expect(mocks.removerModelos3d).toHaveBeenCalledWith(["https://exemplo.com/antigo.glb"]);
    expect(mocks.removerImagens).not.toHaveBeenCalled();
  });

  it("remove modelo desativando a experiência 3D e apaga os arquivos antigos", async () => {
    mocks.anterior = {
      imagem_url: null,
      galeria: [],
      modelo_3d_glb_url: "https://exemplo.com/antigo.glb",
      modelo_3d_usdz_url: "https://exemplo.com/antigo.usdz",
    };
    await salvarProduto({
      ...produtoFixture(),
      id: "produto-1",
      modelo_3d_glb_url: null,
      modelo_3d_usdz_url: null,
      modelo_3d_ativo: false,
      largura_real_cm: 30,
      altura_real_cm: 8,
      profundidade_real_cm: 26,
      escala_3d: 1,
      hotspots_json: [],
    });
    expect(mocks.ultimoRegistro).toMatchObject({
      modelo_3d_glb_url: null,
      modelo_3d_usdz_url: null,
      modelo_3d_ativo: false,
    });
    expect(mocks.removerModelos3d).toHaveBeenCalledWith([
      "https://exemplo.com/antigo.glb",
      "https://exemplo.com/antigo.usdz",
    ]);
  });
});
