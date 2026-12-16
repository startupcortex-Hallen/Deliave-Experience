import { supabase, urlAbsoluta } from "@/integrations/supabase/client";
import type { Papel } from "./types";

export type ResultadoAdmin = {
  userId: string | null;
  admin: boolean;
  papel: Papel | null;
  nome: string | null;
  erroConfiguracao?: boolean;
};

export const PAPEIS_EQUIPE: Papel[] = ["admin", "gerente", "garcom", "cozinha"];

export function papelDaEquipe(papel: Papel | null | undefined): boolean {
  return Boolean(papel && papel !== "cliente");
}

export function podeGerenciar(papel: Papel | null | undefined): boolean {
  return papel === "admin" || papel === "gerente";
}

export function podeOperar(papel: Papel | null | undefined): boolean {
  return papel === "admin" || papel === "gerente" || papel === "garcom";
}

export function podeCozinha(papel: Papel | null | undefined): boolean {
  return papel === "admin" || papel === "gerente" || papel === "cozinha";
}

export function rotaInicialPorPapel(papel: Papel | null | undefined): string {
  if (papel === "garcom") return "/admin/comandas";
  if (papel === "cozinha") return "/admin/cozinha";
  return "/admin";
}

export function papelRotulo(papel: Papel | null | undefined): string {
  switch (papel) {
    case "admin":
      return "Administrador";
    case "gerente":
      return "Gerente";
    case "garcom":
      return "Garçom";
    case "cozinha":
      return "Cozinha";
    default:
      return "Cliente";
  }
}

export async function verificarAcessoAdmin(): Promise<ResultadoAdmin> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { userId: null, admin: false, papel: null, nome: null };
  const { data: perfil, error: rpcError } = await supabase.rpc("deliave_perfil_atual");
  if (rpcError) {
    const mensagem = rpcError.message ?? "";
    const erroConfiguracao =
      rpcError.code === "PGRST202" ||
      rpcError.code === "PGRST205" ||
      /could not find the (function|table)|schema cache/i.test(mensagem);
    return {
      userId: data.user.id,
      admin: false,
      papel: null,
      nome: null,
      erroConfiguracao,
    };
  }
  const dados = (perfil && typeof perfil === "object" ? perfil : null) as {
    papel?: Papel;
    nome?: string | null;
  } | null;
  const papel = dados?.papel ?? null;
  return {
    userId: data.user.id,
    admin: papelDaEquipe(papel),
    papel,
    nome: dados?.nome ?? null,
  };
}

export async function entrar(email: string, senha: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password: senha,
  });
  if (error) throw error;
  return data;
}

export async function sair() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function recuperarSenha(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: urlAbsoluta("/redefinir-senha"),
  });
  if (error) throw error;
}

export async function atualizarSenha(novaSenha: string) {
  const { error } = await supabase.auth.updateUser({ password: novaSenha });
  if (error) throw error;
}

export function mensagemErro(erro: unknown): string {
  if (erro instanceof Error) return erro.message;
  if (erro && typeof erro === "object" && "message" in erro) {
    const msg = (erro as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  if (typeof erro === "string") return erro;
  return "Não foi possível concluir a operação.";
}
