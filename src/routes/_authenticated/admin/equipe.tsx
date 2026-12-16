import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChefHat, Crown, Mail, Pencil, Plus, Shield, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/ui";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  atualizarEmailUsuario,
  atualizarNomeUsuario,
  atualizarSenhaUsuario,
  criarUsuarioAdmin,
  definirPapelUsuario,
  excluirUsuarioAdmin,
  type PapelEquipe,
  type UsuarioAdmin,
} from "@/lib/admin-users";
import { sair } from "@/lib/auth";
import { dataHoraBR } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import { adminUsuariosQuery, chaves } from "@/lib/queries";
import { urlDoApp } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin/equipe")({
  component: EquipePage,
});

type Papel = PapelEquipe;

const PAPEL_ROTULO: Record<Papel, string> = {
  admin: "Administrador",
  gerente: "Gerente",
  garcom: "Garçom",
  cozinha: "Cozinha",
  cliente: "Cliente",
};

type FormularioUsuario = {
  nome: string;
  email: string;
  senha: string;
  papel: Papel;
};

const FORMULARIO_VAZIO: FormularioUsuario = {
  nome: "",
  email: "",
  senha: "",
  papel: "garcom",
};

function EquipePage() {
  useTitulo("Equipe");
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery(adminUsuariosQuery);
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<UsuarioAdmin | null>(null);
  const [form, setForm] = useState<FormularioUsuario>(FORMULARIO_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: chaves.adminUsuarios });
    await qc.invalidateQueries({ queryKey: chaves.adminPerfil });
  };

  const abrirCriacao = () => {
    setForm(FORMULARIO_VAZIO);
    setErroForm(null);
    setCriando(true);
  };

  const abrirEdicao = (usuario: UsuarioAdmin) => {
    setForm({
      nome: usuario.nome,
      email: usuario.email,
      senha: "",
      papel: usuario.papel,
    });
    setErroForm(null);
    setEditando(usuario);
  };

  const fechar = () => {
    if (salvando) return;
    setCriando(false);
    setEditando(null);
    setErroForm(null);
  };

  const salvarCriacao = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (form.nome.trim().length < 2) return setErroForm("Informe o nome.");
    if (!form.email.includes("@")) return setErroForm("Informe um e-mail válido.");
    if (form.senha.length < 6) return setErroForm("A senha deve ter pelo menos 6 caracteres.");
    setSalvando(true);
    try {
      await criarUsuarioAdmin({
        nome: form.nome.trim(),
        email: form.email.trim(),
        senha: form.senha,
        papel: form.papel,
      });
      toast.success("Usuário criado.");
      setCriando(false);
      await invalidar();
    } catch (erroCriacao) {
      setErroForm(
        erroCriacao instanceof Error ? erroCriacao.message : "Não foi possível criar o usuário.",
      );
    } finally {
      setSalvando(false);
    }
  };

  const salvarEdicao = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editando) return;
    setErroForm(null);
    if (form.nome.trim().length < 2) return setErroForm("Informe o nome.");
    if (!form.email.includes("@")) return setErroForm("Informe um e-mail válido.");
    if (form.senha && form.senha.length < 6)
      return setErroForm("A nova senha deve ter pelo menos 6 caracteres.");
    setSalvando(true);
    try {
      if (form.nome.trim() !== editando.nome) {
        await atualizarNomeUsuario(editando.id, form.nome.trim());
      }
      const emailMudou = form.email.trim().toLowerCase() !== editando.email.toLowerCase();
      if (emailMudou) {
        await atualizarEmailUsuario(editando.id, form.email.trim());
      }
      if (form.senha) {
        await atualizarSenhaUsuario(editando.id, form.senha);
      }
      if (form.papel !== editando.papel) {
        await definirPapelUsuario(editando.id, form.papel);
      }
      toast.success("Usuário atualizado.");
      setEditando(null);
      await invalidar();
      if (emailMudou && editando.eu) {
        toast.info("Entre novamente com o novo e-mail.");
        await qc.cancelQueries();
        qc.clear();
        await sair();
        window.location.assign(urlDoApp("/login"));
      }
    } catch (erroEdicao) {
      setErroForm(
        erroEdicao instanceof Error ? erroEdicao.message : "Não foi possível atualizar o usuário.",
      );
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (usuario: UsuarioAdmin) => {
    if (
      !window.confirm(
        `Excluir o acesso de ${usuario.nome || usuario.email}? Esta ação remove o usuário do Supabase.`,
      )
    ) {
      return;
    }
    try {
      await excluirUsuarioAdmin(usuario.id);
      toast.success("Usuário excluído.");
      await invalidar();
    } catch (erroExclusao) {
      toast.error(
        erroExclusao instanceof Error
          ? erroExclusao.message
          : "Não foi possível excluir o usuário.",
      );
    }
  };

  if (error) {
    return (
      <EstadoErro
        mensagem={error instanceof Error ? error.message : "Não foi possível carregar a equipe."}
        aoTentarNovamente={() => void refetch()}
      />
    );
  }

  const usuarios = data ?? [];
  const administradores = usuarios.filter((usuario) => usuario.papel === "admin").length;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Equipe"
        descricao="Crie acessos para administrador, gerente, garçom e cozinha. Cada perfil tem permissões próprias no painel."
        acao={
          <Button onClick={abrirCriacao}>
            <Plus className="h-4 w-4" /> Novo acesso
          </Button>
        }
      />

      <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <Shield className="h-4 w-4 text-gold" /> {administradores} administrador(es)
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Administrador e gerente cuidam do cardápio, reservas, mesas, relatórios e configurações. Garçom atende mesas e comandas. Cozinha acompanha e prepara os pedidos. Clientes não acessam o painel.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : usuarios.length ? (
        <div className="space-y-2">
          {usuarios.map((usuario) => (
            <div
              key={usuario.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3.5"
            >
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
                {usuario.papel === "admin" ? (
                  <Crown className="h-5 w-5 text-gold" />
                ) : usuario.papel === "cozinha" ? (
                  <ChefHat className="h-5 w-5 text-gold" />
                ) : usuario.papel === "gerente" ? (
                  <Shield className="h-5 w-5 text-gold" />
                ) : (
                  <UserRound className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium">{usuario.nome || "Sem nome"}</p>
                  <Badge cor={usuario.papel === "admin" ? "accent" : usuario.papel === "cliente" ? "neutral" : "success"}>
                    {PAPEL_ROTULO[usuario.papel]}
                  </Badge>
                  {usuario.eu ? <Badge cor="success">Você</Badge> : null}
                </div>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                  <Mail className="h-3 w-3 shrink-0" /> {usuario.email}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Criado em {dataHoraBR(usuario.criado_em)} • Último acesso:{" "}
                  {usuario.ultimo_acesso_em ? dataHoraBR(usuario.ultimo_acesso_em) : "nunca"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => abrirEdicao(usuario)}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
                {!usuario.eu ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-danger hover:bg-danger/10"
                    onClick={() => void excluir(usuario)}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Excluir
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EstadoVazio
          titulo="Nenhum usuário encontrado"
          descricao="Crie o primeiro acesso administrativo."
          icone={<Users className="h-6 w-6" />}
          acao={
            <Button onClick={abrirCriacao}>
              <Plus className="h-4 w-4" /> Novo acesso
            </Button>
          }
        />
      )}

      <Modal aberto={criando} aoFechar={fechar} titulo="Novo acesso">
        <form onSubmit={salvarCriacao} className="space-y-4">
          <Input
            label="Nome"
            obrigatorio
            value={form.nome}
            onChange={(event) => setForm({ ...form, nome: event.target.value })}
          />
          <Input
            label="E-mail"
            type="email"
            obrigatorio
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
          <Input
            label="Senha inicial"
            type="password"
            obrigatorio
            value={form.senha}
            onChange={(event) => setForm({ ...form, senha: event.target.value })}
            hint="Mínimo de 6 caracteres."
          />
          <Select
            label="Papel"
            value={form.papel}
            onChange={(event) => setForm({ ...form, papel: event.target.value as Papel })}
          >
            <option value="admin">Administrador</option>
            <option value="gerente">Gerente</option>
            <option value="garcom">Garçom</option>
            <option value="cozinha">Cozinha</option>
            <option value="cliente">Cliente</option>
          </Select>
          {erroForm ? (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={fechar} disabled={salvando}>
              Cancelar
            </Button>
            <Button type="submit" carregando={salvando}>
              Criar acesso
            </Button>
          </div>
        </form>
      </Modal>

      <Modal aberto={Boolean(editando)} aoFechar={fechar} titulo="Editar acesso">
        {editando ? (
          <form onSubmit={salvarEdicao} className="space-y-4">
            <Input
              label="Nome"
              obrigatorio
              value={form.nome}
              onChange={(event) => setForm({ ...form, nome: event.target.value })}
            />
            <Input
              label="E-mail"
              type="email"
              obrigatorio
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <Input
              label="Nova senha"
              type="password"
              value={form.senha}
              onChange={(event) => setForm({ ...form, senha: event.target.value })}
              placeholder="Deixe vazio para manter"
              hint="Opcional. Mínimo de 6 caracteres."
            />
            <Select
              label="Papel"
              value={form.papel}
              onChange={(event) => setForm({ ...form, papel: event.target.value as Papel })}
              disabled={editando.eu}
            >
              <option value="admin">Administrador</option>
              <option value="gerente">Gerente</option>
              <option value="garcom">Garçom</option>
              <option value="cozinha">Cozinha</option>
              <option value="cliente">Cliente</option>
            </Select>
            {editando.eu ? (
              <p className="rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                Você não pode remover o próprio acesso de administrador. Se alterar o seu e-mail,
                será necessário entrar novamente.
              </p>
            ) : null}
            {erroForm ? (
              <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
            ) : null}
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={fechar} disabled={salvando}>
                Cancelar
              </Button>
              <Button type="submit" carregando={salvando}>
                Salvar alterações
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
