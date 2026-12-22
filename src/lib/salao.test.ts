import { describe, expect, it } from "vitest";
import {
  boundsDeItens,
  boundsDoSetor,
  cantosItem,
  limitar,
  mesaPublicaSelecionavel,
  nomeUnicoMesa,
  normalizarRotacao,
  ROTULO_MOTIVO_MESA,
  slugify,
  snapGrade,
  STATUS_MESA_SALAO,
} from "./salao";
import type { ElementoSalao, Mesa, MesaSalaoPublica } from "./types";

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
});
