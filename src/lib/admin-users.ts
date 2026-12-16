import { supabase } from "@/integrations/supabase/client";

export type PapelEquipe = "admin" | "gerente" | "garcom" | "cozinha" | "cliente";

export type UsuarioAdmin = {
  id: string;
  email: string;
  nome: string;
  papel: PapelEquipe;
  criado_em: string;
  ultimo_acesso_em: string | null;
  eu: boolean;
};

async function chamar<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("deliave-admin-usuarios", { body: corpo });
  if (error) {
    let mensagem = error.message || "Não foi possível falar com o servidor.";
    try {
      const contexto = await (error as { context?: Response }).context?.json();
      if (contexto?.error) mensagem = String(contexto.error);
    } catch {
      // Mantém a mensagem original do cliente.
    }
    throw new Error(mensagem);
  }
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export async function listarUsuariosAdmin(): Promise<UsuarioAdmin[]> {
  const dados = await chamar<{ usuarios: UsuarioAdmin[] }>({ acao: "listar" });
  return dados.usuarios;
}

export async function criarUsuarioAdmin(entrada: {
  nome: string;
  email: string;
  senha: string;
  papel: PapelEquipe;
}): Promise<void> {
  await chamar({ acao: "criar", ...entrada });
}

export async function atualizarNomeUsuario(id: string, nome: string): Promise<void> {
  await chamar({ acao: "atualizar_nome", id, nome });
}

export async function atualizarEmailUsuario(id: string, email: string): Promise<void> {
  await chamar({ acao: "atualizar_email", id, email });
}

export async function atualizarSenhaUsuario(id: string, senha: string): Promise<void> {
  await chamar({ acao: "atualizar_senha", id, senha });
}

export async function definirPapelUsuario(id: string, papel: PapelEquipe): Promise<void> {
  await chamar({ acao: "definir_papel", id, papel });
}

export async function excluirUsuarioAdmin(id: string): Promise<void> {
  await chamar({ acao: "excluir", id });
}
