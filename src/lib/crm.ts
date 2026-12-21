import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "./auth";

type Row = Record<string, unknown>;
const rows = (data: unknown): Row[] => (Array.isArray(data) ? (data as Row[]) : []);
const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const textoNulo = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const numero = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export type CrmEtapaTipo = "aberto" | "ganho" | "perdido";

export type CrmEtapa = {
  id: string;
  nome: string;
  cor: string;
  ordem: number;
  tipo: CrmEtapaTipo;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type CrmNegocio = {
  id: string;
  titulo: string;
  cliente_id: string | null;
  contato_nome: string | null;
  contato_telefone: string | null;
  contato_email: string | null;
  etapa_id: string;
  motivo_perda?: string | null;
  reserva_id?: string | null;
  pedido_id?: string | null;
  valor: number;
  probabilidade: number;
  origem: string;
  responsavel_id: string | null;
  proxima_acao_em: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  etapa?: CrmEtapa | null;
  cliente?: { id: string; nome: string; telefone: string; email: string | null } | null;
};

export type CrmAtividade = {
  id: string;
  titulo: string;
  tipo: string;
  descricao: string | null;
  cliente_id: string | null;
  negocio_id: string | null;
  responsavel_id: string | null;
  data_hora: string | null;
  concluida: boolean;
  concluida_em: string | null;
  created_at: string;
  updated_at: string;
  cliente?: { id: string; nome: string } | null;
  negocio?: { id: string; titulo: string } | null;
};

export type CrmNota = {
  id: string;
  cliente_id: string | null;
  negocio_id: string | null;
  conteudo: string;
  autor_id: string | null;
  created_at: string;
};

export type CrmEtiqueta = {
  id: string;
  nome: string;
  cor: string;
  created_at: string;
};

export type CrmClienteEtiqueta = {
  cliente_id: string;
  etiqueta_id: string;
  etiqueta?: CrmEtiqueta | null;
};

export type CrmDashboard = {
  clientes_total: number;
  clientes_novos_mes: number;
  reservas_hoje: number;
  reservas_pendentes: number;
  pedidos_hoje: number;
  faturamento_hoje: number;
  faturamento_mes: number;
  comandas_abertas: number;
  cozinha_pendente: number;
  mesas_total: number;
  mesas_livres: number;
  mesas_ocupadas: number;
  negocios_abertos: number;
  pipeline_valor: number;
  tarefas_pendentes: number;
  tarefas_atrasadas: number;
  notas_total: number;
};

function falhar(erro: { message?: string; code?: string } | null): never {
  if (erro) {
    if (erro.code === "23503") throw new Error("Este registro está em uso e não pode ser excluído.");
    if (erro.code === "23505") throw new Error("Já existe um registro com esse nome.");
    if (erro.code === "42501" || erro.message?.includes("row-level security")) {
      throw new Error("Seu usuário não tem permissão para esta ação no CRM.");
    }
    throw new Error(mensagemErro(erro));
  }
  throw new Error("Não foi possível concluir a operação.");
}

function mapEtapa(row: Row): CrmEtapa {
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    cor: texto(row.cor) || "#B18A4A",
    ordem: numero(row.ordem),
    tipo: (texto(row.tipo) as CrmEtapaTipo) || "aberto",
    ativo: row.ativo !== false,
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

function mapNegocio(row: Row): CrmNegocio {
  const etapa = row.etapa && typeof row.etapa === "object" ? mapEtapa(row.etapa as Row) : null;
  const clienteRow =
    row.cliente && typeof row.cliente === "object" ? (row.cliente as Row) : null;
  return {
    id: texto(row.id),
    titulo: texto(row.titulo),
    cliente_id: textoNulo(row.cliente_id),
    contato_nome: textoNulo(row.contato_nome),
    contato_telefone: textoNulo(row.contato_telefone),
    contato_email: textoNulo(row.contato_email),
    etapa_id: texto(row.etapa_id),
    motivo_perda: textoNulo(row.motivo_perda),
    reserva_id: textoNulo(row.reserva_id),
    pedido_id: textoNulo(row.pedido_id),
    valor: numero(row.valor),
    probabilidade: numero(row.probabilidade),
    origem: texto(row.origem) || "outro",
    responsavel_id: textoNulo(row.responsavel_id),
    proxima_acao_em: textoNulo(row.proxima_acao_em),
    observacoes: textoNulo(row.observacoes),
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
    etapa,
    cliente: clienteRow
      ? {
          id: texto(clienteRow.id),
          nome: texto(clienteRow.nome),
          telefone: texto(clienteRow.telefone),
          email: textoNulo(clienteRow.email),
        }
      : null,
  };
}

function mapAtividade(row: Row): CrmAtividade {
  const cliente = row.cliente && typeof row.cliente === "object" ? (row.cliente as Row) : null;
  const negocio = row.negocio && typeof row.negocio === "object" ? (row.negocio as Row) : null;
  return {
    id: texto(row.id),
    titulo: texto(row.titulo),
    tipo: texto(row.tipo) || "tarefa",
    descricao: textoNulo(row.descricao),
    cliente_id: textoNulo(row.cliente_id),
    negocio_id: textoNulo(row.negocio_id),
    responsavel_id: textoNulo(row.responsavel_id),
    data_hora: textoNulo(row.data_hora),
    concluida: row.concluida === true,
    concluida_em: textoNulo(row.concluida_em),
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
    cliente: cliente ? { id: texto(cliente.id), nome: texto(cliente.nome) } : null,
    negocio: negocio ? { id: texto(negocio.id), titulo: texto(negocio.titulo) } : null,
  };
}

function mapNota(row: Row): CrmNota {
  return {
    id: texto(row.id),
    cliente_id: textoNulo(row.cliente_id),
    negocio_id: textoNulo(row.negocio_id),
    conteudo: texto(row.conteudo),
    autor_id: textoNulo(row.autor_id),
    created_at: texto(row.created_at),
  };
}

function mapEtiqueta(row: Row): CrmEtiqueta {
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    cor: texto(row.cor) || "#B18A4A",
    created_at: texto(row.created_at),
  };
}

export async function carregarCrmDashboard(): Promise<CrmDashboard> {
  const { data, error } = await supabase.rpc("deliave_crm_dashboard");
  if (error) falhar(error);
  const row = (data && typeof data === "object" ? data : {}) as Row;
  return {
    clientes_total: numero(row.clientes_total),
    clientes_novos_mes: numero(row.clientes_novos_mes),
    reservas_hoje: numero(row.reservas_hoje),
    reservas_pendentes: numero(row.reservas_pendentes),
    pedidos_hoje: numero(row.pedidos_hoje),
    faturamento_hoje: numero(row.faturamento_hoje),
    faturamento_mes: numero(row.faturamento_mes),
    comandas_abertas: numero(row.comandas_abertas),
    cozinha_pendente: numero(row.cozinha_pendente),
    mesas_total: numero(row.mesas_total),
    mesas_livres: numero(row.mesas_livres),
    mesas_ocupadas: numero(row.mesas_ocupadas),
    negocios_abertos: numero(row.negocios_abertos),
    pipeline_valor: numero(row.pipeline_valor),
    tarefas_pendentes: numero(row.tarefas_pendentes),
    tarefas_atrasadas: numero(row.tarefas_atrasadas),
    notas_total: numero(row.notas_total),
  };
}

export async function carregarCrmEtapas(): Promise<CrmEtapa[]> {
  const { data, error } = await supabase
    .from("deliave_crm_etapas")
    .select("*")
    .order("ordem")
    .order("created_at");
  if (error) falhar(error);
  return rows(data).map(mapEtapa);
}

export async function salvarCrmEtapa(
  dados: Partial<CrmEtapa> & { nome: string },
): Promise<CrmEtapa> {
  const registro = {
    nome: dados.nome.trim(),
    cor: dados.cor || "#B18A4A",
    ordem: dados.ordem ?? 0,
    tipo: dados.tipo ?? "aberto",
    ativo: dados.ativo ?? true,
  };
  const resposta = dados.id
    ? await supabase
        .from("deliave_crm_etapas")
        .update(registro)
        .eq("id", dados.id)
        .select("*")
        .single()
    : await supabase.from("deliave_crm_etapas").insert(registro).select("*").single();
  if (resposta.error) falhar(resposta.error);
  return mapEtapa(resposta.data as Row);
}

export async function excluirCrmEtapa(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_crm_etapas").delete().eq("id", id);
  if (error) falhar(error);
}

export async function carregarCrmNegocios(): Promise<CrmNegocio[]> {
  const { data, error } = await supabase
    .from("deliave_crm_negocios")
    .select("*, etapa:deliave_crm_etapas(*), cliente:deliave_clientes(id,nome,telefone,email)")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) falhar(error);
  return rows(data).map(mapNegocio);
}

