import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "./auth";
import {
  mapItemPedido,
  mapPagamento,
  mapPedido,
} from "./mappers";
import type {
  BloqueioReserva,
  Cliente,
  Comanda,
  ConfigSalao,
  ElementoSalao,
  FormatoMesa,
  Funcionario,
  HorarioDisponivel,
  MapaMesa,
  Mesa,
  MesaSalaoPublica,
  Pagamento,
  Pedido,
  PontoCarne,
  Reserva,
  ReservaPublica,
  SalaoAdminSnapshot,
  SalaoPublico,
  SetorSalao,
  StatusComanda,
  StatusMesa,
  StatusMesaSalao,
  StatusReserva,
  TipoElementoSalao,
  TurnoReserva,
} from "./types";

type Row = Record<string, unknown>;

const rows = (data: unknown): Row[] => (Array.isArray(data) ? (data as Row[]) : []);
const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const textoNulo = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const numero = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const booleano = (v: unknown): boolean => v === true;

function falhar(erro: { message?: string; code?: string } | null): never {
  if (erro) {
    if (erro.code === "42501" || erro.message?.includes("row-level security")) {
      throw new Error("Seu usuário não tem permissão para esta operação.");
    }
    throw new Error(mensagemErro(erro));
  }
  throw new Error("Não foi possível concluir a operação.");
}

function horaCurta(valor: unknown): string {
  const textoHora = texto(valor);
  return textoHora.slice(0, 5);
}

