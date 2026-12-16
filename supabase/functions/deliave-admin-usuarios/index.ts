import { erro, json, lerJson, preflight } from "../_shared/http.mjs";
import { requireAdmin } from "../_shared/supabase-admin.mjs";
import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2";

type Papel = "admin" | "gerente" | "garcom" | "cozinha" | "cliente";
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
const PAPEIS: Papel[] = ["admin", "gerente", "garcom", "cozinha", "cliente"];

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function papelValido(valor: unknown): Papel {
  return PAPEIS.includes(valor as Papel) ? (valor as Papel) : "cliente";
}

async function contarAdmins(admin: SupabaseClient) {
  const { count, error } = await admin
    .from("deliave_perfis")
    .select("id", { count: "exact", head: true })
    .eq("papel", "admin");
  if (error) throw error;
  return count ?? 0;
}

async function perfilDoUsuario(admin: SupabaseClient, id: string) {
  const { data, error } = await admin
    .from("deliave_perfis")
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
    .from("deliave_perfis")
    .upsert({ id: usuario.id, nome: nomeFinal, papel }, { onConflict: "id" });
  if (error) throw error;

  if (papel === "cliente") {
    const { error: erroFuncionario } = await admin
      .from("deliave_funcionarios")
      .update({ ativo: false })
      .eq("usuario_id", usuario.id);
    if (erroFuncionario) throw erroFuncionario;
    return;
  }

  const { data: existente, error: erroExistente } = await admin
    .from("deliave_funcionarios")
    .select("id")
    .eq("usuario_id", usuario.id)
    .maybeSingle();
  if (erroExistente) throw erroExistente;

  if (existente?.id) {
    const { error: erroAtualizar } = await admin
      .from("deliave_funcionarios")
      .update({
        nome: nomeFinal,
        email: usuario.email ?? null,
        papel,
        ativo: true,
      })
      .eq("id", existente.id);
    if (erroAtualizar) throw erroAtualizar;
  } else {
    const { error: erroInserir } = await admin.from("deliave_funcionarios").insert({
      usuario_id: usuario.id,
      nome: nomeFinal,
      email: usuario.email ?? null,
      papel,
      ativo: true,
    });
    if (erroInserir) throw erroInserir;
  }
}

Deno.serve(async (req) => {
  const cors = preflight(req);
  if (cors) return cors;
  if (req.method !== "POST") return erro("Método não permitido.", 405);

  try {
    const { admin, user: solicitante } = await requireAdmin(req, { pleno: true });
    const corpo = (await lerJson(req)) as Corpo;

    if (corpo.acao === "listar") {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (error) throw error;
      const { data: perfis, error: erroPerfis } = await admin
        .from("deliave_perfis")
        .select("id, nome, papel");
      if (erroPerfis) throw erroPerfis;
      const mapa = new Map((perfis ?? []).map((perfil) => [perfil.id, perfil]));
      // Lista somente usuários que possuem perfil na Deliave; contas de outros
      // aplicativos do projeto Supabase compartilhado não são expostas aqui.
      const usuarios = (data?.users ?? []).filter((usuario) => mapa.has(usuario.id));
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
      if (papel !== "admin" && eu) {
        throw new Error("Você não pode remover o seu próprio acesso de administrador.");
      }
      if (papel !== "admin") {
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
      // Remove apenas o acesso da equipe Deliave. A conta de autenticação é
      // compartilhada pelo projeto Supabase e pode pertencer a outro aplicativo.
      const { error: erroFuncionario } = await admin
        .from("deliave_funcionarios")
        .update({ ativo: false, usuario_id: null })
        .eq("usuario_id", id);
      if (erroFuncionario) throw erroFuncionario;
      const { error: erroPerfil } = await admin.from("deliave_perfis").delete().eq("id", id);
      if (erroPerfil) throw erroPerfil;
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