export async function salvarCrmNegocio(
  dados: Partial<CrmNegocio> & { titulo: string; etapa_id: string },
): Promise<CrmNegocio> {
  const registro = {
    titulo: dados.titulo.trim(),
    cliente_id: dados.cliente_id || null,
    contato_nome: dados.contato_nome?.trim() || null,
    contato_telefone: dados.contato_telefone?.trim() || null,
    contato_email: dados.contato_email?.trim() || null,
    etapa_id: dados.etapa_id,
    valor: dados.valor ?? 0,
    probabilidade: dados.probabilidade ?? 0,
    origem: dados.origem || "outro",
    responsavel_id: dados.responsavel_id || null,
    proxima_acao_em: dados.proxima_acao_em || null,
    observacoes: dados.observacoes?.trim() || null,
    motivo_perda: dados.motivo_perda?.trim() || null,
  };
  const resposta = dados.id
    ? await supabase
        .from("deliave_crm_negocios")
        .update(registro)
        .eq("id", dados.id)
        .select("*, etapa:deliave_crm_etapas(*), cliente:deliave_clientes(id,nome,telefone,email)")
        .single()
    : await supabase
        .from("deliave_crm_negocios")
        .insert(registro)
        .select("*, etapa:deliave_crm_etapas(*), cliente:deliave_clientes(id,nome,telefone,email)")
        .single();
  if (resposta.error) falhar(resposta.error);
  return mapNegocio(resposta.data as Row);
}

