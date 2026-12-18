import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock,
  Mail,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Search,
  StickyNote,
  Tags,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { supabase } from "@/integrations/supabase/client";
import {
  adicionarEtiquetaCliente,
  carregarCrmAtividades,
  carregarCrmClienteEtiquetas,
  carregarCrmEtiquetas,
  carregarCrmNegocios,
  carregarCrmNotas,
  concluirCrmAtividade,
  excluirCrmNota,
  removerEtiquetaCliente,
  salvarCrmAtividade,
  salvarCrmNota,
  type CrmAtividade,
  type CrmNegocio,
} from "@/lib/crm";
import { carregarClientes, excluirCliente, salvarCliente } from "@/lib/operacao";
import { dataBR, dataHoraBR, formatarTelefone, moedaBRL } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type { Cliente } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/clientes")({
  component: CrmClientesPage,
});

const STATUS_RESERVA_LABEL: Record<string, string> = {
  pendente: "Pendente",
  confirmada: "Confirmada",
  cancelada: "Cancelada",
  concluida: "Concluída",
};
const STATUS_PEDIDO_LABEL: Record<string, string> = {
  novo: "Novo",
  em_preparo: "Em preparo",
  pronto: "Pronto",
  saiu_entrega: "Saiu p/ entrega",
  entregue: "Entregue",
  retirado: "Retirado",
  cancelado: "Cancelado",
};

function formatarDataReserva(data: string): string {
  if (!data) return "—";
  const [ano, mes, dia] = data.split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : data;
}

