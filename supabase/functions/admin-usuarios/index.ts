import { erro, json, lerJson, preflight } from "../_shared/http.mjs";
import { requireAdmin } from "../_shared/supabase-admin.mjs";
import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2";

type Papel = "admin" | "cliente";
type Acao =
  | "listar"
  | "criar"
  | "atualizar_nome"
  | "atualizar_email"
  | "atualizar_senha"
  | "definir_papel"
  | "excluir";

type Corpo = {
  acao?: Acao;
  id?: string;
  nome?: string;
  email?: string;
  senha?: string;
  papel?: Papel;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function papelValido(valor: unknown): Papel {
  return valor === "admin" ? "admin" : "cliente";
}

async function contarAdmins(admin: SupabaseClient) {
  const { count, error } = await admin
    .from("cardapio_exemplo_perfis")
    .select("id", { count: "exact", head: true })
    .eq("papel", "admin");
  if (error) throw error;
  return count ?? 0;
}

async function perfilDoUsuario(admin: SupabaseClient, id: string) {
  const { data, error } = await admin
    .from("cardapio_exemplo_perfis")
    .select("papel, nome")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function salvarPerfil(admin: SupabaseClient, usuario: User, papel: Papel, nome?: string) {
  const nomeFinal =
    nome ||
    texto(usuario.user_metadata?.full_name) ||
    texto(usuario.email).split("@")[0] ||
    "Usuário";
  const { error } = await admin
    .from("cardapio_exemplo_perfis")
    .upsert({ id: usuario.id, nome: nomeFinal, papel }, { onConflict: "id" });
  if (error) throw error;
}

Deno.serve(async (req) => {
  const cors = preflight(req);
  if (cors) return cors;
  if (req.method !== "POST") return erro("Método não permitido.", 405);

  try {
    const { admin, user: solicitante } = await requireAdmin(req);
    const corpo = (await lerJson(req)) as Corpo;

    if (corpo.acao === "listar") {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (error) throw error;
      const usuarios = data?.users ?? [];
      const ids = usuarios.map((usuario) => usuario.id);
      const { data: perfis, error: erroPerfis } = ids.length
        ? await admin.from("cardapio_exemplo_perfis").select("id, nome, papel").in("id", ids)
        : { data: [], error: null };
      if (erroPerfis) throw erroPerfis;
      const mapa = new Map((perfis ?? []).map((perfil) => [perfil.id, perfil]));
      return json({
        ok: true,
        usuarios: usuarios.map((usuario) => ({
          id: usuario.id,
          email: usuario.email ?? "",
          nome: mapa.get(usuario.id)?.nome ?? texto(usuario.user_metadata?.full_name),
          papel: mapa.get(usuario.id)?.papel ?? "cliente",
          criado_em: usuario.created_at,
          ultimo_acesso_em: usuario.last_sign_in_at ?? null,
          eu: usuario.id === solicitante.id,
        })),
      });
    }

    if (corpo.acao === "criar") {
      const nome = texto(corpo.nome);
      const email = texto(corpo.email).toLowerCase();
      const senha = texto(corpo.senha);
      const papel = papelValido(corpo.papel);
      if (nome.length < 2) throw new Error("Informe o nome do usuário.");
      if (!EMAIL.test(email)) throw new Error("Informe um e-mail válido.");
      if (senha.length < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");

      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: senha,
        email_confirm: true,
        user_metadata: { full_name: nome },
      });
      if (error) throw error;
      if (!data?.user) throw new Error("Não foi possível criar o usuário.");
      await salvarPerfil(admin, data.user, papel, nome);
      return json({ ok: true, id: data.user.id });
    }

    const id = texto(corpo.id);
    if (!id) throw new Error("Usuário não informado.");

    const { data: alvo, error: erroAlvo } = await admin.auth.admin.getUserById(id);
    if (erroAlvo || !alvo?.user) throw new Error("Usuário não encontrado.");
    const eu = id === solicitante.id;

    if (corpo.acao === "atualizar_nome") {
      const nome = texto(corpo.nome);
      if (nome.length < 2) throw new Error("Informe o nome.");
      const perfil = await perfilDoUsuario(admin, id);
      await salvarPerfil(admin, alvo.user, papelValido(perfil?.papel), nome);
      return json({ ok: true });
    }

    if (corpo.acao === "atualizar_email") {
      const email = texto(corpo.email).toLowerCase();
      if (!EMAIL.test(email)) throw new Error("Informe um e-mail válido.");
      const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
      if (error) throw error;
      return json({ ok: true });
    }

    if (corpo.acao === "atualizar_senha") {
      const senha = texto(corpo.senha);
      if (senha.length < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
      const { error } = await admin.auth.admin.updateUserById(id, { password: senha });
      if (error) throw error;
      return json({ ok: true });
    }

    if (corpo.acao === "definir_papel") {
      const papel = papelValido(corpo.papel);
      if (papel === "cliente" && eu) {
        throw new Error("Você não pode remover o seu próprio acesso de administrador.");
      }
      if (papel === "cliente") {
        const admins = await contarAdmins(admin);
        const perfil = await perfilDoUsuario(admin, id);
        if (perfil?.papel === "admin" && admins <= 1) {
          throw new Error("O sistema precisa de pelo menos um administrador.");
        }
      }
      const perfil = await perfilDoUsuario(admin, id);
      await salvarPerfil(admin, alvo.user, papel, perfil?.nome);
      return json({ ok: true });
    }

    if (corpo.acao === "excluir") {
      if (eu) throw new Error("Você não pode excluir a própria conta.");
      const admins = await contarAdmins(admin);
      const perfil = await perfilDoUsuario(admin, id);
      if (perfil?.papel === "admin" && admins <= 1) {
        throw new Error("O sistema precisa de pelo menos um administrador.");
      }
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
      return json({ ok: true });
    }

    return erro("Ação inválida.", 400);
  } catch (error) {
    const status = Number((error as { status?: number } | null)?.status ?? 0);
    return erro(
      error instanceof Error ? error.message : "Não foi possível concluir a operação.",
      status >= 400 && status <= 599 ? status : 400,
    );
  }
});
