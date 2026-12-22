import type {
  Adicional,
  Banner,
  CardapioPublico,
  Configuracoes,
  Horario,
  Produto,
} from "@/lib/types";

export function produtoFixture(patch: Partial<Produto> = {}): Produto {
  return {
    id: "produto-1",
    categoria_id: "cat-1",
    nome: "Picanha Angus",
    descricao: "Corte na brasa com sal grosso.",
    preco: 129,
    preco_promocional: null,
    imagem_url: "https://exemplo.com/picanha.webp",
    galeria: [],
    ingredientes: ["Picanha", "Sal grosso"],
    disponivel: true,
    destaque: true,
    tempo_preparo_min: 25,
    ordem: 1,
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
    created_at: "2026-12-17T16:42:00.000Z",
    updated_at: "2026-12-17T16:42:00.000Z",
    adicionais: [],
    ...patch,
  };
}

export function adicionalFixture(patch: Partial<Adicional> = {}): Adicional {
  return {
    id: "adicional-1",
    produto_id: "produto-1",
    nome: "Farofa da casa",
    descricao: "Crocante",
    preco: 8,
    imagem_url: null,
    grupo: "Acompanhamentos",
    obrigatorio: false,
    min_qtd: 0,
    max_qtd: 2,
    disponivel: true,
    ordem: 0,
    created_at: "",
    updated_at: "",
    ...patch,
  };
}

export function configuracaoFixture(patch: Partial<Configuracoes> = {}): Configuracoes {
  return {
    id: 1,
    nome_estabelecimento: "DELIAVE EXPERIENCE",
    descricao: "Steakhouse em Barreiras.",
    logo_url: null,
    banner_url: null,
    instagram_url: null,
    whatsapp: null,
    telefone: null,
    email: null,
    endereco: null,
    bairro: null,
    cidade: null,
    estado: null,
    cep: null,
    mapa_url: null,
    cor_primaria: "#B18A4A",
    cor_secundaria: "#70452F",
    cor_destaque: "#B18A4A",
    cor_fundo: "#171715",
    cor_texto: "#E9DFC9",
    tipografia: "bebas_figtree",
    aceita_delivery: true,
    aceita_retirada: true,
    taxa_entrega: 0,
    frete_gratis_acima_de: null,
    pedido_minimo: 0,
    tempo_entrega_min: 40,
    tempo_retirada_min: 20,
    status_abertura: "aberto",
    aceitando_pedidos: true,
    formas_pagamento: ["pix", "cartao"],
    mensagem_boas_vindas: null,
    rodape: null,
    reserva_ativa: false,
    reserva_duracao_min: 90,
    reserva_intervalo_min: 30,
    reserva_antecedencia_min: 30,
    reserva_antecedencia_max_dias: 60,
    reserva_confirmacao_automatica: true,
    reserva_max_pessoas: 20,
    mapa_3d_ativo: false,
    mapa_3d_layout_demonstrativo: true,
    updated_at: "2026-12-17T16:42:00.000Z",
    ...patch,
  };
}

export function horarioFixture(patch: Partial<Horario> = {}): Horario {
  return {
    id: "horario-1",
    dia_semana: 2,
    sequencia: 1,
    fechado: false,
    abre: "18:00",
    fecha: "23:00",
    created_at: "",
    updated_at: "",
    ...patch,
  };
}

export function bannerFixture(patch: Partial<Banner> = {}): Banner {
  return {
    id: "banner-1",
    titulo: "DELIAVE EXPERIENCE",
    subtitulo: "Steakhouse • Parrilla • American BBQ",
    imagem_url: null,
    link_url: null,
    ordem: 0,
    ativo: true,
    created_at: "",
    updated_at: "",
    ...patch,
  };
}

export function cardapioFixture(patch: Partial<CardapioPublico> = {}): CardapioPublico {
  return {
    configuracoes: configuracaoFixture(),
    categorias: [
      {
        id: "cat-1",
        nome: "Steak",
        descricao: "Cortes na brasa",
        imagem_url: null,
        ordem: 0,
        ativo: true,
        destaque: true,
        permite_ponto_carne: true,
        created_at: "",
        updated_at: "",
      },
    ],
    produtos: [produtoFixture()],
    combos: [],
    banners: [bannerFixture()],
    horarios: [horarioFixture()],
    avaliacoes: [],
    aberto: true,
    ...patch,
  };
}
