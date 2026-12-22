export type StatusPedido =
  "novo" | "em_preparo" | "pronto" | "saiu_entrega" | "entregue" | "retirado" | "cancelado";

export type PagamentoProvedor = "manual" | "infinitepay";
export type PagamentoTipo = "online" | "pix" | "cartao";
export type PagamentoStatus =
  | "pendente"
  | "em_processamento"
  | "aprovado"
  | "recusado"
  | "cancelado"
  | "expirado"
  | "estornado"
  | "erro";

export type Pagamento = {
  id: string;
  pedido_id: string;
  provedor: "infinitepay";
  ambiente: "sandbox" | "producao";
  tipo: PagamentoTipo;
  status: PagamentoStatus;
  status_gateway: string | null;
  metodo: string | null;
  valor: number;
  moeda: string;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  gateway_checkout_id: string | null;
  gateway_external_reference: string;
  checkout_url: string | null;
  receipt_url: string | null;
  ultimo_erro: string | null;
  aprovado_em: string | null;
  expirado_em: string | null;
  sincronizado_em: string | null;
  created_at: string;
  updated_at: string;
};

export type PagamentoPublico = {
  infinitepay_ativo: boolean;
  online_ativo: boolean;
};

export type ResultadoPagamentoOnline = {
  ok: boolean;
  jaPago?: boolean;
  reutilizado?: boolean;
  cache?: boolean;
  tipo: PagamentoTipo;
  status: PagamentoStatus;
  checkoutUrl?: string | null;
  pagamento: Pagamento | null;
  mensagem?: string;
};

export type StatusIntegracaoPagamento =
  | "nao_configurado"
  | "aguardando_credenciais"
  | "configurado"
  | "testes_aprovados"
  | "producao_ativa";

export type StatusIntegracaoInfinitepay = {
  ok: boolean;
  status: StatusIntegracaoPagamento;
  ambiente: "producao";
  configurado: boolean;
  handleConfigurado: boolean;
  apiKeyConfigurado: boolean;
  faltando: string[];
  webhookUrl: string;
  appUrl: string;
  ativo: boolean;
  ultimoTesteOk: boolean;
  ultimoTesteEm: string | null;
  ultimoTesteAmbiente: string | null;
  ultimoTesteMensagem: string | null;
  comunicacao?: { ok: boolean; mensagem: string } | null;
  prontoParaProducao: boolean;
};

export type StatusImpressao = "pendente" | "processando" | "impresso" | "erro" | "cancelado";

