import type {
  ConfigSalao,
  ElementoSalao,
  FormatoMesa,
  Mesa,
  MesaSalaoPublica,
  SalaoAdminSnapshot,
  SalaoPublico,
  SetorSalao,
  StatusMesaSalao,
  TipoElementoSalao,
} from "./types";

export const CORES_SALAO = ["#B18A4A", "#70452F", "#E9DFC9", "#2F9B6B", "#C94A3A"] as const;

export const FORMATOS_MESA: {
  valor: FormatoMesa;
  rotulo: string;
  largura: number;
  profundidade: number;
  altura: number;
  capacidade: number;
  capacidadeMin: number;
}[] = [
  { valor: "redonda", rotulo: "Mesa redonda", largura: 1.2, profundidade: 1.2, altura: 0.76, capacidade: 4, capacidadeMin: 2 },
  { valor: "quadrada", rotulo: "Mesa quadrada", largura: 1.0, profundidade: 1.0, altura: 0.76, capacidade: 4, capacidadeMin: 2 },
  { valor: "retangular", rotulo: "Mesa retangular", largura: 1.9, profundidade: 0.95, altura: 0.76, capacidade: 6, capacidadeMin: 4 },
  { valor: "bistro", rotulo: "Mesa bistrô", largura: 0.7, profundidade: 0.7, altura: 0.76, capacidade: 2, capacidadeMin: 1 },
  { valor: "vip", rotulo: "Mesa VIP", largura: 2.0, profundidade: 1.0, altura: 0.76, capacidade: 6, capacidadeMin: 4 },
];

export const TIPOS_ELEMENTO: {
  valor: TipoElementoSalao;
  rotulo: string;
  grupo: "Mobiliário" | "Estrutura" | "Decoração";
  largura: number;
  profundidade: number;
  altura: number;
}[] = [
  { valor: "sofa", rotulo: "Sofá", grupo: "Mobiliário", largura: 2.0, profundidade: 0.85, altura: 0.8 },
  { valor: "lounge", rotulo: "Lounge", grupo: "Mobiliário", largura: 1.6, profundidade: 1.0, altura: 0.45 },
  { valor: "cadeira", rotulo: "Cadeira", grupo: "Mobiliário", largura: 0.45, profundidade: 0.45, altura: 0.9 },
  { valor: "banco", rotulo: "Banco", grupo: "Mobiliário", largura: 1.6, profundidade: 0.4, altura: 0.45 },
  { valor: "balcao", rotulo: "Balcão", grupo: "Mobiliário", largura: 2.0, profundidade: 0.6, altura: 1.05 },
  { valor: "bar", rotulo: "Bar", grupo: "Mobiliário", largura: 3.2, profundidade: 0.8, altura: 1.1 },
  { valor: "palco", rotulo: "Palco / DJ", grupo: "Estrutura", largura: 2.4, profundidade: 1.8, altura: 0.35 },
  { valor: "planta", rotulo: "Planta decorativa", grupo: "Decoração", largura: 0.6, profundidade: 0.6, altura: 1.6 },
  { valor: "parede", rotulo: "Parede", grupo: "Estrutura", largura: 4.0, profundidade: 0.14, altura: 2.8 },
  { valor: "porta", rotulo: "Porta", grupo: "Estrutura", largura: 1.0, profundidade: 0.14, altura: 2.2 },
  { valor: "janela", rotulo: "Janela", grupo: "Estrutura", largura: 1.6, profundidade: 0.14, altura: 1.4 },
  { valor: "divisoria", rotulo: "Divisória", grupo: "Estrutura", largura: 2.0, profundidade: 0.12, altura: 1.6 },
];

export const STATUS_MESA_SALAO: Record<
  StatusMesaSalao,
  { rotulo: string; cor: string; descricao: string; selecionavel: boolean }
> = {
  disponivel: {
    rotulo: "Disponível",
    cor: "#B18A4A",
    descricao: "Pode ser selecionada para este horário.",
    selecionavel: true,
  },
  indisponivel: {
    rotulo: "Indisponível",
    cor: "#8a8478",
    descricao: "Já existe reserva para este horário.",
    selecionavel: false,
  },
  bloqueada: {
    rotulo: "Bloqueada",
    cor: "#C94A3A",
    descricao: "Mesa ou horário bloqueado pela casa.",
    selecionavel: false,
  },
  capacidade_incompativel: {
    rotulo: "Capacidade incompatível",
    cor: "#6f6a60",
    descricao: "Não comporta a quantidade de pessoas escolhida.",
    selecionavel: false,
  },
  fora_do_turno: {
    rotulo: "Fora do turno",
    cor: "#6f6a60",
    descricao: "Horário indisponível para reservas.",
    selecionavel: false,
  },
};