export async function moverCrmNegocio(id: string, etapaId: string): Promise<void> {
  const { error } = await supabase
    .from("deliave_crm_negocios")
    .update({ etapa_id: etapaId })
    .eq("id", id);
  if (error) falhar(error);
}

export async function excluirCrmNegocio(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_crm_negocios").delete().eq("id", id);
  if (error) falhar(error);
}

export async function carregarCrmAtividades(): Promise<CrmAtividade[]> {
  const { data, error } = await supabase
    .from("deliave_crm_atividades")
    .select(
      "*, cliente:deliave_clientes(id,nome), negocio:deliave_crm_negocios(id,titulo)",
    )
    .order("concluida", { ascending: true })
    .order("data_hora", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) falhar(error);
  return rows(data).map(mapAtividade);
}

export async function salvarCrmAtividade(
  dados: Partial<CrmAtividade> & { titulo: string },
): Promise<CrmAtividade> {
  const registro = {
    titulo: dados.titulo.trim(),
    tipo: dados.tipo || "tarefa",
    descricao: dados.descricao?.trim() || null,
    cliente_id: dados.cliente_id || null,
    negocio_id: dados.negocio_id || null,
    responsavel_id: dados.responsavel_id || null,
    data_hora: dados.data_hora || null,
    concluida: dados.concluida ?? false,
    concluida_em: dados.concluida ? new Date().toISOString() : null,
  };
  const resposta = dados.id
    ? await supabase
        .from("deliave_crm_atividades")
        .update(registro)
        .eq("id", dados.id)
        .select("*, cliente:deliave_clientes(id,nome), negocio:deliave_crm_negocios(id,titulo)")
        .single()
    : await supabase
        .from("deliave_crm_atividades")
        .insert(registro)
        .select("*, cliente:deliave_clientes(id,nome), negocio:deliave_crm_negocios(id,titulo)")
        .single();
  if (resposta.error) falhar(resposta.error);
  return mapAtividade(resposta.data as Row);
}