export type Impressora = {
  id: string;
  nome: string;
  setor: string;
  largura_mm: 58 | 80;
  ativo: boolean;
  ultimo_ping_em: string | null;
  ultimo_info: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type TrabalhoImpressao = {
  id: string;
  pedido_id: string | null;
  impressora_id: string | null;
  tipo: "pedido" | "teste";
  setor: string;
  job_key: string;
  status: StatusImpressao;
  largura_mm: 58 | 80 | null;
  payload: Record<string, unknown>;
  tentativas: number;
  erro: string | null;
  reimpressao: boolean;
  solicitado_por: string | null;
  created_at: string;
  processing_at: string | null;
  completed_at: string | null;
  pedido_numero?: number | null;
  impressora_nome?: string | null;
};

export type EventoPagamento = {
  id: string;
  pagamento_id: string | null;
  pedido_id: string | null;
  origem: "criacao" | "webhook" | "sincronizacao" | "admin" | "teste";
  evento: string;
  status_anterior: string | null;
  status_novo: string | null;
  detalhe: Record<string, unknown>;
  created_at: string;
};

export type ConfiguracaoPagamento = {
  id: number;
  infinitepay_ativo: boolean;
  ultimo_teste_ok: boolean;
  ultimo_teste_em: string | null;
  ultimo_teste_ambiente: string | null;
  ultimo_teste_mensagem: string | null;
  created_at: string;
  updated_at: string;
};

export type Modalidade = "delivery" | "retirada" | "mesa";
export type FormaPagamento = "pix" | "dinheiro" | "cartao";
export type StatusPagamento = "pendente" | "pago" | "cancelado";
export type TipoCupom = "percentual" | "valor_fixo";
export type Papel = "admin" | "gerente" | "garcom" | "cozinha" | "cliente";

export type Configuracoes = {
  id: number;
  nome_estabelecimento: string;
  descricao: string | null;
  logo_url: string | null;
  banner_url: string | null;
  instagram_url: string | null;
  whatsapp: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  cep: string | null;
  mapa_url: string | null;
  cor_primaria: string;
  cor_secundaria: string;
  cor_destaque: string;
  cor_fundo: string;
  cor_texto: string;
  tipografia: string;
  aceita_delivery: boolean;
  aceita_retirada: boolean;
  taxa_entrega: number;
  frete_gratis_acima_de: number | null;
  pedido_minimo: number;
  tempo_entrega_min: number;
  tempo_retirada_min: number;
  status_abertura: "automatico" | "aberto" | "fechado";
  aceitando_pedidos: boolean;
  formas_pagamento: string[];
  mensagem_boas_vindas: string | null;
  rodape: string | null;
  reserva_ativa: boolean;
  reserva_duracao_min: number;
  reserva_intervalo_min: number;
  reserva_antecedencia_min: number;
  reserva_antecedencia_max_dias: number;
  reserva_confirmacao_automatica: boolean;
  reserva_max_pessoas: number;
  mapa_3d_ativo: boolean;
  mapa_3d_layout_demonstrativo: boolean;
  updated_at: string;
};

export type Categoria = {
  id: string;
  nome: string;
  descricao: string | null;
  imagem_url: string | null;
  ordem: number;
  ativo: boolean;
  destaque: boolean;
  permite_ponto_carne: boolean;
  created_at: string;
  updated_at: string;
};

export type Adicional = {
  id: string;
  produto_id: string;
  nome: string;
  descricao: string | null;
  preco: number;
  imagem_url: string | null;
  grupo: string;
  obrigatorio: boolean;
  min_qtd: number;
  max_qtd: number;
  disponivel: boolean;
  ordem: number;
  created_at: string;
  updated_at: string;
};

export type Hotspot3D = {
  id: string;
  titulo: string;
  descricao: string | null;
  posicao: string;
  normal: string | null;
};

export type Produto = {
  id: string;
  categoria_id: string;
  nome: string;
  descricao: string | null;
  preco: number;
  preco_promocional: number | null;
  imagem_url: string | null;
  galeria: string[];
  ingredientes: string[];
  disponivel: boolean;
  destaque: boolean;
  tempo_preparo_min: number | null;
  ordem: number;
  ativo: boolean;
  min_adicionais: number;
  max_adicionais: number;
  estoque: number | null;
  modelo_3d_glb_url: string | null;
  modelo_3d_usdz_url: string | null;
  largura_real_cm: number | null;
  altura_real_cm: number | null;
  profundidade_real_cm: number | null;
  escala_3d: number;
  hotspots_json: Hotspot3D[];
  modelo_3d_ativo: boolean;
  created_at: string;
  updated_at: string;
  adicionais: Adicional[];
};

export type ComboItem = {
  id: string;
  combo_id: string;
  produto_id: string;
  quantidade: number;
  produto_nome?: string;
};

export type ComboOpcao = {
  id: string;
  grupo_id: string;
  produto_id: string;
  produto_nome?: string;
  produto_disponivel?: boolean;
  quantidade: number;
  rotulo: string | null;
  ordem: number;
};

export type ComboGrupo = {
  id: string;
  combo_id: string;
  nome: string;
  min_qtd: number;
  max_qtd: number;
  obrigatorio: boolean;
  ordem: number;
  opcoes: ComboOpcao[];
};

export type Combo = {
  id: string;
  nome: string;
  descricao: string | null;
  imagem_url: string | null;
  preco: number;
  disponivel: boolean;
  destaque: boolean;
  ordem: number;
  ativo: boolean;
  created_at: string;
  updated_at: string;
  itens: ComboItem[];
  grupos: ComboGrupo[];
};

export type Banner = {
  id: string;
  titulo: string;
  subtitulo: string | null;
  imagem_url: string | null;
  link_url: string | null;
  ordem: number;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type Horario = {
  id: string;
  dia_semana: number;
  sequencia: number;
  fechado: boolean;
  abre: string | null;
  fecha: string | null;
  created_at: string;
  updated_at: string;
};

export type Cupom = {
  id: string;
  codigo: string;
  tipo: TipoCupom;
  valor: number;
  pedido_minimo: number;
  desconto_maximo: number | null;
  usos_maximos: number | null;
  usos: number;
  valido_de: string | null;
  valido_ate: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type ItemAdicional = {
  id: string;
  nome: string;
  preco: number;
};

export type ItemPedido = {
  id: string;
  pedido_id: string;
  produto_id: string | null;
  combo_id: string | null;
  nome: string;
  preco_unitario: number;
  quantidade: number;
  adicionais: ItemAdicional[];
  observacao: string | null;
  ponto_carne: string | null;
  created_at: string;
};

export type HistoricoPedido = {
  id: string;
  pedido_id: string;
  status_anterior: StatusPedido | null;
  status_novo: StatusPedido;
  observacao: string | null;
  created_at: string;
};

export type EnderecoPedido = {
  cep: string | null;
  endereco: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  referencia: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type Pedido = {
  id: string;
  numero: number;
  tracking_token?: string | null;
  cliente_nome: string;
  cliente_telefone: string;
  cliente_email: string | null;
  modalidade: Modalidade;
  origem: "site" | "garcom" | "admin";
  comanda_id: string | null;
  mesa_id: string | null;
  garcom_id: string | null;
  cep: string | null;
  endereco: string | null;
  numero_endereco: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  referencia: string | null;
  latitude: number | null;
  longitude: number | null;
  forma_pagamento: FormaPagamento;
  troco_para: number | null;
  status: StatusPedido;
  status_pagamento: StatusPagamento;
  pagamento_provedor: PagamentoProvedor;
  pagamento_online_tipo: PagamentoTipo | null;
  subtotal: number;
  taxa_entrega: number;
  desconto: number;
  total: number;
  cupom_codigo: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  itens: ItemPedido[];
  historico?: HistoricoPedido[];
  pagamento?: Pagamento | null;
};

export type Avaliacao = {
  id: string;
  pedido_id: string;
  cliente_nome: string | null;
  nota: number;
  comentario: string | null;
  resposta: string | null;
  respondido_em: string | null;
  aprovado: boolean;
  created_at: string;
  updated_at: string;
};

export type Perfil = {
  id: string;
  nome: string | null;
  papel: Papel;
  updated_at: string;
};

export type CardapioPublico = {
  configuracoes: Configuracoes;
  categorias: Categoria[];
  produtos: Produto[];
  combos: Combo[];
  banners: Banner[];
  horarios: Horario[];
  avaliacoes: Avaliacao[];
  aberto: boolean;
};

export type StatusPedidoRastreio = Pedido & {
  avaliacao?: { nota: number; comentario: string | null; aprovado: boolean } | null;
};

export type ResultadoPedido = {
  pedido_id: string;
  numero: number;
  tracking_token: string;
  subtotal: number;
  taxa_entrega: number;
  desconto: number;
  total: number;
};

export type StatusMesa = "livre" | "reservada" | "ocupada" | "bloqueada";

export type FormatoMesa = "redonda" | "quadrada" | "retangular" | "bistro" | "vip";

export type Mesa = {
  id: string;
  nome: string;
  capacidade: number;
  capacidade_min: number;
  area: string | null;
  setor_id: string | null;
  formato: FormatoMesa;
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
  altura: number;
  observacoes: string | null;
  bloqueada: boolean;
  motivo_bloqueio: string | null;
  ativa: boolean;
  versao: number;
  created_at: string;
  updated_at: string;
};

export type TipoElementoSalao =
  | "sofa"
  | "lounge"
  | "cadeira"
  | "banco"
  | "balcao"
  | "bar"
  | "palco"
  | "planta"
  | "parede"
  | "porta"
  | "janela"
  | "divisoria";

export type SetorSalao = {
  id: string;
  nome: string;
  slug: string;
  cor: string;
  descricao: string | null;
  ordem: number;
  ativo: boolean;
  created_at?: string;
  updated_at?: string;
};

export type ElementoSalao = {
  id: string;
  tipo: TipoElementoSalao;
  nome: string | null;
  setor_id: string | null;
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
  altura: number;
  cor: string | null;
  ativo: boolean;
  ordem: number;
  versao: number;
  created_at?: string;
  updated_at?: string;
};

export type StatusMesaSalao =
  | "disponivel"
  | "indisponivel"
  | "bloqueada"
  | "capacidade_incompativel"
  | "fora_do_turno";

export type MesaSalaoPublica = {
  id: string;
  nome: string;
  capacidade: number;
  capacidade_min: number;
  setor_id: string | null;
  formato: FormatoMesa;
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
  altura: number;
  observacoes: string | null;
  status: StatusMesaSalao;
  motivo: string | null;
};

export type ConfigSalao = {
  mapa_3d_ativo: boolean;
  mapa_3d_layout_demonstrativo: boolean;
};

export type SalaoPublico = {
  publicado: boolean;
  demonstrativo: boolean;
  data: string | null;
  hora: string | null;
  pessoas: number | null;
  duracao_min: number | null;
  turno_encontrado: boolean | null;
  motivo: string | null;
  setores: SetorSalao[];
  mesas: MesaSalaoPublica[];
  elementos: ElementoSalao[];
};

export type SalaoAdminSnapshot = {
  setores: SetorSalao[];
  mesas: Mesa[];
  elementos: ElementoSalao[];
  config: ConfigSalao;
};

export type MapaMesa = Mesa & {
  status: StatusMesa;
  reserva_id: string | null;
  reserva_codigo: string | null;
  reserva_hora: string | null;
  reserva_cliente: string | null;
  reserva_pessoas: number | null;
  reserva_status: string | null;
  comanda_id: string | null;
  comanda_numero: number | null;
  comanda_total: number | null;
  comanda_aberta_em: string | null;
  comanda_garcom: string | null;
};

export type TurnoReserva = {
  id: string;
  nome: string;
  dia_semana: number;
  abre: string;
  fecha: string;
  intervalo_min: number;
  duracao_min: number;
  capacidade_por_horario: number | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type BloqueioReserva = {
  id: string;
  data: string;
  hora_inicio: string | null;
  hora_fim: string | null;
  mesa_id: string | null;
  motivo: string | null;
  created_at: string;
};

export type StatusReserva = "pendente" | "confirmada" | "cancelada" | "concluida";

export type Reserva = {
  id: string;
  codigo: string;
  cliente_id: string | null;
  cliente_nome: string;
  cliente_telefone: string;
  cliente_email: string | null;
  data: string;
  hora: string;
  duracao_min: number;
  pessoas: number;
  mesa_id: string;
  mesa_nome?: string | null;
  status: StatusReserva;
  observacoes: string | null;
  origem: "site" | "admin" | "whatsapp";
  criado_por: string | null;
  created_at: string;
  updated_at: string;
};

export type HorarioDisponivel = {
  horario: string;
  disponivel: boolean;
  motivo: string | null;
  mesas_disponiveis: number;
  capacidade_restante: number | null;
};

export type ReservaPublica = {
  id: string;
  codigo: string;
  status: StatusReserva;
  data: string;
  hora: string;
  duracao_min: number;
  pessoas: number;
  cliente_nome: string;
  observacoes: string | null;
  mesa_nome: string;
  mesa_capacidade: number;
  criado_em: string;
};

export type StatusComanda = "aberta" | "fechada" | "cancelada";

export type Comanda = {
  id: string;
  numero: number;
  mesa_id: string;
  mesa_nome?: string | null;
  mesa_capacidade?: number | null;
  reserva_id: string | null;
  garcom_id: string | null;
  garcom_nome?: string | null;
  cliente_id: string | null;
  cliente_nome: string | null;
  status: StatusComanda;
  aberta_em: string;
  fechada_em: string | null;
  subtotal: number;
  desconto: number;
  total: number;
  forma_pagamento: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  pedidos?: Pedido[];
};

export type Cliente = {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
};

export type Funcionario = {
  id: string;
  usuario_id: string | null;
  nome: string;
  email: string | null;
  telefone: string | null;
  papel: Exclude<Papel, "cliente">;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type PontoCarne =
  | "mal_passado"
  | "ao_ponto_para_malpassado"
  | "ao_ponto"
  | "ao_ponto_para_bem_passado"
  | "bem_passado";
