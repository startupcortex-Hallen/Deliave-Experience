import type {
  ElementoSalao,
  FormatoMesa,
  Mesa,
  SalaoAdminSnapshot,
  SetorSalao,
  TipoElementoSalao,
} from "./types";
import { novoId } from "./salao";

export const DEMO_SALAO_LARGURA = 24;
export const DEMO_SALAO_PROFUNDIDADE = 14;

export const DEMO_SETORES: { nome: string; slug: string; cor: string; descricao: string; ordem: number }[] = [
  { nome: "Salão Principal", slug: "salao-principal", cor: "#B18A4A", descricao: "Ambiente principal da casa.", ordem: 0 },
  { nome: "Varanda", slug: "varanda", cor: "#70452F", descricao: "Área externa coberta.", ordem: 1 },
  { nome: "VIP", slug: "vip", cor: "#E9DFC9", descricao: "Área reservada para experiências especiais.", ordem: 2 },
];

export type DemoElementoSpec = {
  tipo: TipoElementoSalao;
  nome: string;
  setorSlug: string;
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
  altura: number;
  ordem: number;
};

export const DEMO_ELEMENTOS: DemoElementoSpec[] = [
  // Paredes frontais (y = 0) com vão para porta e duas janelas na varanda.
  { tipo: "parede", nome: "Parede frontal esquerda", setorSlug: "salao-principal", posicao_x: 3.25, posicao_y: 0, rotacao: 0, largura: 6.5, profundidade: 0.14, altura: 2.8, ordem: 0 },
  { tipo: "parede", nome: "Parede frontal central", setorSlug: "salao-principal", posicao_x: 12.45, posicao_y: 0, rotacao: 0, largura: 9.1, profundidade: 0.14, altura: 2.8, ordem: 1 },
  { tipo: "porta", nome: "Porta de entrada", setorSlug: "salao-principal", posicao_x: 7.2, posicao_y: 0, rotacao: 0, largura: 1.4, profundidade: 0.14, altura: 2.2, ordem: 2 },
  { tipo: "parede", nome: "Parede frontal varanda", setorSlug: "varanda", posicao_x: 19.5, posicao_y: 0, rotacao: 0, largura: 1.8, profundidade: 0.14, altura: 2.8, ordem: 3 },
  { tipo: "janela", nome: "Janela varanda 1", setorSlug: "varanda", posicao_x: 17.8, posicao_y: 0, rotacao: 0, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 4 },
  { tipo: "janela", nome: "Janela varanda 2", setorSlug: "varanda", posicao_x: 21.2, posicao_y: 0, rotacao: 0, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 5 },
  { tipo: "parede", nome: "Parede frontal canto", setorSlug: "varanda", posicao_x: 23.0, posicao_y: 0, rotacao: 0, largura: 2.0, profundidade: 0.14, altura: 2.8, ordem: 6 },
  // Paredes do fundo (y = 14).
  { tipo: "parede", nome: "Parede fundo 1", setorSlug: "salao-principal", posicao_x: 1.2, posicao_y: 14, rotacao: 0, largura: 2.4, profundidade: 0.14, altura: 2.8, ordem: 7 },
  { tipo: "janela", nome: "Janela fundo 1", setorSlug: "salao-principal", posicao_x: 3.2, posicao_y: 14, rotacao: 0, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 8 },
  { tipo: "parede", nome: "Parede fundo 2", setorSlug: "salao-principal", posicao_x: 6.5, posicao_y: 14, rotacao: 0, largura: 5.0, profundidade: 0.14, altura: 2.8, ordem: 9 },
  { tipo: "janela", nome: "Janela fundo 2", setorSlug: "salao-principal", posicao_x: 9.8, posicao_y: 14, rotacao: 0, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 10 },
  { tipo: "parede", nome: "Parede fundo 3", setorSlug: "salao-principal", posicao_x: 13.3, posicao_y: 14, rotacao: 0, largura: 5.4, profundidade: 0.14, altura: 2.8, ordem: 11 },
  { tipo: "janela", nome: "Janela fundo 3", setorSlug: "vip", posicao_x: 16.8, posicao_y: 14, rotacao: 0, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 12 },
  { tipo: "parede", nome: "Parede fundo 4", setorSlug: "vip", posicao_x: 19.05, posicao_y: 14, rotacao: 0, largura: 2.9, profundidade: 0.14, altura: 2.8, ordem: 13 },
  { tipo: "janela", nome: "Janela fundo 4", setorSlug: "vip", posicao_x: 21.3, posicao_y: 14, rotacao: 0, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 14 },
  { tipo: "parede", nome: "Parede fundo 5", setorSlug: "vip", posicao_x: 23.05, posicao_y: 14, rotacao: 0, largura: 1.9, profundidade: 0.14, altura: 2.8, ordem: 15 },
  // Paredes laterais.
  { tipo: "parede", nome: "Parede lateral esquerda 1", setorSlug: "salao-principal", posicao_x: 0, posicao_y: 1.4, rotacao: 90, largura: 2.8, profundidade: 0.14, altura: 2.8, ordem: 16 },
  { tipo: "janela", nome: "Janela lateral esquerda 1", setorSlug: "salao-principal", posicao_x: 0, posicao_y: 3.6, rotacao: 90, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 17 },
  { tipo: "parede", nome: "Parede lateral esquerda 2", setorSlug: "salao-principal", posicao_x: 0, posicao_y: 6.4, rotacao: 90, largura: 4.0, profundidade: 0.14, altura: 2.8, ordem: 18 },
  { tipo: "janela", nome: "Janela lateral esquerda 2", setorSlug: "salao-principal", posicao_x: 0, posicao_y: 9.2, rotacao: 90, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 19 },
  { tipo: "parede", nome: "Parede lateral esquerda 3", setorSlug: "salao-principal", posicao_x: 0, posicao_y: 12.0, rotacao: 90, largura: 4.0, profundidade: 0.14, altura: 2.8, ordem: 20 },
  { tipo: "parede", nome: "Parede lateral direita 1", setorSlug: "varanda", posicao_x: 24, posicao_y: 1.1, rotacao: 90, largura: 2.2, profundidade: 0.14, altura: 2.8, ordem: 21 },
  { tipo: "janela", nome: "Janela lateral direita 1", setorSlug: "varanda", posicao_x: 24, posicao_y: 3.0, rotacao: 90, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 22 },
  { tipo: "parede", nome: "Parede lateral direita 2", setorSlug: "varanda", posicao_x: 24, posicao_y: 6.7, rotacao: 90, largura: 5.8, profundidade: 0.14, altura: 2.8, ordem: 23 },
  { tipo: "janela", nome: "Janela lateral direita 2", setorSlug: "vip", posicao_x: 24, posicao_y: 10.4, rotacao: 90, largura: 1.6, profundidade: 0.14, altura: 1.4, ordem: 24 },
  { tipo: "parede", nome: "Parede lateral direita 3", setorSlug: "vip", posicao_x: 24, posicao_y: 12.6, rotacao: 90, largura: 2.8, profundidade: 0.14, altura: 2.8, ordem: 25 },
  // Divisórias internas com passagens amplas.
  { tipo: "divisoria", nome: "Divisória salão 1", setorSlug: "salao-principal", posicao_x: 14, posicao_y: 1.2, rotacao: 90, largura: 2.4, profundidade: 0.12, altura: 2.5, ordem: 26 },
  { tipo: "divisoria", nome: "Divisória salão 2", setorSlug: "salao-principal", posicao_x: 14, posicao_y: 6.7, rotacao: 90, largura: 6.2, profundidade: 0.12, altura: 2.5, ordem: 27 },
  { tipo: "divisoria", nome: "Divisória salão 3", setorSlug: "vip", posicao_x: 14, posicao_y: 12.5, rotacao: 90, largura: 3.0, profundidade: 0.12, altura: 2.5, ordem: 28 },
  { tipo: "divisoria", nome: "Divisória varanda 1", setorSlug: "varanda", posicao_x: 15.1, posicao_y: 7, rotacao: 0, largura: 2.2, profundidade: 0.12, altura: 1.8, ordem: 29 },
  { tipo: "divisoria", nome: "Divisória varanda 2", setorSlug: "vip", posicao_x: 20.7, posicao_y: 7, rotacao: 0, largura: 6.6, profundidade: 0.12, altura: 1.8, ordem: 30 },
  // Mobiliário e decoração.
  { tipo: "bar", nome: "Bar principal", setorSlug: "salao-principal", posicao_x: 7.0, posicao_y: 12.4, rotacao: 0, largura: 6.0, profundidade: 0.9, altura: 1.1, ordem: 31 },
  { tipo: "balcao", nome: "Balcão de apoio", setorSlug: "salao-principal", posicao_x: 2.2, posicao_y: 12.3, rotacao: 0, largura: 2.2, profundidade: 0.65, altura: 1.05, ordem: 32 },
  { tipo: "palco", nome: "Palco / DJ", setorSlug: "salao-principal", posicao_x: 11.9, posicao_y: 12.3, rotacao: 0, largura: 2.6, profundidade: 2.0, altura: 0.35, ordem: 33 },
  { tipo: "sofa", nome: "Sofá lounge", setorSlug: "salao-principal", posicao_x: 12.2, posicao_y: 9.2, rotacao: 0, largura: 2.2, profundidade: 0.9, altura: 0.8, ordem: 34 },
  { tipo: "planta", nome: "Planta salão 1", setorSlug: "salao-principal", posicao_x: 0.65, posicao_y: 0.65, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 35 },
  { tipo: "planta", nome: "Planta salão 2", setorSlug: "salao-principal", posicao_x: 13.35, posicao_y: 0.65, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 36 },
  { tipo: "planta", nome: "Planta salão 3", setorSlug: "salao-principal", posicao_x: 0.65, posicao_y: 13.35, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 37 },
  { tipo: "planta", nome: "Planta salão 4", setorSlug: "salao-principal", posicao_x: 13.35, posicao_y: 5.2, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 38 },
  { tipo: "sofa", nome: "Sofá varanda", setorSlug: "varanda", posicao_x: 16.0, posicao_y: 5.9, rotacao: 0, largura: 2.2, profundidade: 0.9, altura: 0.8, ordem: 39 },
  { tipo: "banco", nome: "Banco varanda", setorSlug: "varanda", posicao_x: 22.6, posicao_y: 6.0, rotacao: 90, largura: 2.4, profundidade: 0.45, altura: 0.45, ordem: 40 },
  { tipo: "planta", nome: "Planta varanda 1", setorSlug: "varanda", posicao_x: 14.5, posicao_y: 0.4, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 41 },
  { tipo: "planta", nome: "Planta varanda 2", setorSlug: "varanda", posicao_x: 23.5, posicao_y: 0.4, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 42 },
  { tipo: "planta", nome: "Planta varanda 3", setorSlug: "varanda", posicao_x: 23.5, posicao_y: 6.5, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 43 },
  { tipo: "sofa", nome: "Sofá VIP", setorSlug: "vip", posicao_x: 22.0, posicao_y: 8.0, rotacao: 0, largura: 2.2, profundidade: 0.9, altura: 0.8, ordem: 44 },
  { tipo: "lounge", nome: "Lounge VIP", setorSlug: "vip", posicao_x: 15.6, posicao_y: 12.7, rotacao: 0, largura: 2.0, profundidade: 1.2, altura: 0.45, ordem: 45 },
  { tipo: "planta", nome: "Planta VIP 1", setorSlug: "vip", posicao_x: 23.5, posicao_y: 13.4, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 46 },
  { tipo: "planta", nome: "Planta VIP 2", setorSlug: "vip", posicao_x: 14.5, posicao_y: 7.6, rotacao: 0, largura: 0.6, profundidade: 0.6, altura: 1.6, ordem: 47 },
];