export const ROTULO_MOTIVO_MESA: Record<string, string> = {
  fora_do_periodo: "Fora do período de reservas.",
  muito_proximo: "Horário muito próximo para reservar.",
  reservas_desativadas: "Reservas online desativadas.",
  pessoas_invalido: "Quantidade de pessoas inválida.",
  fora_do_turno: "Fora dos turnos de reserva.",
  bloqueado: "Data ou horário bloqueado pela casa.",
  horario_esgotado: "Capacidade do horário esgotada.",
  mesa_bloqueada: "Mesa bloqueada pela casa.",
  bloqueio_mesa: "Mesa bloqueada neste horário.",
  capacidade_excedida: "A mesa não comporta tantas pessoas.",
  capacidade_minima: "A mesa exige um número mínimo de pessoas.",
  reservada: "Mesa já reservada neste horário.",
};

export function rotuloFormato(formato: FormatoMesa): string {
  return FORMATOS_MESA.find((item) => item.valor === formato)?.rotulo ?? "Mesa";
}

export function rotuloTipoElemento(tipo: TipoElementoSalao): string {
  return TIPOS_ELEMENTO.find((item) => item.valor === tipo)?.rotulo ?? tipo;
}

export function normalizarRotacao(graus: number): number {
  if (!Number.isFinite(graus)) return 0;
  const normalizado = ((graus % 360) + 360) % 360;
  return Number(normalizado.toFixed(2));
}

export function snapGrade(valor: number, passo = 0.25): number {
  if (!Number.isFinite(valor)) return 0;
  return Number((Math.round(valor / passo) * passo).toFixed(2));
}

export function limitar(valor: number, minimo: number, maximo: number): number {
  if (!Number.isFinite(valor)) return minimo;
  return Math.min(maximo, Math.max(minimo, valor));
}

export function novoId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function slugify(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function nomeUnicoMesa(base: string, existentes: { nome: string }[]): string {
  const nomes = new Set(existentes.map((mesa) => mesa.nome.trim().toLowerCase()));
  const limpo = base.trim() || "Mesa";
  if (!nomes.has(limpo.toLowerCase())) return limpo;
  for (let n = 2; n < 1000; n += 1) {
    const candidato = `${limpo} ${n}`;
    if (!nomes.has(candidato.toLowerCase())) return candidato;
  }
  return `${limpo} ${Date.now()}`;
}

export type ItemGeometrico = {
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
};

export type BoundsSalao = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  largura: number;
  profundidade: number;
  centroX: number;
  centroY: number;
};

export function cantosItem(item: ItemGeometrico): { x: number; y: number }[] {
  const metadeX = Math.max(0.05, Number(item.largura) || 0) / 2;
  const metadeY = Math.max(0.05, Number(item.profundidade) || 0) / 2;
  const rad = ((Number(item.rotacao) || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    [-metadeX, -metadeY],
    [metadeX, -metadeY],
    [metadeX, metadeY],
    [-metadeX, metadeY],
  ].map(([x, y]) => ({
    x: Number(item.posicao_x) + (x ?? 0) * cos - (y ?? 0) * sin,
    y: Number(item.posicao_y) + (x ?? 0) * sin + (y ?? 0) * cos,
  }));
}

export function boundsDeItens(itens: ItemGeometrico[]): BoundsSalao {
  if (!itens.length) {
    return { minX: 0, minY: 0, maxX: 12, maxY: 8, largura: 12, profundidade: 8, centroX: 6, centroY: 4 };
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const item of itens) {
    for (const canto of cantosItem(item)) {
      minX = Math.min(minX, canto.x);
      minY = Math.min(minY, canto.y);
      maxX = Math.max(maxX, canto.x);
      maxY = Math.max(maxY, canto.y);
    }
  }
  const largura = Math.max(2, maxX - minX);
  const profundidade = Math.max(2, maxY - minY);
  return {
    minX,
    minY,
    maxX,
    maxY,
    largura,
    profundidade,
    centroX: (minX + maxX) / 2,
    centroY: (minY + maxY) / 2,
  };
}

export function boundsDoSetor(
  setorId: string,
  mesas: Pick<Mesa, "setor_id" | "posicao_x" | "posicao_y" | "rotacao" | "largura" | "profundidade">[],
  elementos: Pick<ElementoSalao, "setor_id" | "posicao_x" | "posicao_y" | "rotacao" | "largura" | "profundidade">[],
): BoundsSalao | null {
  const itens = [
    ...mesas.filter((mesa) => mesa.setor_id === setorId),
    ...elementos.filter((elemento) => elemento.setor_id === setorId),
  ];
  if (!itens.length) return null;
  return boundsDeItens(itens);
}

export function distancia(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function mapaSalaoDeLinhas(
  setores: SetorSalao[],
  mesas: Mesa[],
  elementos: ElementoSalao[],
  config: ConfigSalao,
): SalaoAdminSnapshot {
  return { setores, mesas, elementos, config };
}

export function salaoPublicoVazio(parcial: Partial<SalaoPublico> = {}): SalaoPublico {
  return {
    publicado: false,
    demonstrativo: true,
    data: null,
    hora: null,
    pessoas: null,
    duracao_min: null,
    turno_encontrado: null,
    motivo: null,
    setores: [],
    mesas: [],
    elementos: [],
    ...parcial,
  };
}

export function mesaPublicaSelecionavel(mesa: MesaSalaoPublica): boolean {
  return mesa.status === "disponivel";
}
