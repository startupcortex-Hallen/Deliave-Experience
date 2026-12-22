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

export type EscalaVetorial = {
  x: number;
  y: number;
  z: number;
  normalizado: boolean;
};

/**
 * Calcula a escala por eixo para que a caixa do GLB (x = largura, y = altura, z = profundidade)
 * corresponda exatamente às dimensões reais cadastradas em centímetros. Sem as três medidas,
 * mantém a escala de ajuste informada (ilustrativa).
 */
export function calcularEscalaVetorial(entrada: {
  dimensoesModelo: { x: number; y: number; z: number } | null;
  dimensoesReais: DimensoesProduto | null;
  escalaAjuste?: number;
}): EscalaVetorial {
  const ajuste = escalaAjusteValida(entrada.escalaAjuste ?? 1);
  const modelo = entrada.dimensoesModelo;
  const reais = entrada.dimensoesReais;
  const ilustrativa: EscalaVetorial = { x: ajuste, y: ajuste, z: ajuste, normalizado: false };
  if (!modelo || !reais) return ilustrativa;
  if (!(modelo.x > 0 && modelo.y > 0 && modelo.z > 0)) return ilustrativa;

  const x = (reais.largura / 100 / modelo.x) * ajuste;
  const y = (reais.altura / 100 / modelo.y) * ajuste;
  const z = (reais.profundidade / 100 / modelo.z) * ajuste;
  if (![x, y, z].every((valor) => Number.isFinite(valor) && valor > 0)) return ilustrativa;

  const limitar = (valor: number) => Number(Math.min(1000, Math.max(0.0001, valor)).toFixed(6));
  return { x: limitar(x), y: limitar(y), z: limitar(z), normalizado: true };
}

export type EstadoModelo3D =
  | "sem_modelo"
  | "modelo_enviado"
  | "dimensoes_incompletas"
  | "pronto_visualizacao"
  | "pronto_ar";

export type StatusModelo3D = {
  estado: EstadoModelo3D;
  rotulo: string;
  descricao: string;
  temModelo: boolean;
  temGlb: boolean;
  temUsdz: boolean;
  ativo: boolean;
  dimensoesCompletas: boolean;
  dimensoesParciais: boolean;
  dimensoesFaltantes: ("largura" | "altura" | "profundidade")[];
  prontoVisualizacao: boolean;
  prontoAr: boolean;
};

export function classificarModelo3d(produto: Produto3DCampos): StatusModelo3D {
  const glb = texto(produto.modelo_3d_glb_url);
  const usdz = texto(produto.modelo_3d_usdz_url);
  const temGlb = Boolean(glb);
  const temUsdz = Boolean(usdz);
  const temModelo = temGlb || temUsdz;
  const ativo = produto.modelo_3d_ativo === true;

  const largura = numeroPositivo(produto.largura_real_cm);
  const altura = numeroPositivo(produto.altura_real_cm);
  const profundidade = numeroPositivo(produto.profundidade_real_cm);
  const dimensoesFaltantes: StatusModelo3D["dimensoesFaltantes"] = [];
  if (!largura) dimensoesFaltantes.push("largura");
  if (!altura) dimensoesFaltantes.push("altura");
  if (!profundidade) dimensoesFaltantes.push("profundidade");
  const dimensoesCompletas = dimensoesFaltantes.length === 0;
  const dimensoesParciais = dimensoesFaltantes.length > 0 && dimensoesFaltantes.length < 3;
  const prontoVisualizacao = temModelo && dimensoesCompletas;
  const prontoAr = prontoVisualizacao && (temGlb || temUsdz);

  let estado: EstadoModelo3D;
  let rotulo: string;
  let descricao: string;

  if (!temModelo) {
    estado = "sem_modelo";
    rotulo = "Sem modelo 3D";
    descricao =
      "Nenhum arquivo GLB ou USDZ enviado. O produto continua funcionando normalmente no cardápio convencional.";
  } else if (!dimensoesCompletas) {
    if (dimensoesParciais) {
      estado = "dimensoes_incompletas";
      rotulo = "Com dimensões incompletas";
      descricao =
        "Preencha largura, altura e profundidade reais em centímetros. Com medidas parciais o modelo usa escala ilustrativa e o AR em tamanho real fica bloqueado.";
    } else {
      estado = "modelo_enviado";
      rotulo = "Com modelo enviado";
      descricao =
        "O modelo já está armazenado. Informe as dimensões reais em centímetros para liberar a escala 1:1 e a realidade aumentada.";
    }
  } else if (!ativo) {
    estado = "pronto_visualizacao";
    rotulo = "Pronto para visualização 3D";
    descricao = temGlb
      ? "Modelo GLB e dimensões reais completos. Ative a publicação da experiência 3D para exibir no cardápio e liberar o AR."
      : "USDZ e dimensões reais completos. Envie um GLB para a visualização 3D universal e ative a publicação para exibir no cardápio.";
  } else if (!temGlb) {
    estado = "pronto_ar";
    rotulo = "Pronto para realidade aumentada";
    descricao =
      "USDZ, dimensões reais e publicação ativos: AR Quick Look disponível no iPhone. Envie um GLB para liberar também a visualização 3D universal e o AR no Android.";
  } else {
    estado = "pronto_ar";
    rotulo = "Pronto para realidade aumentada";
    descricao =
      "Modelo, dimensões reais e publicação ativos. A visualização 3D e o AR em tamanho real (1:1) ficam disponíveis conforme o suporte do aparelho.";
  }

  return {
    estado,
    rotulo,
    descricao,
    temModelo,
    temGlb,
    temUsdz,
    ativo,
    dimensoesCompletas,
    dimensoesParciais,
    dimensoesFaltantes,
    prontoVisualizacao,
    prontoAr,
  };
}

export function statusModelo3d(produto: Produto3DCampos): StatusModelo3D {
  return classificarModelo3d(produto);
}