export type DemoMesaSpec = {
  nome: string;
  capacidade: number;
  capacidade_min: number;
  formato: FormatoMesa;
  setorSlug: string;
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
  altura: number;
};

export const DEMO_MESAS: DemoMesaSpec[] = [
  { nome: "Mesa 01", capacidade: 4, capacidade_min: 2, formato: "redonda", setorSlug: "salao-principal", posicao_x: 2.6, posicao_y: 2.2, rotacao: 0, largura: 1.2, profundidade: 1.2, altura: 0.76 },
  { nome: "Mesa 02", capacidade: 4, capacidade_min: 2, formato: "redonda", setorSlug: "salao-principal", posicao_x: 7.2, posicao_y: 2.2, rotacao: 0, largura: 1.2, profundidade: 1.2, altura: 0.76 },
  { nome: "Mesa 03", capacidade: 6, capacidade_min: 4, formato: "retangular", setorSlug: "salao-principal", posicao_x: 11.4, posicao_y: 2.2, rotacao: 0, largura: 1.9, profundidade: 0.95, altura: 0.76 },
  { nome: "Mesa 04", capacidade: 6, capacidade_min: 4, formato: "retangular", setorSlug: "salao-principal", posicao_x: 2.9, posicao_y: 6.4, rotacao: 0, largura: 1.9, profundidade: 0.95, altura: 0.76 },
  { nome: "Mesa 05", capacidade: 4, capacidade_min: 2, formato: "quadrada", setorSlug: "salao-principal", posicao_x: 7.4, posicao_y: 6.4, rotacao: 0, largura: 1.0, profundidade: 1.0, altura: 0.76 },
  { nome: "Mesa 06", capacidade: 2, capacidade_min: 1, formato: "bistro", setorSlug: "salao-principal", posicao_x: 11.1, posicao_y: 6.2, rotacao: 0, largura: 0.7, profundidade: 0.7, altura: 0.76 },
  { nome: "Mesa 07", capacidade: 4, capacidade_min: 2, formato: "redonda", setorSlug: "varanda", posicao_x: 15.8, posicao_y: 2.5, rotacao: 0, largura: 1.2, profundidade: 1.2, altura: 0.76 },
  { nome: "Mesa 08", capacidade: 4, capacidade_min: 2, formato: "redonda", setorSlug: "varanda", posicao_x: 19.0, posicao_y: 2.5, rotacao: 0, largura: 1.2, profundidade: 1.2, altura: 0.76 },
  { nome: "Mesa 09", capacidade: 6, capacidade_min: 4, formato: "retangular", setorSlug: "varanda", posicao_x: 22.2, posicao_y: 2.5, rotacao: 0, largura: 1.9, profundidade: 0.95, altura: 0.76 },
  { nome: "Mesa VIP 10", capacidade: 6, capacidade_min: 4, formato: "vip", setorSlug: "vip", posicao_x: 17.8, posicao_y: 10.3, rotacao: 0, largura: 2.0, profundidade: 1.0, altura: 0.76 },
  { nome: "Mesa VIP 11", capacidade: 8, capacidade_min: 4, formato: "vip", setorSlug: "vip", posicao_x: 21.4, posicao_y: 11.0, rotacao: 0, largura: 2.4, profundidade: 1.1, altura: 0.76 },
];