export async function concluirCrmAtividade(id: string, concluida: boolean): Promise<void> {
  const { error } = await supabase
    .from("deliave_crm_atividades")
    .update({ concluida, concluida_em: concluida ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) falhar(error);
}

export async function excluirCrmAtividade(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_crm_atividades").delete().eq("id", id);
  if (error) falhar(error);
}

export async function carregarCrmNotas(filtro?: {
  clienteId?: string;
  negocioId?: string;
}): Promise<CrmNota[]> {
  let consulta = supabase
    .from("deliave_crm_notas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (filtro?.clienteId) consulta = consulta.eq("cliente_id", filtro.clienteId);
  if (filtro?.negocioId) consulta = consulta.eq("negocio_id", filtro.negocioId);
  const { data, error } = await consulta;
  if (error) falhar(error);
  return rows(data).map(mapNota);
}

export async function salvarCrmNota(entrada: {
  clienteId?: string | null;
  negocioId?: string | null;
  conteudo: string;
}): Promise<CrmNota> {
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("deliave_crm_notas")
    .insert({
      cliente_id: entrada.clienteId || null,
      negocio_id: entrada.negocioId || null,
      conteudo: entrada.conteudo.trim(),
      autor_id: userData.user?.id ?? null,
    })
    .select("*")
    .single();
  if (error) falhar(error);
  return mapNota(data as Row);
}

export async function excluirCrmNota(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_crm_notas").delete().eq("id", id);
  if (error) falhar(error);
}

export async function carregarCrmEtiquetas(): Promise<CrmEtiqueta[]> {
  const { data, error } = await supabase
    .from("deliave_crm_etiquetas")
    .select("*")
    .order("nome");
  if (error) falhar(error);
  return rows(data).map(mapEtiqueta);
}

export async function salvarCrmEtiqueta(
  dados: Partial<CrmEtiqueta> & { nome: string },
): Promise<CrmEtiqueta> {
  const registro = { nome: dados.nome.trim(), cor: dados.cor || "#B18A4A" };
  const resposta = dados.id
    ? await supabase
        .from("deliave_crm_etiquetas")
        .update(registro)
        .eq("id", dados.id)
        .select("*")
        .single()
    : await supabase.from("deliave_crm_etiquetas").insert(registro).select("*").single();
  if (resposta.error) falhar(resposta.error);
  return mapEtiqueta(resposta.data as Row);
}

export async function excluirCrmEtiqueta(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_crm_etiquetas").delete().eq("id", id);
  if (error) falhar(error);
}

export async function carregarCrmClienteEtiquetas(): Promise<CrmClienteEtiqueta[]> {
  const { data, error } = await supabase
    .from("deliave_crm_contato_etiquetas")
    .select("cliente_id, etiqueta_id, etiqueta:deliave_crm_etiquetas(*)");
  if (error) falhar(error);
  return rows(data).map((row) => ({
    cliente_id: texto(row.cliente_id),
    etiqueta_id: texto(row.etiqueta_id),
    etiqueta:
      row.etiqueta && typeof row.etiqueta === "object"
        ? mapEtiqueta(row.etiqueta as Row)
        : null,
  }));
}

export async function adicionarEtiquetaCliente(
  clienteId: string,
  etiquetaId: string,
): Promise<void> {
  const { error } = await supabase
    .from("deliave_crm_contato_etiquetas")
    .insert({ cliente_id: clienteId, etiqueta_id: etiquetaId });
  if (error && error.code !== "23505") falhar(error);
}

export async function removerEtiquetaCliente(
  clienteId: string,
  etiquetaId: string,
): Promise<void> {
  const { error } = await supabase
    .from("deliave_crm_contato_etiquetas")
    .delete()
    .eq("cliente_id", clienteId)
    .eq("etiqueta_id", etiquetaId);
  if (error) falhar(error);
}