function mapReserva(row: Row): Reserva {
  const mesa = (row.mesa && typeof row.mesa === "object" ? row.mesa : null) as Row | null;
  return {
    id: texto(row.id),
    codigo: texto(row.codigo),
    cliente_id: textoNulo(row.cliente_id),
    cliente_nome: texto(row.cliente_nome),
    cliente_telefone: texto(row.cliente_telefone),
    cliente_email: textoNulo(row.cliente_email),
    data: texto(row.data),
    hora: horaCurta(row.hora),
    duracao_min: numero(row.duracao_min),
    pessoas: numero(row.pessoas),
    mesa_id: texto(row.mesa_id),
    mesa_nome: textoNulo(row.mesa_nome) ?? (mesa ? textoNulo(mesa.nome) : null),
    status: (texto(row.status) as StatusReserva) || "pendente",
    observacoes: textoNulo(row.observacoes),
    origem: (texto(row.origem) as Reserva["origem"]) || "site",
    criado_por: textoNulo(row.criado_por),
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

function mapReservaPublica(row: Row): ReservaPublica {
  return {
    id: texto(row.id),
    codigo: texto(row.codigo),
    status: (texto(row.status) as StatusReserva) || "pendente",
    data: texto(row.data),
    hora: horaCurta(row.hora),
    duracao_min: numero(row.duracao_min),
    pessoas: numero(row.pessoas),
    cliente_nome: texto(row.cliente_nome),
    observacoes: textoNulo(row.observacoes),
    mesa_nome: texto(row.mesa_nome),
    mesa_capacidade: numero(row.mesa_capacidade),
    criado_em: texto(row.criado_em),
  };
}

const FORMATOS_MESA_VALIDOS: FormatoMesa[] = [
  "redonda",
  "quadrada",
  "retangular",
  "bistro",
  "vip",
];

const TIPOS_ELEMENTO_VALIDOS: TipoElementoSalao[] = [
  "sofa",
  "lounge",
  "cadeira",
  "banco",
  "balcao",
  "bar",
  "palco",
  "planta",
  "parede",
  "porta",
  "janela",
  "divisoria",
];

function mapFormatoMesa(valor: unknown): FormatoMesa {
  return FORMATOS_MESA_VALIDOS.includes(valor as FormatoMesa) ? (valor as FormatoMesa) : "quadrada";
}

function mapTipoElemento(valor: unknown): TipoElementoSalao {
  return TIPOS_ELEMENTO_VALIDOS.includes(valor as TipoElementoSalao)
    ? (valor as TipoElementoSalao)
    : "planta";
}

function mapMesa(row: Row): Mesa {
  const capacidade = numero(row.capacidade);
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    capacidade,
    capacidade_min: Math.max(1, Math.min(capacidade || 1, numero(row.capacidade_min) || 1)),
    area: textoNulo(row.area),
    setor_id: textoNulo(row.setor_id),
    formato: mapFormatoMesa(row.formato),
    posicao_x: numero(row.posicao_x),
    posicao_y: numero(row.posicao_y),
    rotacao: numero(row.rotacao),
    largura: numero(row.largura) || 1.2,
    profundidade: numero(row.profundidade) || 1.2,
    altura: numero(row.altura) || 0.76,
    observacoes: textoNulo(row.observacoes),
    bloqueada: booleano(row.bloqueada),
    motivo_bloqueio: textoNulo(row.motivo_bloqueio),
    ativa: row.ativa !== false,
    versao: numero(row.versao) || 1,
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

function mapSetor(row: Row): SetorSalao {
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    slug: texto(row.slug),
    cor: texto(row.cor) || "#B18A4A",
    descricao: textoNulo(row.descricao),
    ordem: numero(row.ordem),
    ativo: row.ativo !== false,
    created_at: textoNulo(row.created_at) ?? undefined,
    updated_at: textoNulo(row.updated_at) ?? undefined,
  };
}

function mapElementoSalao(row: Row): ElementoSalao {
  return {
    id: texto(row.id),
    tipo: mapTipoElemento(row.tipo),
    nome: textoNulo(row.nome),
    setor_id: textoNulo(row.setor_id),
    posicao_x: numero(row.posicao_x),
    posicao_y: numero(row.posicao_y),
    rotacao: numero(row.rotacao),
    largura: numero(row.largura) || 1,
    profundidade: numero(row.profundidade) || 1,
    altura: numero(row.altura) || 1,
    cor: textoNulo(row.cor),
    ativo: row.ativo !== false,
    ordem: numero(row.ordem),
    versao: numero(row.versao) || 1,
    created_at: textoNulo(row.created_at) ?? undefined,
    updated_at: textoNulo(row.updated_at) ?? undefined,
  };
}

function mapMesaPublica(row: Row): MesaSalaoPublica {
  const capacidade = numero(row.capacidade);
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    capacidade,
    capacidade_min: numero(row.capacidade_min) || 1,
    setor_id: textoNulo(row.setor_id),
    formato: mapFormatoMesa(row.formato),
    posicao_x: numero(row.posicao_x),
    posicao_y: numero(row.posicao_y),
    rotacao: numero(row.rotacao),
    largura: numero(row.largura) || 1.2,
    profundidade: numero(row.profundidade) || 1.2,
    altura: numero(row.altura) || 0.76,
    observacoes: textoNulo(row.observacoes),
    status: (texto(row.status) as StatusMesaSalao) || "indisponivel",
    motivo: textoNulo(row.motivo),
  };
}

function mapMapaMesa(row: Row): MapaMesa {
  return {
    ...mapMesa(row),
    status: (texto(row.status) as StatusMesa) || "livre",
    reserva_id: textoNulo(row.reserva_id),
    reserva_codigo: textoNulo(row.reserva_codigo),
    reserva_hora: row.reserva_hora ? horaCurta(row.reserva_hora) : null,
    reserva_cliente: textoNulo(row.reserva_cliente),
    reserva_pessoas: row.reserva_pessoas == null ? null : numero(row.reserva_pessoas),
    reserva_status: textoNulo(row.reserva_status),
    comanda_id: textoNulo(row.comanda_id),
    comanda_numero: row.comanda_numero == null ? null : numero(row.comanda_numero),
    comanda_total: row.comanda_total == null ? null : numero(row.comanda_total),
    comanda_aberta_em: textoNulo(row.comanda_aberta_em),
    comanda_garcom: textoNulo(row.comanda_garcom),
  };
}

function mapTurno(row: Row): TurnoReserva {
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    dia_semana: numero(row.dia_semana),
    abre: horaCurta(row.abre),
    fecha: horaCurta(row.fecha),
    intervalo_min: numero(row.intervalo_min),
    duracao_min: numero(row.duracao_min),
    capacidade_por_horario:
      row.capacidade_por_horario == null ? null : numero(row.capacidade_por_horario),
    ativo: row.ativo !== false,
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

function mapBloqueio(row: Row): BloqueioReserva {
  return {
    id: texto(row.id),
    data: texto(row.data),
    hora_inicio: row.hora_inicio ? horaCurta(row.hora_inicio) : null,
    hora_fim: row.hora_fim ? horaCurta(row.hora_fim) : null,
    mesa_id: textoNulo(row.mesa_id),
    motivo: textoNulo(row.motivo),
    created_at: texto(row.created_at),
  };
}

function mapCliente(row: Row): Cliente {
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    telefone: texto(row.telefone),
    email: textoNulo(row.email),
    observacoes: textoNulo(row.observacoes),
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

function mapFuncionario(row: Row): Funcionario {
  return {
    id: texto(row.id),
    usuario_id: textoNulo(row.usuario_id),
    nome: texto(row.nome),
    email: textoNulo(row.email),
    telefone: textoNulo(row.telefone),
    papel: (texto(row.papel) as Funcionario["papel"]) || "garcom",
    ativo: row.ativo !== false,
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

function mapComanda(row: Row): Comanda {
  const mesa = (row.mesa && typeof row.mesa === "object" ? row.mesa : null) as Row | null;
  return {
    id: texto(row.id),
    numero: numero(row.numero),
    mesa_id: texto(row.mesa_id),
    mesa_nome: textoNulo(row.mesa_nome) ?? (mesa ? textoNulo(mesa.nome) : null),
    mesa_capacidade:
      row.mesa_capacidade == null
        ? mesa
          ? numero(mesa.capacidade)
          : null
        : numero(row.mesa_capacidade),
    reserva_id: textoNulo(row.reserva_id),
    garcom_id: textoNulo(row.garcom_id),
    garcom_nome: textoNulo(row.garcom_nome),
    cliente_id: textoNulo(row.cliente_id),
    cliente_nome: textoNulo(row.cliente_nome),
    status: (texto(row.status) as StatusComanda) || "aberta",
    aberta_em: texto(row.aberta_em),
    fechada_em: textoNulo(row.fechada_em),
    subtotal: numero(row.subtotal),
    desconto: numero(row.desconto),
    total: numero(row.total),
    forma_pagamento: textoNulo(row.forma_pagamento),
    observacoes: textoNulo(row.observacoes),
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

// ---------------------------------------------------------------------------
// Reservas (público)
// ---------------------------------------------------------------------------

export async function horariosDisponiveis(
  data: string,
  pessoas: number,
): Promise<HorarioDisponivel[]> {
  const { data: resposta, error } = await supabase.rpc("deliave_horarios_disponiveis", {
    p_data: data,
    p_pessoas: pessoas,
  });
  if (error) falhar(error);
  return rows(resposta).map((row) => ({
    horario: horaCurta(row.horario),
    disponivel: booleano(row.disponivel),
    motivo: textoNulo(row.motivo),
    mesas_disponiveis: numero(row.mesas_disponiveis),
    capacidade_restante:
      row.capacidade_restante == null ? null : numero(row.capacidade_restante),
  }));
}

export async function criarReserva(entrada: {
  data: string;
  hora: string;
  pessoas: number;
  nome: string;
  telefone: string;
  email?: string;
  observacoes?: string;
  mesaId?: string | null;
}): Promise<ReservaPublica> {
  const { data, error } = entrada.mesaId
    ? await supabase.rpc("deliave_criar_reserva_mesa", {
        p_data: entrada.data,
        p_hora: entrada.hora,
        p_mesa_id: entrada.mesaId,
        p_pessoas: entrada.pessoas,
        p_nome: entrada.nome,
        p_telefone: entrada.telefone,
        p_email: entrada.email ?? null,
        p_observacoes: entrada.observacoes ?? null,
      })
    : await supabase.rpc("deliave_criar_reserva", {
        p_data: entrada.data,
        p_hora: entrada.hora,
        p_pessoas: entrada.pessoas,
        p_nome: entrada.nome,
        p_telefone: entrada.telefone,
        p_email: entrada.email ?? null,
        p_observacoes: entrada.observacoes ?? null,
      });
  if (error) falhar(error);
  const row = rows(data)[0];
  if (!row) falhar(null);
  return {
    id: texto(row.id),
    codigo: texto(row.codigo),
    status: (texto(row.status) as StatusReserva) || "pendente",
    data: texto(row.data),
    hora: horaCurta(row.hora),
    duracao_min: numero(row.duracao_min),
    mesa_nome: texto(row.mesa_nome),
    pessoas: numero(row.pessoas),
    cliente_nome: entrada.nome.trim(),
    observacoes: entrada.observacoes?.trim() || null,
    mesa_capacidade: 0,
    criado_em: new Date().toISOString(),
  };
}

export async function consultarReserva(
  codigo: string,
  telefone: string,
): Promise<ReservaPublica | null> {
  const { data, error } = await supabase.rpc("deliave_consultar_reserva", {
    p_codigo: codigo,
    p_telefone: telefone,
  });
  if (error) falhar(error);
  if (!data || typeof data !== "object") return null;
  return mapReservaPublica(data as Row);
}

// ---------------------------------------------------------------------------
// Reservas (administração)
// ---------------------------------------------------------------------------

export async function carregarReservas(): Promise<Reserva[]> {
  const { data, error } = await supabase
    .from("deliave_reservas")
    .select("*, mesa:deliave_mesas(nome, capacidade)")
    .order("data", { ascending: false })
    .order("hora", { ascending: false })
    .limit(500);
  if (error) falhar(error);
  return rows(data).map(mapReserva);
}

export async function atualizarStatusReserva(id: string, status: StatusReserva): Promise<void> {
  const { error } = await supabase.rpc("deliave_admin_status_reserva", {
    p_id: id,
    p_status: status,
  });
  if (error) falhar(error);
}

export async function reagendarReserva(entrada: {
  id: string;
  data: string;
  hora: string;
  pessoas?: number;
  mesaId?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("deliave_admin_reagendar_reserva", {
    p_id: entrada.id,
    p_data: entrada.data,
    p_hora: entrada.hora,
    p_pessoas: entrada.pessoas ?? null,
    p_mesa_id: entrada.mesaId ?? null,
  });
  if (error) falhar(error);
}

export async function carregarTurnosReserva(): Promise<TurnoReserva[]> {
  const { data, error } = await supabase
    .from("deliave_turnos_reserva")
    .select("*")
    .order("dia_semana")
    .order("abre");
  if (error) falhar(error);
  return rows(data).map(mapTurno);
}

export async function salvarTurnoReserva(
  dados: Partial<TurnoReserva> & {
    nome: string;
    dia_semana: number;
    abre: string;
    fecha: string;
  },
): Promise<TurnoReserva> {
  const registro = {
    nome: dados.nome.trim(),
    dia_semana: dados.dia_semana,
    abre: dados.abre,
    fecha: dados.fecha,
    intervalo_min: dados.intervalo_min ?? 30,
    duracao_min: dados.duracao_min ?? 90,
    capacidade_por_horario: dados.capacidade_por_horario ?? null,
    ativo: dados.ativo ?? true,
  };
  const resposta = dados.id
    ? await supabase
        .from("deliave_turnos_reserva")
        .update(registro)
        .eq("id", dados.id)
        .select("*")
        .single()
    : await supabase.from("deliave_turnos_reserva").insert(registro).select("*").single();
  if (resposta.error) falhar(resposta.error);
  return mapTurno(resposta.data as Row);
}

export async function excluirTurnoReserva(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_turnos_reserva").delete().eq("id", id);
  if (error) falhar(error);
}

export async function carregarBloqueios(): Promise<BloqueioReserva[]> {
  const { data, error } = await supabase
    .from("deliave_bloqueios")
    .select("*")
    .order("data", { ascending: false });
  if (error) falhar(error);
  return rows(data).map(mapBloqueio);
}

export async function salvarBloqueio(entrada: {
  data: string;
  hora_inicio?: string | null;
  hora_fim?: string | null;
  mesa_id?: string | null;
  motivo?: string | null;
}): Promise<BloqueioReserva> {
  const { data, error } = await supabase
    .from("deliave_bloqueios")
    .insert({
      data: entrada.data,
      hora_inicio: entrada.hora_inicio || null,
      hora_fim: entrada.hora_fim || null,
      mesa_id: entrada.mesa_id || null,
      motivo: entrada.motivo?.trim() || null,
    })
    .select("*")
    .single();
  if (error) falhar(error);
  return mapBloqueio(data as Row);
}

export async function excluirBloqueio(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_bloqueios").delete().eq("id", id);
  if (error) falhar(error);
}

// ---------------------------------------------------------------------------
// Mesas e mapa
// ---------------------------------------------------------------------------

export async function carregarMesas(): Promise<Mesa[]> {
  const { data, error } = await supabase
    .from("deliave_mesas")
    .select("*")
    .order("nome");
  if (error) falhar(error);
  return rows(data).map(mapMesa);
}

export async function salvarMesa(
  dados: Partial<Mesa> & { nome: string; capacidade: number },
): Promise<Mesa> {
  const registro = {
    nome: dados.nome.trim(),
    capacidade: dados.capacidade,
    area: dados.area?.trim() || null,
    posicao_x: dados.posicao_x ?? 0,
    posicao_y: dados.posicao_y ?? 0,
    bloqueada: dados.bloqueada ?? false,
    motivo_bloqueio: dados.motivo_bloqueio?.trim() || null,
    ativa: dados.ativa ?? true,
  };
  const resposta = dados.id
    ? await supabase
        .from("deliave_mesas")
        .update(registro)
        .eq("id", dados.id)
        .select("*")
        .single()
    : await supabase.from("deliave_mesas").insert(registro).select("*").single();
  if (resposta.error) falhar(resposta.error);
  return mapMesa(resposta.data as Row);
}

export async function excluirMesa(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_mesas").delete().eq("id", id);
  if (error) falhar(error);
}

export async function alternarBloqueioMesa(
  id: string,
  bloqueada: boolean,
  motivo?: string | null,
): Promise<void> {
  const { error } = await supabase
    .from("deliave_mesas")
    .update({ bloqueada, motivo_bloqueio: bloqueada ? motivo?.trim() || null : null })
    .eq("id", id);
  if (error) falhar(error);
}

export async function carregarMapaMesas(): Promise<MapaMesa[]> {
  const { data, error } = await supabase.rpc("deliave_mapa_mesas");
  if (error) falhar(error);
  return rows(data).map(mapMapaMesa);
}

// ---------------------------------------------------------------------------
// Salão 3D: leitura pública, snapshot administrativo e salvamento atômico
// ---------------------------------------------------------------------------

export class ErroConflitoSalao extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroConflitoSalao";
  }
}

export type DadosSalvarSalao = {
  config?: Partial<ConfigSalao>;
  setores?: SetorSalao[];
  mesas?: Partial<Mesa>[];
  elementos?: Partial<ElementoSalao>[];
  remover_mesas?: string[];
  remover_elementos?: string[];
  remover_setores?: string[];
};

function objetoJson(valor: unknown): Row {
  if (typeof valor === "string") {
    try {
      const parsed: unknown = JSON.parse(valor);
      return parsed && typeof parsed === "object" ? (parsed as Row) : {};
    } catch {
      return {};
    }
  }
  return valor && typeof valor === "object" ? (valor as Row) : {};
}

function mapSalaoAdminSnapshot(valor: unknown): SalaoAdminSnapshot {
  const obj = objetoJson(valor);
  const config = objetoJson(obj.config);
  return {
    setores: rows(obj.setores).map(mapSetor),
    mesas: rows(obj.mesas).map(mapMesa),
    elementos: rows(obj.elementos).map(mapElementoSalao),
    config: {
      mapa_3d_ativo: config.mapa_3d_ativo === true,
      mapa_3d_layout_demonstrativo: config.mapa_3d_layout_demonstrativo !== false,
    },
  };
}

export async function carregarSalaoPublico(entrada?: {
  data?: string | null;
  hora?: string | null;
  pessoas?: number | null;
}): Promise<SalaoPublico> {
  const { data, error } = await supabase.rpc("deliave_salao_publico", {
    p_data: entrada?.data || null,
    p_hora: entrada?.hora || null,
    p_pessoas: entrada?.pessoas ?? null,
  });
  if (error) falhar(error);
  const obj = objetoJson(data);
  return {
    publicado: obj.publicado === true,
    demonstrativo: obj.demonstrativo !== false,
    data: textoNulo(obj.data),
    hora: obj.hora ? horaCurta(obj.hora) : null,
    pessoas: obj.pessoas == null ? null : numero(obj.pessoas),
    duracao_min: obj.duracao_min == null ? null : numero(obj.duracao_min),
    turno_encontrado: typeof obj.turno_encontrado === "boolean" ? obj.turno_encontrado : null,
    motivo: textoNulo(obj.motivo),
    setores: rows(obj.setores).map(mapSetor),
    mesas: rows(obj.mesas).map(mapMesaPublica),
    elementos: rows(obj.elementos).map(mapElementoSalao),
  };
}

export async function carregarSalaoAdminSnapshot(): Promise<SalaoAdminSnapshot> {
  const { data, error } = await supabase.rpc("deliave_admin_salao_snapshot");
  if (error) falhar(error);
  if (!data) falhar(null);
  return mapSalaoAdminSnapshot(data);
}

export async function salvarSalaoAdmin(dados: DadosSalvarSalao): Promise<SalaoAdminSnapshot> {
  const { data, error } = await supabase.rpc("deliave_admin_salvar_salao", {
    p_dados: dados,
  });
  if (error) {
    if (error.code === "40001") throw new ErroConflitoSalao(error.message);
    falhar(error);
  }
  if (!data) falhar(null);
  return mapSalaoAdminSnapshot(data);
}

export async function gerarLayoutInicialSalao(): Promise<SalaoAdminSnapshot> {
  const { data, error } = await supabase.rpc("deliave_admin_gerar_layout_inicial");
  if (error) falhar(error);
  if (!data) falhar(null);
  return mapSalaoAdminSnapshot(data);
}

// ---------------------------------------------------------------------------
// Comandas, garçons e cozinha
// ---------------------------------------------------------------------------

export async function carregarFuncionarios(): Promise<Funcionario[]> {
  const { data, error } = await supabase
    .from("deliave_funcionarios")
    .select("*")
    .order("nome");
  if (error) falhar(error);
  return rows(data).map(mapFuncionario);
}

async function nomesGarcons(ids: string[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return new Map();
  const { data } = await supabase
    .from("deliave_funcionarios")
    .select("usuario_id, nome")
    .in("usuario_id", unicos);
  return new Map(rows(data).map((row) => [texto(row.usuario_id), texto(row.nome)]));
}

export async function carregarComandas(status?: StatusComanda): Promise<Comanda[]> {
  let consulta = supabase
    .from("deliave_comandas")
    .select("*, mesa:deliave_mesas(nome, capacidade)")
    .order("aberta_em", { ascending: false })
    .limit(300);
  if (status) consulta = consulta.eq("status", status);
  const { data, error } = await consulta;
  if (error) falhar(error);
  const lista = rows(data).map(mapComanda);
  const nomes = await nomesGarcons(lista.map((c) => c.garcom_id ?? ""));
  return lista.map((c) => ({ ...c, garcom_nome: nomes.get(c.garcom_id ?? "") ?? null }));
}

export async function carregarComandaDetalhe(id: string): Promise<Comanda | null> {
  const { data, error } = await supabase
    .from("deliave_comandas")
    .select("*, mesa:deliave_mesas(nome, capacidade)")
    .eq("id", id)
    .maybeSingle();
  if (error) falhar(error);
  if (!data) return null;
  const comanda = mapComanda(data as Row);
  const { data: pedidosData, error: erroPedidos } = await supabase
    .from("deliave_pedidos")
    .select("*")
    .eq("comanda_id", id)
    .order("created_at", { ascending: true });
  if (erroPedidos) falhar(erroPedidos);
  const pedidosRows = rows(pedidosData);
  const ids = pedidosRows.map((p) => texto(p.id));
  const itensPorPedido = new Map<string, ReturnType<typeof mapItemPedido>[]>();
  if (ids.length) {
    const { data: itensData, error: erroItens } = await supabase
      .from("deliave_itens_pedido")
      .select("*")
      .in("pedido_id", ids)
      .order("created_at");
    if (erroItens) falhar(erroItens);
    for (const item of rows(itensData)) {
      const mapeado = mapItemPedido(item);
      const lista = itensPorPedido.get(mapeado.pedido_id) ?? [];
      lista.push(mapeado);
      itensPorPedido.set(mapeado.pedido_id, lista);
    }
    const nomes = await nomesGarcons(pedidosRows.map((p) => texto(p.garcom_id)));
    comanda.garcom_nome = nomes.get(comanda.garcom_id ?? "") ?? null;
  }
  comanda.pedidos = pedidosRows.map((row) =>
    mapPedido(row, itensPorPedido.get(texto(row.id)) ?? []),
  );
  return comanda;
}

export async function abrirComanda(entrada: {
  mesaId: string;
  clienteNome?: string;
  observacoes?: string;
}): Promise<{ id: string; numero: number }> {
  const { data, error } = await supabase.rpc("deliave_abrir_comanda", {
    p_mesa_id: entrada.mesaId,
    p_cliente_nome: entrada.clienteNome?.trim() || null,
    p_observacoes: entrada.observacoes?.trim() || null,
  });
  if (error) falhar(error);
  const row = rows(data)[0];
  if (!row) falhar(null);
  return { id: texto(row.id), numero: numero(row.numero) };
}

export type ItemPedidoComanda = {
  produto_id?: string;
  combo_id?: string;
  quantidade: number;
  adicionais: string[];
  ponto_carne?: PontoCarne | null;
  observacao?: string;
};

export async function enviarPedidoComanda(
  comandaId: string,
  itens: ItemPedidoComanda[],
  observacoes?: string,
): Promise<{ pedido_id: string; numero: number; total: number }> {
  const { data, error } = await supabase.rpc("deliave_enviar_pedido_comanda", {
    p_comanda_id: comandaId,
    p_itens: itens,
    p_observacoes: observacoes?.trim() || null,
  });
  if (error) falhar(error);
  const row = rows(data)[0];
  if (!row) falhar(null);
  return {
    pedido_id: texto(row.pedido_id),
    numero: numero(row.numero),
    total: numero(row.total),
  };
}

export async function atualizarStatusPedidoRpc(
  pedidoId: string,
  status: Pedido["status"],
): Promise<void> {
  const { error } = await supabase.rpc("deliave_atualizar_status_pedido", {
    p_pedido_id: pedidoId,
    p_status: status,
  });
  if (error) falhar(error);
}

export async function fecharComanda(entrada: {
  comandaId: string;
  formaPagamento: string;
  desconto: number;
  observacoes?: string;
}): Promise<{ subtotal: number; desconto: number; total: number }> {
  const { data, error } = await supabase.rpc("deliave_fechar_comanda", {
    p_comanda_id: entrada.comandaId,
    p_forma_pagamento: entrada.formaPagamento,
    p_desconto: entrada.desconto,
    p_observacoes: entrada.observacoes?.trim() || null,
  });
  if (error) falhar(error);
  const row = rows(data)[0];
  return {
    subtotal: numero(row?.subtotal),
    desconto: numero(row?.desconto),
    total: numero(row?.total),
  };
}

export async function cancelarComanda(comandaId: string, motivo?: string): Promise<void> {
  const { error } = await supabase.rpc("deliave_cancelar_comanda", {
    p_comanda_id: comandaId,
    p_motivo: motivo?.trim() || null,
  });
  if (error) falhar(error);
}

export type PedidoCozinha = Pedido & {
  mesa_nome?: string | null;
  comanda_numero?: number | null;
};

export async function carregarPedidosCozinha(): Promise<PedidoCozinha[]> {
  const { data, error } = await supabase
    .from("deliave_pedidos")
    .select("*")
    .in("status", ["novo", "em_preparo", "pronto"])
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) falhar(error);
  const pedidosRows = rows(data);
  const ids = pedidosRows.map((p) => texto(p.id));
  if (!ids.length) return [];
  const { data: itensData, error: erroItens } = await supabase
    .from("deliave_itens_pedido")
    .select("*")
    .in("pedido_id", ids)
    .order("created_at");
  if (erroItens) falhar(erroItens);
  const itensPorPedido = new Map<string, ReturnType<typeof mapItemPedido>[]>();
  for (const item of rows(itensData)) {
    const mapeado = mapItemPedido(item);
    const lista = itensPorPedido.get(mapeado.pedido_id) ?? [];
    lista.push(mapeado);
    itensPorPedido.set(mapeado.pedido_id, lista);
  }
  const comandaIds = [...new Set(pedidosRows.map((p) => texto(p.comanda_id)).filter(Boolean))];
  const mesaIds = [...new Set(pedidosRows.map((p) => texto(p.mesa_id)).filter(Boolean))];
  const comandasPorId = new Map<string, Row>();
  if (comandaIds.length) {
    const { data: comandasData } = await supabase
      .from("deliave_comandas")
      .select("id, numero, mesa_id")
      .in("id", comandaIds);
    for (const c of rows(comandasData)) comandasPorId.set(texto(c.id), c);
  }
  const mesasPorId = new Map<string, string>();
  if (mesaIds.length) {
    const { data: mesasData } = await supabase
      .from("deliave_mesas")
      .select("id, nome")
      .in("id", mesaIds);
    for (const m of rows(mesasData)) mesasPorId.set(texto(m.id), texto(m.nome));
  }
  return pedidosRows.map((row) => {
    const base = mapPedido(row, itensPorPedido.get(texto(row.id)) ?? []);
    const comanda = base.comanda_id ? comandasPorId.get(base.comanda_id) : undefined;
    return {
      ...base,
      mesa_nome: base.mesa_id ? (mesasPorId.get(base.mesa_id) ?? null) : null,
      comanda_numero: comanda ? numero(comanda.numero) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

export async function carregarClientes(): Promise<Cliente[]> {
  const { data, error } = await supabase
    .from("deliave_clientes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) falhar(error);
  return rows(data).map(mapCliente);
}

export async function salvarCliente(
  dados: Partial<Cliente> & { nome: string; telefone: string },
): Promise<Cliente> {
  const registro = {
    nome: dados.nome.trim(),
    telefone: dados.telefone.replace(/\D/g, ""),
    email: dados.email?.trim() || null,
    observacoes: dados.observacoes?.trim() || null,
  };
  const resposta = dados.id
    ? await supabase
        .from("deliave_clientes")
        .update(registro)
        .eq("id", dados.id)
        .select("*")
        .single()
    : await supabase.from("deliave_clientes").insert(registro).select("*").single();
  if (resposta.error) falhar(resposta.error);
  return mapCliente(resposta.data as Row);
}

export async function excluirCliente(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_clientes").delete().eq("id", id);
  if (error) falhar(error);
}

// ---------------------------------------------------------------------------
// Relatórios
// ---------------------------------------------------------------------------

export async function carregarDadosRelatorios(dias = 30): Promise<{
  pedidos: Pedido[];
  pagamentos: Pagamento[];
  reservas: Reserva[];
}> {
  const desde = new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString();
  const [pedidosResposta, pagamentosResposta, reservasResposta] = await Promise.all([
    supabase
      .from("deliave_pedidos")
      .select("*")
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("deliave_pagamentos")
      .select("*")
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("deliave_reservas")
      .select("*")
      .gte("created_at", desde)
      .order("data", { ascending: false })
      .limit(1000),
  ]);
  if (pedidosResposta.error) falhar(pedidosResposta.error);
  if (pagamentosResposta.error) falhar(pagamentosResposta.error);
  if (reservasResposta.error) falhar(reservasResposta.error);
  const pedidosRows = rows(pedidosResposta.data);
  const ids = pedidosRows.map((p) => texto(p.id));
  const itensPorPedido = new Map<string, ReturnType<typeof mapItemPedido>[]>();
  if (ids.length) {
    const { data: itensData } = await supabase
      .from("deliave_itens_pedido")
      .select("*")
      .in("pedido_id", ids);
    for (const item of rows(itensData)) {
      const mapeado = mapItemPedido(item);
      const lista = itensPorPedido.get(mapeado.pedido_id) ?? [];
      lista.push(mapeado);
      itensPorPedido.set(mapeado.pedido_id, lista);
    }
  }
  return {
    pedidos: pedidosRows.map((row) =>
      mapPedido(row, itensPorPedido.get(texto(row.id)) ?? []),
    ),
    pagamentos: rows(pagamentosResposta.data).map(mapPagamento),
    reservas: rows(reservasResposta.data).map(mapReserva),
  };
}
