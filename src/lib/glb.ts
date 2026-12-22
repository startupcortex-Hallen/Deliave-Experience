import { Matrix4, Quaternion, Vector3 } from "three";

export type DimensoesModelo3D = { x: number; y: number; z: number };

type GltfNode = {
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
};

type GltfAccessor = {
  min?: number[];
  max?: number[];
  bufferView?: number;
  byteOffset?: number;
  componentType?: number;
  count?: number;
  type?: string;
};

type GltfJson = {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: GltfNode[];
  meshes?: { primitives?: { attributes?: { POSITION?: number } }[] }[];
  accessors?: GltfAccessor[];
  bufferViews?: { buffer?: number; byteOffset?: number; byteLength?: number; byteStride?: number }[];
};

function matrizDoNo(no: GltfNode): Matrix4 {
  const matriz = new Matrix4();
  if (Array.isArray(no.matrix) && no.matrix.length === 16) {
    matriz.fromArray(no.matrix);
    return matriz;
  }
  const posicao = new Vector3(
    no.translation?.[0] ?? 0,
    no.translation?.[1] ?? 0,
    no.translation?.[2] ?? 0,
  );
  const rotacao = new Quaternion(
    no.rotation?.[0] ?? 0,
    no.rotation?.[1] ?? 0,
    no.rotation?.[2] ?? 0,
    no.rotation?.[3] ?? 1,
  );
  const escala = new Vector3(
    no.scale?.[0] ?? 1,
    no.scale?.[1] ?? 1,
    no.scale?.[2] ?? 1,
  );
  return matriz.compose(posicao, rotacao, escala);
}

function limitesDoAccessor(
  json: GltfJson,
  binario: Uint8Array | null,
  indice: number | undefined,
): { min: [number, number, number]; max: [number, number, number] } | null {
  if (indice === undefined) return null;
  const accessor = json.accessors?.[indice];
  if (!accessor) return null;
  if (
    Array.isArray(accessor.min) &&
    Array.isArray(accessor.max) &&
    accessor.min.length >= 3 &&
    accessor.max.length >= 3
  ) {
    const min = accessor.min.slice(0, 3).map(Number);
    const max = accessor.max.slice(0, 3).map(Number);
    if ([...min, ...max].every((valor) => Number.isFinite(valor))) {
      return {
        min: [min[0] ?? 0, min[1] ?? 0, min[2] ?? 0],
        max: [max[0] ?? 0, max[1] ?? 0, max[2] ?? 0],
      };
    }
  }
  if (!binario || accessor.componentType !== 5126 || accessor.type !== "VEC3") return null;
  const view = accessor.bufferView !== undefined ? json.bufferViews?.[accessor.bufferView] : null;
  if (!view) return null;
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? 12;
  const total = Math.min(accessor.count ?? 0, 200000);
  if (total <= 0 || base < 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  const data = new DataView(binario.buffer, binario.byteOffset, binario.byteLength);
  for (let i = 0; i < total; i += 1) {
    const offset = base + i * stride;
    if (offset + 12 > binario.byteLength) break;
    const x = data.getFloat32(offset, true);
    const y = data.getFloat32(offset + 4, true);
    const z = data.getFloat32(offset + 8, true);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

export function dimensoesDeGlb(buffer: ArrayBuffer): DimensoesModelo3D | null {
  try {
    if (buffer.byteLength < 20) return null;
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x46546c67) return null;
    if (view.getUint32(4, true) !== 2) return null;
    let offset = 12;
    let json: GltfJson | null = null;
    let binario: Uint8Array | null = null;
    while (offset + 8 <= buffer.byteLength) {
      const tamanho = view.getUint32(offset, true);
      const tipo = view.getUint32(offset + 4, true);
      const inicio = offset + 8;
      if (inicio + tamanho > buffer.byteLength) break;
      if (tipo === 0x4e4f534a) {
        const texto = new TextDecoder().decode(new Uint8Array(buffer, inicio, tamanho));
        json = JSON.parse(texto) as GltfJson;
      } else if (tipo === 0x004e4942) {
        binario = new Uint8Array(buffer, inicio, tamanho);
      }
      offset = inicio + tamanho;
    }
    if (!json) return null;

    const minimo = new Vector3(Infinity, Infinity, Infinity);
    const maximo = new Vector3(-Infinity, -Infinity, -Infinity);
    const nodes = json.nodes ?? [];
    const visitados = new Set<number>();

    const visitar = (indice: number, pai: Matrix4) => {
      if (visitados.has(indice)) return;
      visitados.add(indice);
      const no = nodes[indice];
      if (!no) return;
      const mundo = pai.clone().multiply(matrizDoNo(no));
      if (no.mesh !== undefined) {
        const mesh = json?.meshes?.[no.mesh];
        for (const primitiva of mesh?.primitives ?? []) {
          const limites = limitesDoAccessor(json, binario, primitiva.attributes?.POSITION);
          if (!limites) continue;
          for (const x of [limites.min[0], limites.max[0]]) {
            for (const y of [limites.min[1], limites.max[1]]) {
              for (const z of [limites.min[2], limites.max[2]]) {
                const ponto = new Vector3(x, y, z).applyMatrix4(mundo);
                minimo.min(ponto);
                maximo.max(ponto);
              }
            }
          }
        }
      }
      for (const filho of no.children ?? []) {
        visitar(filho, mundo);
        visitados.delete(filho);
      }
    };

    const raizes = json.scenes?.[json.scene ?? 0]?.nodes ?? nodes.map((_, indice) => indice);
    const identidade = new Matrix4();
    for (const raiz of raizes) visitar(raiz, identidade);
    if (!Number.isFinite(minimo.x) || !Number.isFinite(maximo.x)) return null;
    const dimensoes = {
      x: maximo.x - minimo.x,
      y: maximo.y - minimo.y,
      z: maximo.z - minimo.z,
    };
    if (![dimensoes.x, dimensoes.y, dimensoes.z].every((valor) => Number.isFinite(valor) && valor > 0)) {
      return null;
    }
    return dimensoes;
  } catch {
    return null;
  }
}

const cacheDimensoes = new Map<string, Promise<DimensoesModelo3D | null>>();

export function obterDimensoesModelo(url: string): Promise<DimensoesModelo3D | null> {
  const existente = cacheDimensoes.get(url);
  if (existente) return existente;
  const promessa = fetch(url, { mode: "cors" })
    .then((resposta) => {
      if (!resposta.ok) throw new Error("Falha ao ler o modelo.");
      return resposta.arrayBuffer();
    })
    .then((buffer) => dimensoesDeGlb(buffer))
    .catch(() => {
      cacheDimensoes.delete(url);
      return null;
    });
  cacheDimensoes.set(url, promessa);
  return promessa;
}
