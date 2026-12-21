import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "./auth";

type Row = Record<string, unknown>;
const rows = (d: unknown): Row[] => (Array.isArray(d) ? (d as Row[]) : []);
const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const textoNulo = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const numero = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

function falhar(erro: { message?: string; code?: string } | null): never {
  if (erro) throw new Error(mensagemErro(erro));
  throw new Error("Não foi possível concluir a operação.");
}

export type MovimentacaoEstoque = {
  id: string;
  produto_id: string;
  produto_nome: string | null;
  tipo: string;
  delta: number;
  saldo_anterior: number;
  saldo_novo: number;
  motivo: string | null;
  pedido_id: string | null;
  comanda_id: string | null;
  created_at: string;
};

export async function carregarMovimentacoesEstoque(): Promise<MovimentacaoEstoque[]> {
  const { data, error } = await supabase
    .from("deliave_estoque_movimentacoes")
    .select("*, produto:deliave_produtos(nome)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) falhar(error);
  return rows(data).map((row) => {
    const produto = row.produto && typeof row.produto === "object" ? (row.produto as Row) : null;
    return {
      id: texto(row.id),
      produto_id: texto(row.produto_id),
      produto_nome: produto ? texto(produto.nome) : null,
      tipo: texto(row.tipo),
      delta: numero(row.delta),
      saldo_anterior: numero(row.saldo_anterior),
      saldo_novo: numero(row.saldo_novo),
      motivo: textoNulo(row.motivo),
      pedido_id: textoNulo(row.pedido_id),
      comanda_id: textoNulo(row.comanda_id),
      created_at: texto(row.created_at),
    };
  });
}

export async function ajustarEstoque(produtoId: string, novoEstoque: number, motivo: string) {
  const { data, error } = await supabase.rpc("deliave_ajustar_estoque", {
    p_produto_id: produtoId,
    p_novo_estoque: novoEstoque,
    p_motivo: motivo,
  });
  if (error) falhar(error);
  return numero(data);
}

export type CrmTemplate = {
  id: string;
  nome: string;
  canal: "whatsapp" | "email";
  assunto: string | null;
  corpo: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

function mapTemplate(row: Row): CrmTemplate {
  return {
    id: texto(row.id),
    nome: texto(row.nome),
    canal: (texto(row.canal) as CrmTemplate["canal"]) || "whatsapp",
    assunto: textoNulo(row.assunto),
    corpo: texto(row.corpo),
    ativo: row.ativo !== false,
    created_at: texto(row.created_at),
    updated_at: texto(row.updated_at),
  };
}

export async function carregarCrmTemplates(): Promise<CrmTemplate[]> {
  const { data, error } = await supabase.from("deliave_crm_templates").select("*").order("nome");
  if (error) falhar(error);
  return rows(data).map(mapTemplate);
}

export async function salvarCrmTemplate(
  dados: Partial<CrmTemplate> & { nome: string; corpo: string },
): Promise<CrmTemplate> {
  const registro = {
    nome: dados.nome.trim(),
    canal: dados.canal ?? "whatsapp",
    assunto: dados.assunto?.trim() || null,
    corpo: dados.corpo.trim(),
    ativo: dados.ativo ?? true,
  };
  const resposta = dados.id
    ? await supabase.from("deliave_crm_templates").update(registro).eq("id", dados.id).select("*").single()
    : await supabase.from("deliave_crm_templates").insert(registro).select("*").single();
  if (resposta.error) falhar(resposta.error);
  return mapTemplate(resposta.data as Row);
}

export async function excluirCrmTemplate(id: string): Promise<void> {
  const { error } = await supabase.from("deliave_crm_templates").delete().eq("id", id);
  if (error) falhar(error);
}

export type CrmMeta = {
  id: string;
  ano: number;
  mes: number;
  meta_valor: number;
  meta_negocios: number;
};

export async function carregarCrmMetas(): Promise<CrmMeta[]> {
  const { data, error } = await supabase
    .from("deliave_crm_metas")
    .select("*")
    .order("ano", { ascending: false })
    .order("mes", { ascending: false });
  if (error) falhar(error);
  return rows(data).map((row) => ({
    id: texto(row.id),
    ano: numero(row.ano),
    mes: numero(row.mes),
    meta_valor: numero(row.meta_valor),
    meta_negocios: numero(row.meta_negocios),
  }));
}

export async function salvarCrmMeta(dados: {
  ano: number;
  mes: number;
  meta_valor: number;
  meta_negocios: number;
}): Promise<CrmMeta> {
  const { data, error } = await supabase
    .from("deliave_crm_metas")
    .upsert(dados, { onConflict: "ano,mes" })
    .select("*")
    .single();
  if (error) falhar(error);
  return {
    id: texto(data.id),
    ano: numero(data.ano),
    mes: numero(data.mes),
    meta_valor: numero(data.meta_valor),
    meta_negocios: numero(data.meta_negocios),
  };
}

export type PerfilEquipe = { id: string; nome: string | null; papel: string };

export async function carregarPerfisEquipe(): Promise<PerfilEquipe[]> {
  const { data, error } = await supabase
    .from("deliave_perfis")
    .select("id, nome, papel")
    .in("papel", ["admin", "gerente", "garcom", "cozinha"])
    .order("nome");
  if (error) falhar(error);
  return rows(data).map((row) => ({
    id: texto(row.id),
    nome: textoNulo(row.nome),
    papel: texto(row.papel),
  }));
}