function CrmClientesPage() {
  useTitulo("CRM — Clientes");
  const qc = useQueryClient();
  const clientesQuery = useQuery({ queryKey: ["crm", "clientes"], queryFn: carregarClientes });
  const etiquetasQuery = useQuery({ queryKey: ["crm", "etiquetas"], queryFn: carregarCrmEtiquetas });
  const vinculosQuery = useQuery({
    queryKey: ["crm", "cliente-etiquetas"],
    queryFn: carregarCrmClienteEtiquetas,
  });
  const negociosQuery = useQuery({ queryKey: ["crm", "negocios"], queryFn: carregarCrmNegocios });
  const atividadesQuery = useQuery({
    queryKey: ["crm", "atividades"],
    queryFn: carregarCrmAtividades,
  });

  const clientes = useMemo(() => clientesQuery.data ?? [], [clientesQuery.data]);
  const etiquetas = etiquetasQuery.data ?? [];
  const vinculos = useMemo(() => vinculosQuery.data ?? [], [vinculosQuery.data]);
  const negocios = negociosQuery.data ?? [];
  const atividades = atividadesQuery.data ?? [];

  const [busca, setBusca] = useState("");
  const [filtroEtiqueta, setFiltroEtiqueta] = useState("");
  const [detalhe, setDetalhe] = useState<Cliente | null>(null);
  const [modalNovo, setModalNovo] = useState(false);

  const tagsPorCliente = useMemo(() => {
    const mapa = new Map<string, { id: string; nome: string; cor: string }[]>();
    for (const vinculo of vinculos) {
      if (!vinculo.etiqueta) continue;
      const lista = mapa.get(vinculo.cliente_id) ?? [];
      lista.push(vinculo.etiqueta);
      mapa.set(vinculo.cliente_id, lista);
    }
    return mapa;
  }, [vinculos]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return clientes.filter((cliente) => {
      if (filtroEtiqueta) {
        const tags = tagsPorCliente.get(cliente.id) ?? [];
        if (!tags.some((tag) => tag.id === filtroEtiqueta)) return false;
      }
      if (!termo) return true;
      return [cliente.nome, cliente.telefone, cliente.email ?? "", cliente.observacoes ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(termo);
    });
  }, [clientes, busca, filtroEtiqueta, tagsPorCliente]);

  const carregando = clientesQuery.isLoading || etiquetasQuery.isLoading;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">CRM · Relacionamento</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Clientes 360º</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Visão completa de cada cliente: dados de contato, etiquetas, notas, negócios, tarefas,
            reservas e pedidos em um só lugar.
          </p>
        </div>
        <Button onClick={() => setModalNovo(true)}>
          <Plus className="h-4 w-4" /> Novo cliente
        </Button>
      </header>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-xl">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar por nome, telefone, e-mail ou observação..."
            className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </div>
        <Select
          value={filtroEtiqueta}
          onChange={(event) => setFiltroEtiqueta(event.target.value)}
          className="min-w-[180px]"
        >
          <option value="">Todas as etiquetas</option>
          {etiquetas.map((etiqueta) => (
            <option key={etiqueta.id} value={etiqueta.id}>
              {etiqueta.nome}
            </option>
          ))}
        </Select>
      </div>

      {carregando ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : clientesQuery.error ? (
        <EstadoErro
          mensagem={
            clientesQuery.error instanceof Error
              ? clientesQuery.error.message
              : "Não foi possível carregar os clientes."
          }
          aoTentarNovamente={() => void clientesQuery.refetch()}
        />
      ) : filtrados.length ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[1.5fr_1fr_1fr_0.8fr_0.7fr_auto] gap-3 border-b border-border px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground lg:grid">
            <span>Cliente</span>
            <span>Contato</span>
            <span>Etiquetas</span>
            <span>Negócios</span>
            <span>Em aberto</span>
            <span />
          </div>
          <div className="divide-y divide-border">
            {filtrados.map((cliente) => {
              const tags = tagsPorCliente.get(cliente.id) ?? [];
              const doCliente = negocios.filter((n) => n.cliente_id === cliente.id);
              const abertos = doCliente.filter((n) => n.etapa?.tipo === "aberto");
              const abertoValor = abertos.reduce((soma, n) => soma + n.valor, 0);
              return (
                <button
                  key={cliente.id}
                  type="button"
                  onClick={() => setDetalhe(cliente)}
                  className="grid w-full gap-2 px-4 py-3.5 text-left transition hover:bg-white/[0.03] lg:grid-cols-[1.5fr_1fr_1fr_0.8fr_0.7fr_auto] lg:items-center lg:gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                      {cliente.nome.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{cliente.nome}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        Cliente desde {dataBR(cliente.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3 text-gold" /> {formatarTelefone(cliente.telefone)}
                    </p>
                    {cliente.email ? (
                      <p className="mt-0.5 flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 text-gold" /> {cliente.email}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.length ? (
                      tags.map((tag) => (
                        <span
                          key={tag.id}
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: `${tag.cor}22`, color: tag.cor }}
                        >
                          {tag.nome}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Sem etiquetas</span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <strong className="text-foreground">{doCliente.length}</strong> negócio(s)
                  </div>
                  <div className="text-sm font-semibold tabular-nums text-gold">
                    {moedaBRL(abertoValor)}
                  </div>
                  <span className="hidden justify-self-end rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground lg:inline-flex">
                    Abrir
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <EstadoVazio
          titulo="Nenhum cliente encontrado"
          descricao="Ajuste a busca/filtro ou cadastre um novo cliente."
          icone={<Users className="h-6 w-6" />}
          acao={
            <Button onClick={() => setModalNovo(true)}>
              <Plus className="h-4 w-4" /> Novo cliente
            </Button>
          }
        />
      )}

      <ModalNovoCliente
        aberto={modalNovo}
        aoFechar={() => setModalNovo(false)}
        aoSalvar={async () => {
          await qc.invalidateQueries({ queryKey: ["crm"] });
          setModalNovo(false);
        }}
      />

      {detalhe ? (
        <DetalheCliente
          cliente={detalhe}
          etiquetas={etiquetas}
          tagsCliente={tagsPorCliente.get(detalhe.id) ?? []}
          atividades={atividades.filter((a) => a.cliente_id === detalhe.id)}
          aoFechar={() => setDetalhe(null)}
          aoAtualizarCliente={(atualizado) => setDetalhe(atualizado)}
        />
      ) : null}
    </div>
  );
}

function ModalNovoCliente({
  aberto,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
}) {
  const [form, setForm] = useState({ nome: "", telefone: "", email: "", observacoes: "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    if (form.nome.trim().length < 2) return setErro("Informe o nome do cliente.");
    if (form.telefone.replace(/\D/g, "").length < 8) {
      return setErro("Informe um telefone válido com DDD.");
    }
    setSalvando(true);
    try {
      await salvarCliente({
        nome: form.nome,
        telefone: form.telefone,
        email: form.email,
        observacoes: form.observacoes,
      });
      toast.success("Cliente cadastrado.");
      setForm({ nome: "", telefone: "", email: "", observacoes: "" });
      await aoSalvar();
    } catch (erroSalvar) {
      setErro(erroSalvar instanceof Error ? erroSalvar.message : "Não foi possível salvar o cliente.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo="Novo cliente" largura="max-w-xl">
      <form onSubmit={salvar} className="space-y-4">
        <Input
          label="Nome completo"
          obrigatorio
          value={form.nome}
          onChange={(event) => setForm({ ...form, nome: event.target.value })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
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
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </div>
        <Textarea
          label="Observações"
          value={form.observacoes}
          onChange={(event) => setForm({ ...form, observacoes: event.target.value })}
          placeholder="Preferências, restrições, histórico..."
        />
        {erro ? <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erro}</p> : null}
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" carregando={salvando}>
            Cadastrar cliente
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DetalheCliente({
  cliente,
  etiquetas,
  tagsCliente,
  atividades,
  aoFechar,
  aoAtualizarCliente,
}: {
  cliente: Cliente;
  etiquetas: { id: string; nome: string; cor: string }[];
  tagsCliente: { id: string; nome: string; cor: string }[];
  atividades: CrmAtividade[];
  aoFechar: () => void;
  aoAtualizarCliente: (cliente: Cliente) => void;
}) {
  const qc = useQueryClient();
  const [aba, setAba] = useState<"notas" | "negocios" | "tarefas" | "historico">("notas");
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({
    nome: cliente.nome,
    telefone: cliente.telefone,
    email: cliente.email ?? "",
    observacoes: cliente.observacoes ?? "",
  });
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [notaTexto, setNotaTexto] = useState("");
  const [salvandoNota, setSalvandoNota] = useState(false);
  const [novaTarefa, setNovaTarefa] = useState({ titulo: "", tipo: "tarefa", data_hora: "" });
  const [salvandoTarefa, setSalvandoTarefa] = useState(false);
  const [novaEtiqueta, setNovaEtiqueta] = useState("");

  const notasQuery = useQuery({
    queryKey: ["crm", "notas", "cliente", cliente.id],
    queryFn: () => carregarCrmNotas({ clienteId: cliente.id }),
  });
  const negociosQuery = useQuery({ queryKey: ["crm", "negocios"], queryFn: carregarCrmNegocios });
  const historicoQuery = useQuery({
    queryKey: ["crm", "cliente-historico", cliente.id, cliente.telefone],
    queryFn: async () => {
      const tel = cliente.telefone.replace(/\D/g, "");
      const [reservas, pedidos] = await Promise.all([
        supabase
          .from("deliave_reservas")
          .select("id, codigo, data, hora, pessoas, status, mesa_id")
          .eq("cliente_telefone", tel)
          .order("data", { ascending: false })
          .limit(20),
        supabase
          .from("deliave_pedidos")
          .select("id, numero, total, status, modalidade, cliente_telefone, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
      const sufixo = tel.slice(-8);
      return {
        reservas: (reservas.data ?? []) as {
          id: string;
          codigo: string;
          data: string;
          hora: string;
          pessoas: number;
          status: string;
        }[],
        pedidos: ((pedidos.data ?? []) as {
          id: string;
          numero: number;
          total: number;
          status: string;
          modalidade: string;
          cliente_telefone: string;
          created_at: string;
        }[])
          .filter((pedido) => {
            const digitos = String(pedido.cliente_telefone ?? "").replace(/\D/g, "");
            return digitos === tel || (sufixo.length >= 8 && digitos.endsWith(sufixo));
          })
          .slice(0, 15),
      };
    },
  });

  const notas = notasQuery.data ?? [];
  const negociosCliente = (negociosQuery.data ?? []).filter((n) => n.cliente_id === cliente.id);
  const disponiveis = etiquetas.filter((tag) => !tagsCliente.some((t) => t.id === tag.id));

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: ["crm"] });
  };

  const salvarDados = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.nome.trim().length < 2) return toast.error("Informe o nome do cliente.");
    setSalvandoDados(true);
    try {
      const atualizado = await salvarCliente({
        id: cliente.id,
        nome: form.nome,
        telefone: form.telefone,
        email: form.email,
        observacoes: form.observacoes,
      });
      toast.success("Dados atualizados.");
      setEditando(false);
      aoAtualizarCliente(atualizado);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar.");
    } finally {
      setSalvandoDados(false);
    }
  };

  const adicionarNota = async () => {
    if (notaTexto.trim().length < 1) return;
    setSalvandoNota(true);
    try {
      await salvarCrmNota({ clienteId: cliente.id, conteudo: notaTexto });
      setNotaTexto("");
      toast.success("Nota registrada.");
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a nota.");
    } finally {
      setSalvandoNota(false);
    }
  };

  const removerNota = async (id: string) => {
    try {
      await excluirCrmNota(id);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir a nota.");
    }
  };

  const adicionarTag = async () => {
    if (!novaEtiqueta) return;
    try {
      await adicionarEtiquetaCliente(cliente.id, novaEtiqueta);
      setNovaEtiqueta("");
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível adicionar a etiqueta.");
    }
  };

  const removerTag = async (etiquetaId: string) => {
    try {
      await removerEtiquetaCliente(cliente.id, etiquetaId);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível remover a etiqueta.");
    }
  };

  const criarTarefa = async (event: React.FormEvent) => {
    event.preventDefault();
    if (novaTarefa.titulo.trim().length < 2) return toast.error("Informe o título da tarefa.");
    setSalvandoTarefa(true);
    try {
      await salvarCrmAtividade({
        titulo: novaTarefa.titulo,
        tipo: novaTarefa.tipo,
        cliente_id: cliente.id,
        data_hora: novaTarefa.data_hora ? new Date(novaTarefa.data_hora).toISOString() : null,
      });
      setNovaTarefa({ titulo: "", tipo: "tarefa", data_hora: "" });
      toast.success("Tarefa criada.");
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível criar a tarefa.");
    } finally {
      setSalvandoTarefa(false);
    }
  };

  const concluir = async (id: string, concluida: boolean) => {
    try {
      await concluirCrmAtividade(id, concluida);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar a tarefa.");
    }
  };

  const excluirCadastro = async () => {
    if (!window.confirm(`Excluir o cliente ${cliente.nome}? Negócios e notas vinculadas podem ser afetados.`)) {
      return;
    }
    try {
      await excluirCliente(cliente.id);
      toast.success("Cliente excluído.");
      await invalidar();
      aoFechar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir o cliente.");
    }
  };

  const abas: { id: typeof aba; rotulo: string; qtd?: number }[] = [
    { id: "notas", rotulo: "Notas", qtd: notas.length },
    { id: "negocios", rotulo: "Negócios", qtd: negociosCliente.length },
    { id: "tarefas", rotulo: "Tarefas", qtd: atividades.length },
    {
      id: "historico",
      rotulo: "Reservas & pedidos",
      qtd: (historicoQuery.data?.reservas.length ?? 0) + (historicoQuery.data?.pedidos.length ?? 0),
    },
  ];

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={cliente.nome}
      descricao={`Cliente desde ${dataBR(cliente.created_at)}`}
      largura="max-w-4xl"
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-border bg-background/35 p-4">
          {editando ? (
            <form onSubmit={salvarDados} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Nome"
                  obrigatorio
                  value={form.nome}
                  onChange={(event) => setForm({ ...form, nome: event.target.value })}
                />
                <Input
                  label="Telefone"
                  obrigatorio
                  value={form.telefone}
                  onChange={(event) => setForm({ ...form, telefone: event.target.value })}
                />
                <Input
                  label="E-mail"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
                <Input
                  label="Observações"
                  value={form.observacoes}
                  onChange={(event) => setForm({ ...form, observacoes: event.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditando(false)}>
                  Cancelar
                </Button>
                <Button type="submit" carregando={salvandoDados}>
                  Salvar dados
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-gold" /> {formatarTelefone(cliente.telefone)}
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 text-gold" /> {cliente.email || "Sem e-mail"}
                </p>
                {cliente.observacoes ? (
                  <p className="text-xs text-muted-foreground sm:col-span-2">{cliente.observacoes}</p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditando(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger hover:bg-danger/10"
                  onClick={() => void excluirCadastro()}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Excluir
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tags className="h-4 w-4 text-gold" />
          {tagsCliente.map((tag) => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
              style={{ backgroundColor: `${tag.cor}22`, color: tag.cor }}
            >
              {tag.nome}
              <button type="button" onClick={() => void removerTag(tag.id)} aria-label={`Remover ${tag.nome}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {!tagsCliente.length ? (
            <span className="text-xs text-muted-foreground">Nenhuma etiqueta</span>
          ) : null}
          {disponiveis.length ? (
            <span className="ml-auto flex items-center gap-2">
              <select
                value={novaEtiqueta}
                onChange={(event) => setNovaEtiqueta(event.target.value)}
                className="h-8 rounded-lg border border-input bg-card px-2 text-xs"
              >
                <option value="">Adicionar etiqueta...</option>
                {disponiveis.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.nome}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" variant="outline" onClick={() => void adicionarTag()} disabled={!novaEtiqueta}>
                Adicionar
              </Button>
            </span>
          ) : null}
        </div>

        <div className="hide-scrollbar flex gap-2 overflow-x-auto border-b border-border pb-2">
          {abas.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAba(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
                aba === item.id
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {item.rotulo}
              {typeof item.qtd === "number" ? (
                <span className="rounded-full bg-secondary/60 px-1.5 text-[10px]">{item.qtd}</span>
              ) : null}
            </button>
          ))}
        </div>

        {aba === "notas" ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Textarea
                value={notaTexto}
                onChange={(event) => setNotaTexto(event.target.value)}
                placeholder="Escreva uma nota sobre o cliente (preferências, conversas, acordos...)"
                className="min-h-[70px] flex-1"
              />
              <Button type="button" onClick={() => void adicionarNota()} carregando={salvandoNota} className="sm:self-end">
                <StickyNote className="h-4 w-4" /> Adicionar nota
              </Button>
            </div>
            <div className="space-y-2">
              {notasQuery.isLoading ? <Skeleton className="h-16 rounded-xl" /> : null}
              {notas.map((nota) => (
                <div key={nota.id} className="rounded-xl border border-border bg-background/35 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="whitespace-pre-wrap break-words text-sm">{nota.conteudo}</p>
                    <button
                      type="button"
                      onClick={() => void removerNota(nota.id)}
                      aria-label="Excluir nota"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                    <Clock className="h-3 w-3" /> {dataHoraBR(nota.created_at)}
                  </p>
                </div>
              ))}
              {!notasQuery.isLoading && !notas.length ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                  Nenhuma nota ainda. Registre o primeiro contato ou preferência deste cliente.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {aba === "negocios" ? (
          <div className="space-y-2">
            {negociosCliente.length ? (
              negociosCliente.map((negocio: CrmNegocio) => (
                <div
                  key={negocio.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/35 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{negocio.titulo}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Atualizado {dataHoraBR(negocio.updated_at)}
                      {negocio.proxima_acao_em ? ` • próxima ação ${dataHoraBR(negocio.proxima_acao_em)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-gold">{moedaBRL(negocio.valor)}</span>
                    <span
                      className="rounded-full px-2.5 py-1 text-[10px]"
                      style={{
                        backgroundColor: `${negocio.etapa?.cor ?? "#B18A4A"}22`,
                        color: negocio.etapa?.cor ?? "#B18A4A",
                      }}
                    >
                      {negocio.etapa?.nome ?? "Etapa"}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                Nenhum negócio vinculado a este cliente. Crie um em Negócios & funil.
              </p>
            )}
          </div>
        ) : null}

        {aba === "tarefas" ? (
          <div className="space-y-3">
            <form onSubmit={criarTarefa} className="grid gap-3 rounded-xl border border-border bg-background/35 p-3 sm:grid-cols-[1.4fr_0.7fr_1fr_auto]">
              <Input
                label="Nova tarefa"
                value={novaTarefa.titulo}
                onChange={(event) => setNovaTarefa({ ...novaTarefa, titulo: event.target.value })}
                placeholder="Ex.: Confirmar reserva de sábado"
              />
              <Select
                label="Tipo"
                value={novaTarefa.tipo}
                onChange={(event) => setNovaTarefa({ ...novaTarefa, tipo: event.target.value })}
              >
                <option value="tarefa">Tarefa</option>
                <option value="ligacao">Ligação</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">E-mail</option>
                <option value="reuniao">Reunião</option>
                <option value="visita">Visita</option>
              </Select>
              <Input
                label="Data e hora"
                type="datetime-local"
                value={novaTarefa.data_hora}
                onChange={(event) => setNovaTarefa({ ...novaTarefa, data_hora: event.target.value })}
              />
              <Button type="submit" carregando={salvandoTarefa} className="self-end">
                <Plus className="h-4 w-4" /> Criar
              </Button>
            </form>
            <div className="space-y-2">
              {atividades.map((atividade) => (
                <div
                  key={atividade.id}
                  className="flex items-start gap-3 rounded-xl border border-border bg-background/35 px-3 py-2.5"
                >
                  <input
                    type="checkbox"
                    checked={atividade.concluida}
                    onChange={(event) => void concluir(atividade.id, event.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#B18A4A]"
                  />
                  <div className="min-w-0">
                    <p className={cn("text-sm font-medium", atividade.concluida && "text-muted-foreground line-through")}>
                      {atividade.titulo}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {atividade.tipo}
                      {atividade.data_hora ? ` • ${dataHoraBR(atividade.data_hora)}` : ""}
                    </p>
                    {atividade.descricao ? (
                      <p className="mt-1 text-xs text-muted-foreground">{atividade.descricao}</p>
                    ) : null}
                  </div>
                </div>
              ))}
              {!atividades.length ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                  Nenhuma tarefa para este cliente.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {aba === "historico" ? (
          <div className="space-y-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays className="h-4 w-4 text-gold" /> Reservas
              </p>
              <div className="mt-2 space-y-2">
                {historicoQuery.isLoading ? <Skeleton className="h-12 rounded-xl" /> : null}
                {(historicoQuery.data?.reservas ?? []).map((reserva) => (
                  <div
                    key={reserva.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/35 px-3 py-2 text-sm"
                  >
                    <span className="font-mono text-xs text-gold">{reserva.codigo}</span>
                    <span>
                      {formatarDataReserva(reserva.data)} às {String(reserva.hora).slice(0, 5)} •{" "}
                      {reserva.pessoas} pessoa(s)
                    </span>
                    <Badge cor={reserva.status === "confirmada" ? "success" : reserva.status === "cancelada" ? "danger" : "accent"}>
                      {STATUS_RESERVA_LABEL[reserva.status] ?? reserva.status}
                    </Badge>
                  </div>
                ))}
                {!historicoQuery.isLoading && !(historicoQuery.data?.reservas ?? []).length ? (
                  <p className="rounded-xl border border-dashed border-border px-4 py-4 text-center text-xs text-muted-foreground">
                    Nenhuma reserva encontrada para este telefone.
                  </p>
                ) : null}
              </div>
            </div>
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold">
                <ReceiptText className="h-4 w-4 text-gold" /> Pedidos
              </p>
              <div className="mt-2 space-y-2">
                {(historicoQuery.data?.pedidos ?? []).map((pedido) => (
                  <div
                    key={pedido.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/35 px-3 py-2 text-sm"
                  >
                    <span className="font-medium">#{pedido.numero}</span>
                    <span className="text-xs text-muted-foreground">
                      {dataHoraBR(pedido.created_at)} • {pedido.modalidade === "mesa" ? "Mesa" : pedido.modalidade === "delivery" ? "Entrega" : "Retirada"}
                    </span>
                    <span className="font-semibold text-gold">{moedaBRL(pedido.total)}</span>
                    <Badge cor={pedido.status === "cancelado" ? "danger" : ["entregue", "retirado"].includes(pedido.status) ? "success" : "accent"}>
                      {STATUS_PEDIDO_LABEL[pedido.status] ?? pedido.status}
                    </Badge>
                  </div>
                ))}
                {!historicoQuery.isLoading && !(historicoQuery.data?.pedidos ?? []).length ? (
                  <p className="rounded-xl border border-dashed border-border px-4 py-4 text-center text-xs text-muted-foreground">
                    Nenhum pedido encontrado para este telefone.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
