import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Contact, Mail, Pencil, Phone, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader, BotaoExcluir } from "@/components/admin/ui";
import { EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { adminClientesQuery, chaves } from "@/lib/queries";
import { excluirCliente, salvarCliente } from "@/lib/operacao";
import { usePerfilAdmin, useRealtimeInvalidate } from "@/hooks/use-admin";
import { dataBR, formatarTelefone } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type { Cliente } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/admin/clientes")({
  component: ClientesPage,
});

const CLIENTE_VAZIO = {
  id: "",
  nome: "",
  telefone: "",
  email: "",
  observacoes: "",
};

function ClientesPage() {
  useTitulo("Clientes");
  const { operacao } = usePerfilAdmin();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, isFetching } = useQuery(adminClientesQuery);
  const [busca, setBusca] = useState("");
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState(CLIENTE_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  useRealtimeInvalidate("deliave-admin-clientes", ["deliave_clientes"], [chaves.adminClientes]);

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: chaves.adminClientes });
  };

  const clientes = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = data ?? [];
    if (!termo) return lista;
    return lista.filter((cliente) =>
      [cliente.nome, cliente.telefone, cliente.email ?? "", cliente.observacoes ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(termo),
    );
  }, [data, busca]);

  const abrirNovo = () => {
    setForm(CLIENTE_VAZIO);
    setErroForm(null);
    setModalAberto(true);
  };

  const abrirEdicao = (cliente: Cliente) => {
    setForm({
      id: cliente.id,
      nome: cliente.nome,
      telefone: cliente.telefone,
      email: cliente.email ?? "",
      observacoes: cliente.observacoes ?? "",
    });
    setErroForm(null);
    setModalAberto(true);
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (form.nome.trim().length < 2) return setErroForm("Informe o nome do cliente.");
    if (form.telefone.replace(/\D/g, "").length < 8) {
      return setErroForm("Informe um telefone válido com DDD.");
    }
    setSalvando(true);
    try {
      await salvarCliente({
        id: form.id || undefined,
        nome: form.nome,
        telefone: form.telefone,
        email: form.email,
        observacoes: form.observacoes,
      });
      toast.success(form.id ? "Cliente atualizado." : "Cliente cadastrado.");
      setModalAberto(false);
      await invalidar();
    } catch (erroSalvar) {
      setErroForm(
        erroSalvar instanceof Error ? erroSalvar.message : "Não foi possível salvar o cliente.",
      );
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (cliente: Cliente) => {
    try {
      await excluirCliente(cliente.id);
      toast.success("Cliente excluído.");
      await invalidar();
    } catch (erroExclusao) {
      toast.error(
        erroExclusao instanceof Error ? erroExclusao.message : "Não foi possível excluir o cliente.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Clientes"
        descricao="Cadastro alimentado automaticamente pelas reservas, com histórico de contatos e observações da casa."
        acao={
          <>
            <Button variant="outline" onClick={() => void refetch()} carregando={isFetching}>
              <RefreshCw className="h-4 w-4" /> Atualizar
            </Button>
            {operacao ? (
              <Button onClick={abrirNovo}>
                <Plus className="h-4 w-4" /> Novo cliente
              </Button>
            ) : null}
          </>
        }
      />

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          placeholder="Buscar por nome, telefone, e-mail ou observação..."
          className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        />
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : error || !data ? (
        <EstadoErro
          mensagem={error instanceof Error ? error.message : "Não foi possível carregar os clientes."}
          aoTentarNovamente={() => void refetch()}
        />
      ) : clientes.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {clientes.map((cliente) => {
            const digitos = cliente.telefone.replace(/\D/g, "");
            return (
              <article
                key={cliente.id}
                className="flex flex-col rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-xl">{cliente.nome}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Cliente desde {dataBR(cliente.created_at)}
                    </p>
                  </div>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
                    <Contact className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 space-y-1.5 text-sm">
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-gold" />
                    <a
                      href={`https://wa.me/55${digitos}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-gold hover:underline"
                    >
                      {formatarTelefone(cliente.telefone)}
                    </a>
                  </p>
                  {cliente.email ? (
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-3.5 w-3.5 text-gold" /> {cliente.email}
                    </p>
                  ) : null}
                </div>
                {cliente.observacoes ? (
                  <p className="mt-3 line-clamp-3 rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                    {cliente.observacoes}
                  </p>
                ) : null}
                <div className="mt-4 flex items-center justify-end gap-2 border-t border-border pt-3">
                  <Button size="sm" variant="outline" onClick={() => abrirEdicao(cliente)}>
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </Button>
                  <BotaoExcluir
                    rotulo={`o cliente ${cliente.nome}`}
                    aoConfirmar={() => void excluir(cliente)}
                  />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EstadoVazio
          titulo="Nenhum cliente encontrado"
          descricao={
            busca
              ? "Tente outro termo de busca."
              : "Os clientes são cadastrados automaticamente ao fazerem reservas. Você também pode cadastrar manualmente."
          }
          icone={<Contact className="h-6 w-6" />}
          acao={
            operacao ? (
              <Button onClick={abrirNovo}>
                <Plus className="h-4 w-4" /> Novo cliente
              </Button>
            ) : undefined
          }
        />
      )}

      <Modal
        aberto={modalAberto}
        aoFechar={() => {
          if (!salvando) setModalAberto(false);
        }}
        titulo={form.id ? "Editar cliente" : "Novo cliente"}
        largura="max-w-xl"
      >
        <form onSubmit={salvar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Nome completo"
              obrigatorio
              value={form.nome}
              onChange={(event) => setForm({ ...form, nome: event.target.value })}
            />
            <Input
              label="Telefone / WhatsApp"
              obrigatorio
              value={form.telefone}
              onChange={(event) => setForm({ ...form, telefone: event.target.value })}
              placeholder="(77) 99999-9999"
            />
            <Input
              label="E-mail (opcional)"
              type="email"
              className="sm:col-span-2"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <Textarea
              label="Observações (opcional)"
              className="min-h-[90px] sm:col-span-2"
              value={form.observacoes}
              onChange={(event) => setForm({ ...form, observacoes: event.target.value })}
              placeholder="Preferências, restrições alimentares, histórico..."
            />
          </div>
          {erroForm ? (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setModalAberto(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button type="submit" carregando={salvando}>
              {form.id ? "Salvar alterações" : "Cadastrar cliente"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
