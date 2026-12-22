import { describe, expect, it } from "vitest";
import {
  boundsDeItens,
  boundsDoSetor,
  cantosItem,
  detectarColisoes,
  distanciaEnquadramento,
  idsComAlerta,
  limitar,
  MARGEM_CIRCULACAO_PADRAO,
  mesaPublicaSelecionavel,
  nomeUnicoMesa,
  normalizarRotacao,
  ROTULO_MOTIVO_MESA,
  slugify,
  snapGrade,
  STATUS_MESA_SALAO,
} from "./salao";
import {
  DEMO_ELEMENTOS,
  DEMO_MESAS,
  DEMO_SETORES,
  gerarLayoutDemonstrativoEspacado,
} from "./layout-demo";
import type { ElementoSalao, Mesa, MesaSalaoPublica, SalaoAdminSnapshot } from "./types";

describe("salao helpers", () => {
  it("normaliza rotação para 0..360", () => {
    expect(normalizarRotacao(-90)).toBe(270);
    expect(normalizarRotacao(450)).toBe(90);
    expect(normalizarRotacao(Number.NaN)).toBe(0);
  });

  it("faz snap de grade e limita valores", () => {
    expect(snapGrade(1.13)).toBe(1.25);
    expect(snapGrade(1.1)).toBe(1);
    expect(limitar(999, 0, 16)).toBe(16);
    expect(limitar(-5, 0, 16)).toBe(0);
    expect(limitar(Number.NaN, 0, 16)).toBe(0);
  });

  it("gera slug sem acentos", () => {
    expect(slugify("Salão Principal")).toBe("salao-principal");
    expect(slugify("  Área VIP  ")).toBe("area-vip");
  });

  it("gera nome único para mesa duplicada", () => {
    expect(nomeUnicoMesa("Mesa 01", [{ nome: "Mesa 02" }])).toBe("Mesa 01");
    expect(nomeUnicoMesa("Mesa 01", [{ nome: "Mesa 01" }, { nome: "Mesa 01 2" }])).toBe(
      "Mesa 01 3",
    );
  });

  it("calcula cantos considerando rotação", () => {
    const cantos = cantosItem({
      posicao_x: 0,
      posicao_y: 0,
      rotacao: 90,
      largura: 2,
      profundidade: 1,
    });
    const xs = cantos.map((c) => c.x).sort((a, b) => a - b);
    const ys = cantos.map((c) => c.y).sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(-0.5, 5);
    expect(xs[3]).toBeCloseTo(0.5, 5);
    expect(ys[0]).toBeCloseTo(-1, 5);
    expect(ys[3]).toBeCloseTo(1, 5);
  });

  it("calcula bounds do salão e por setor", () => {
    const bounds = boundsDeItens([
      { posicao_x: 0, posicao_y: 0, rotacao: 0, largura: 2, profundidade: 2 },
      { posicao_x: 10, posicao_y: 6, rotacao: 0, largura: 2, profundidade: 2 },
    ]);
    expect(bounds.minX).toBe(-1);
    expect(bounds.maxX).toBe(11);
    expect(bounds.minY).toBe(-1);
    expect(bounds.maxY).toBe(7);
    expect(bounds.largura).toBe(12);
    expect(bounds.profundidade).toBe(8);

    const mesas = [
      {
        setor_id: "s1",
        posicao_x: 0,
        posicao_y: 0,
        rotacao: 0,
        largura: 1,
        profundidade: 1,
      },
    ] as Pick<Mesa, "setor_id" | "posicao_x" | "posicao_y" | "rotacao" | "largura" | "profundidade">[];
    const elementos = [
      {
        setor_id: "s2",
        posicao_x: 5,
        posicao_y: 5,
        rotacao: 0,
        largura: 2,
        profundidade: 2,
      },
    ] as Pick<
      ElementoSalao,
      "setor_id" | "posicao_x" | "posicao_y" | "rotacao" | "largura" | "profundidade"
    >[];
    expect(boundsDoSetor("s1", mesas, elementos)?.centroX).toBe(0);
    expect(boundsDoSetor("s2", mesas, elementos)?.centroX).toBe(5);
    expect(boundsDoSetor("s3", mesas, elementos)).toBeNull();
  });

  it("define selecionável apenas mesas disponíveis e cobre motivos", () => {
    const mesa = {
      status: "disponivel",
    } as MesaSalaoPublica;
    expect(mesaPublicaSelecionavel(mesa)).toBe(true);
    expect(mesaPublicaSelecionavel({ ...mesa, status: "indisponivel" })).toBe(false);
    expect(mesaPublicaSelecionavel({ ...mesa, status: "bloqueada" })).toBe(false);
    expect(STATUS_MESA_SALAO.disponivel.selecionavel).toBe(true);
    expect(ROTULO_MOTIVO_MESA.reservada).toBe("Mesa já reservada neste horário.");
  });

  it("detecta mesas próximas e aponta os ids envolvidos", () => {
    const base = {
      capacidade: 4,
      capacidade_min: 2,
      area: null,
      setor_id: null,
      formato: "redonda" as const,
      posicao_x: 0,
      posicao_y: 0,
      rotacao: 0,
      largura: 1.2,
      profundidade: 1.2,
      altura: 0.76,
      observacoes: null,
      bloqueada: false,
      motivo_bloqueio: null,
      ativa: true,
      versao: 1,
      created_at: "",
      updated_at: "",
    };
    const doc = {
      mesas: [
        { ...base, id: "m1", nome: "Mesa A", posicao_x: 0, posicao_y: 0 },
        { ...base, id: "m2", nome: "Mesa B", posicao_x: 2.0, posicao_y: 0 },
        { ...base, id: "m3", nome: "Mesa C", posicao_x: 8.0, posicao_y: 0 },
      ],
      elementos: [],
    };
    const alertas = detectarColisoes(doc, MARGEM_CIRCULACAO_PADRAO);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]?.categoria).toBe("mesa-mesa");
    const ids = idsComAlerta(alertas);
    expect(ids.has("mesa:m1")).toBe(true);
    expect(ids.has("mesa:m2")).toBe(true);
    expect(ids.has("mesa:m3")).toBe(false);
  });

  it("layout demonstrativo espaçado não possui alertas de proximidade", () => {
    expect(DEMO_SETORES).toHaveLength(3);
    expect(DEMO_MESAS).toHaveLength(11);
    expect(DEMO_ELEMENTOS.length).toBeGreaterThanOrEqual(40);
    const snapshot: SalaoAdminSnapshot = {
      setores: [],
      mesas: [],
      elementos: [],
      config: { mapa_3d_ativo: false, mapa_3d_layout_demonstrativo: true },
    };
    const layout = gerarLayoutDemonstrativoEspacado(snapshot);
    const alertas = detectarColisoes(
      { mesas: layout.mesas, elementos: layout.elementos },
      MARGEM_CIRCULACAO_PADRAO,
    );
    expect(alertas).toEqual([]);
  });

  it("preserva ids de mesas existentes ao aplicar layout espaçado", () => {
    const base = {
      capacidade: 4,
      capacidade_min: 2,
      area: null,
      setor_id: null,
      formato: "redonda" as const,
      posicao_x: 0,
      posicao_y: 0,
      rotacao: 0,
      largura: 1.2,
      profundidade: 1.2,
      altura: 0.76,
      observacoes: null,
      bloqueada: false,
      motivo_bloqueio: null,
      ativa: true,
      versao: 7,
      created_at: "",
      updated_at: "",
    };
    const snapshot: SalaoAdminSnapshot = {
      setores: DEMO_SETORES.map((setor, indice) => ({ ...setor, id: `s${indice}`, ativo: true })),
      mesas: [{ ...base, id: "mesa-original", nome: "Mesa 01" }],
      elementos: [
        {
          id: "elem-antigo",
          tipo: "planta",
          nome: "Antiga",
          setor_id: null,
          posicao_x: 0,
          posicao_y: 0,
          rotacao: 0,
          largura: 0.6,
          profundidade: 0.6,
          altura: 1.6,
          cor: null,
          ativo: true,
          ordem: 0,
          versao: 3,
        },
      ],
      config: { mapa_3d_ativo: false, mapa_3d_layout_demonstrativo: true },
    };
    const layout = gerarLayoutDemonstrativoEspacado(snapshot);
    const mesa01 = layout.mesas.find((mesa) => mesa.nome === "Mesa 01");
    expect(mesa01?.id).toBe("mesa-original");
    expect(mesa01?.versao).toBe(7);
    expect(mesa01?.posicao_x).toBe(2.6);
    expect(layout.idsElementosRemovidos).toEqual(["elem-antigo"]);
    expect(layout.elementos.some((elemento) => elemento.id === "elem-antigo")).toBe(false);
  });

  it("calcula distância de enquadramento maior para telas estreitas", () => {
    const paisagem = distanciaEnquadramento(24, 14, 1.8);
    const retrato = distanciaEnquadramento(24, 14, 0.6);
    expect(retrato).toBeGreaterThan(paisagem);
    expect(paisagem).toBeGreaterThan(10);
  });
});
