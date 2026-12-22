import type { Hotspot3D, Produto } from "./types";

export const LIMITE_MODELO_3D_MB = 25;

export type DimensoesProduto = {
  largura: number;
  altura: number;
  profundidade: number;
};

type Produto3DCampos = Pick<
  Produto,
  | "modelo_3d_glb_url"
  | "modelo_3d_usdz_url"
  | "modelo_3d_ativo"
  | "largura_real_cm"
  | "altura_real_cm"
  | "profundidade_real_cm"
>;

function texto(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return limpo ? limpo : null;
}

function numeroPositivo(valor: unknown): number | null {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

export function normalizarPosicaoHotspot(valor: unknown): string | null {
  const bruto = texto(valor);
  if (!bruto) return null;
  const partes = bruto
    .replace(/,/g, " ")
    .split(/\s+/)
    .map((parte) => Number(parte));
  if (partes.length !== 3 || partes.some((parte) => !Number.isFinite(parte))) return null;
  return partes.map((parte) => Number(parte.toFixed(4))).join(" ");
}

export function parseHotspots(valor: unknown): Hotspot3D[] {
  let lista: unknown = valor;
  if (typeof lista === "string") {
    try {
      lista = JSON.parse(lista);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(lista)) return [];
  const hotspots: Hotspot3D[] = [];
  for (let indice = 0; indice < lista.length; indice += 1) {
    const item = lista[indice];
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const titulo = texto(row.titulo);
    const posicao = normalizarPosicaoHotspot(row.posicao);
    if (!titulo || !posicao) continue;
    const id = texto(row.id) ?? `hotspot-${indice + 1}`;
    hotspots.push({
      id,
      titulo,
      descricao: texto(row.descricao),
      posicao,
      normal: normalizarPosicaoHotspot(row.normal),
    });
  }
  return hotspots.slice(0, 50);
}

export function serializarHotspots(lista: Hotspot3D[]): Hotspot3D[] {
  return parseHotspots(
    lista.map((item, indice) => ({
      id: texto(item.id) ?? `hotspot-${indice + 1}`,
      titulo: item.titulo,
      descricao: item.descricao,
      posicao: item.posicao,
      normal: item.normal,
    })),
  );
}

export function produtoTemModelo3d(produto: Produto3DCampos): boolean {
  return Boolean(
    produto.modelo_3d_ativo && (produto.modelo_3d_glb_url || produto.modelo_3d_usdz_url),
  );
}

export function produtoTemGlb(produto: Produto3DCampos): boolean {
  return Boolean(produto.modelo_3d_glb_url);
}

export function dimensoesProduto(produto: Produto3DCampos): DimensoesProduto | null {
  const largura = numeroPositivo(produto.largura_real_cm);
  const altura = numeroPositivo(produto.altura_real_cm);
  const profundidade = numeroPositivo(produto.profundidade_real_cm);
  if (!largura || !altura || !profundidade) return null;
  return { largura, altura, profundidade };
}

export function dimensoesVerificadas(produto: Produto3DCampos): boolean {
  return dimensoesProduto(produto) !== null;
}

export function escalaAjusteValida(valor: unknown): number {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero <= 0) return 1;
  return Math.min(100, Math.max(0.01, numero));
}

export function calcularEscalaModelo(entrada: {
  dimensoesModelo: { x: number; y: number; z: number } | null;
  dimensoesReais: DimensoesProduto | null;
  escalaAjuste?: number;
}): { escala: number; normalizado: boolean } {
  const ajuste = escalaAjusteValida(entrada.escalaAjuste ?? 1);
  const modelo = entrada.dimensoesModelo;
  const reais = entrada.dimensoesReais;
  if (!modelo || !reais) return { escala: ajuste, normalizado: false };

  const base =
    modelo.x > 0 && reais.largura > 0
      ? reais.largura / 100 / modelo.x
      : modelo.z > 0 && reais.profundidade > 0
        ? reais.profundidade / 100 / modelo.z
        : modelo.y > 0 && reais.altura > 0
          ? reais.altura / 100 / modelo.y
          : 0;

  if (!Number.isFinite(base) || base <= 0) return { escala: ajuste, normalizado: false };
  const escala = Math.min(1000, Math.max(0.0001, base * ajuste));
  return { escala: Number(escala.toFixed(6)), normalizado: true };
}

export function rotuloDimensoes(produto: Produto3DCampos): string | null {
  const dimensoes = dimensoesProduto(produto);
  if (!dimensoes) return null;
  const formatar = (valor: number) =>
    Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace(".", ",");
  return `${formatar(dimensoes.largura)} × ${formatar(dimensoes.profundidade)} × ${formatar(dimensoes.altura)} cm (L × P × A)`;
}