export const OBSERVACAO_DEMO = "Layout demonstrativo editável";

export function gerarLayoutDemonstrativoEspacado(
  doc: SalaoAdminSnapshot,
  gerarId: () => string = novoId,
): {
  setores: SetorSalao[];
  elementos: ElementoSalao[];
  mesas: Mesa[];
  idsElementosRemovidos: string[];
} {
  const idsElementosRemovidos = doc.elementos.map((elemento) => elemento.id);
  const setores = [...doc.setores];
  const setorPorSlug = new Map(setores.map((setor) => [setor.slug, setor]));
  for (const definicao of DEMO_SETORES) {
    if (setorPorSlug.has(definicao.slug)) continue;
    const novoSetor: SetorSalao = {
      id: gerarId(),
      nome: definicao.nome,
      slug: definicao.slug,
      cor: definicao.cor,
      descricao: definicao.descricao,
      ordem: definicao.ordem,
      ativo: true,
    };
    setores.push(novoSetor);
    setorPorSlug.set(definicao.slug, novoSetor);
  }

  const elementos: ElementoSalao[] = DEMO_ELEMENTOS.map((espec) => ({
    id: gerarId(),
    tipo: espec.tipo,
    nome: espec.nome,
    setor_id: setorPorSlug.get(espec.setorSlug)?.id ?? null,
    posicao_x: espec.posicao_x,
    posicao_y: espec.posicao_y,
    rotacao: espec.rotacao,
    largura: espec.largura,
    profundidade: espec.profundidade,
    altura: espec.altura,
    cor: null,
    ativo: true,
    ordem: espec.ordem,
    versao: 0,
  }));

  const mesasExistentesPorNome = new Map(
    doc.mesas.map((mesa) => [mesa.nome.trim().toLowerCase(), mesa]),
  );
  const mesas: Mesa[] = DEMO_MESAS.map((espec) => {
    const setor = setorPorSlug.get(espec.setorSlug) ?? null;
    const existente = mesasExistentesPorNome.get(espec.nome.toLowerCase());
    mesasExistentesPorNome.delete(espec.nome.toLowerCase());
    if (existente) {
      return {
        ...existente,
        nome: espec.nome,
        capacidade: espec.capacidade,
        capacidade_min: espec.capacidade_min,
        formato: espec.formato,
        setor_id: setor?.id ?? null,
        area: setor?.nome ?? existente.area ?? null,
        posicao_x: espec.posicao_x,
        posicao_y: espec.posicao_y,
        rotacao: espec.rotacao,
        largura: espec.largura,
        profundidade: espec.profundidade,
        altura: espec.altura,
      };
    }
    return {
      id: gerarId(),
      nome: espec.nome,
      capacidade: espec.capacidade,
      capacidade_min: espec.capacidade_min,
      area: setor?.nome ?? null,
      setor_id: setor?.id ?? null,
      formato: espec.formato,
      posicao_x: espec.posicao_x,
      posicao_y: espec.posicao_y,
      rotacao: espec.rotacao,
      largura: espec.largura,
      profundidade: espec.profundidade,
      altura: espec.altura,
      observacoes: OBSERVACAO_DEMO,
      bloqueada: false,
      motivo_bloqueio: null,
      ativa: true,
      versao: 0,
      created_at: "",
      updated_at: "",
    };
  });

  // Preserva mesas extras criadas pela gestão.
  for (const extra of mesasExistentesPorNome.values()) {
    mesas.push(extra);
  }

  return { setores, elementos, mesas, idsElementosRemovidos };
}
