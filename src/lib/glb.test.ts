import { describe, expect, it } from "vitest";
import { dimensoesDeGlb } from "./glb";

function chunk(tipo: number, dados: Uint8Array): Uint8Array {
  const tamanho = Math.ceil(dados.length / 4) * 4;
  const preenchido = new Uint8Array(tamanho);
  preenchido.fill(tipo === 0x4e4f534a ? 0x20 : 0);
  preenchido.set(dados);
  const saida = new Uint8Array(8 + tamanho);
  const view = new DataView(saida.buffer);
  view.setUint32(0, tamanho, true);
  view.setUint32(4, tipo, true);
  saida.set(preenchido, 8);
  return saida;
}

function montarGlb(json: Record<string, unknown>, binario?: Uint8Array): ArrayBuffer {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const partes = [chunk(0x4e4f534a, jsonBytes)];
  if (binario) partes.push(chunk(0x004e4942, binario));
  const total = 12 + partes.reduce((soma, parte) => soma + parte.length, 0);
  const saida = new Uint8Array(total);
  const view = new DataView(saida.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  let offset = 12;
  for (const parte of partes) {
    saida.set(parte, offset);
    offset += parte.length;
  }
  return saida.buffer;
}

const GLB_SIMPLES = {
  asset: { version: "2.0" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  accessors: [{ componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0.12, 0.08, 0.12] }],
};

describe("dimensoesDeGlb", () => {
  it("lê as dimensões reais (em metros) pelo min/max do accessor", () => {
    const dims = dimensoesDeGlb(montarGlb(GLB_SIMPLES));
    expect(dims).not.toBeNull();
    expect(dims!.x).toBeCloseTo(0.12, 6);
    expect(dims!.y).toBeCloseTo(0.08, 6);
    expect(dims!.z).toBeCloseTo(0.12, 6);
  });

  it("aplica transformações de escala e translação do nó", () => {
    const glb = montarGlb({
      ...GLB_SIMPLES,
      nodes: [{ mesh: 0, translation: [1, 2, 3], scale: [2, 2, 2] }],
    });
    const dims = dimensoesDeGlb(glb);
    expect(dims!.x).toBeCloseTo(0.24, 6);
    expect(dims!.y).toBeCloseTo(0.16, 6);
    expect(dims!.z).toBeCloseTo(0.24, 6);
  });

  it("calcula pela geometria binária quando o accessor não informa min/max", () => {
    const posicoes = new Float32Array([
      0, 0, 0,
      0.3, 0, 0,
      0, 0.1, 0.2,
    ]);
    const glb = montarGlb(
      {
        asset: { version: "2.0" },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
        accessors: [
          { componentType: 5126, count: 3, type: "VEC3", bufferView: 0, byteOffset: 0 },
        ],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: posicoes.byteLength }],
      },
      new Uint8Array(posicoes.buffer),
    );
    const dims = dimensoesDeGlb(glb);
    expect(dims).not.toBeNull();
    expect(dims!.x).toBeCloseTo(0.3, 6);
    expect(dims!.y).toBeCloseTo(0.1, 6);
    expect(dims!.z).toBeCloseTo(0.2, 6);
  });

  it("retorna null para arquivo inválido ou sem geometria", () => {
    expect(dimensoesDeGlb(new ArrayBuffer(4))).toBeNull();
    expect(dimensoesDeGlb(new TextEncoder().encode("nao e glb").buffer as ArrayBuffer)).toBeNull();
    expect(
      dimensoesDeGlb(
        montarGlb({
          asset: { version: "2.0" },
          scene: 0,
          scenes: [{ nodes: [] }],
          nodes: [],
        }),
      ),
    ).toBeNull();
  });
});
