import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Clock,
  Handshake,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  carregarCrmEtapas,
  carregarCrmNegocios,
  carregarCrmNotas,
  excluirCrmNegocio,
  excluirCrmNota,
  moverCrmNegocio,
  salvarCrmNegocio,
  salvarCrmNota,
  type CrmEtapa,
  type CrmNegocio,
} from "@/lib/crm";
import { carregarClientes } from "@/lib/operacao";
import { dataHoraBR, moedaBRL, tempoRelativo } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/negocios")({
  component: CrmNegociosPage,
});

const ORIGENS = [
  { valor: "site", rotulo: "Site" },
  { valor: "reserva", rotulo: "Reserva" },
  { valor: "whatsapp", rotulo: "WhatsApp" },
  { valor: "indicacao", rotulo: "Indicação" },
  { valor: "presencial", rotulo: "Presencial" },
  { valor: "outro", rotulo: "Outro" },
];
const ORIGEM_LABEL: Record<string, string> = Object.fromEntries(
  ORIGENS.map((o) => [o.valor, o.rotulo]),
);

function isoParaInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function inputParaIso(valor: string): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

type FormNegocio = {
  id?: string;
  titulo: string;
  etapa_id: string;
  cliente_id: string;
  contato_nome: string;
  contato_telefone: string;
  contato_email: string;
  valor: string;
  probabilidade: string;
  origem: string;
  proxima_acao_em: string;
  observacoes: string;
};

function CrmNegociosPage() {
  useTitulo("CRM — Negócios");
  const qc = useQueryClient();
  const negociosQuery = useQuery({
    queryKey: ["crm", "negocios"],
    queryFn: carregarCrmNegocios,
  });
  const etapasQuery = useQuery({
    queryKey: ["crm", "etapas"],
    queryFn: carregarCrmEtapas,
  });
  const clientesQuery = useQuery({
    queryKey: ["crm", "clientes-lista"],
    queryFn: carregarClientes,
  });

  const [busca, setBusca] = useState("");
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState<FormNegocio | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [colunaSobre, setColunaSobre] = useState<string | null>(null);

  const etapas = useMemo(
    () => (etapasQuery.data ?? []).filter((etapa) => etapa.ativo),
    [etapasQuery.data],
  );
  const negocios = useMemo(() => negociosQuery.data ?? [], [negociosQuery.data]);
  const clientes = clientesQuery.data ?? [];

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return negocios;
    return negocios.filter((negocio) =>
      [
        negocio.titulo,
        negocio.contato_nome ?? "",
        negocio.contato_telefone ?? "",
        negocio.contato_email ?? "",
        negocio.cliente?.nome ?? "",
        ORIGEM_LABEL[negocio.origem] ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(termo),
    );
  }, [negocios, busca]);

  const porEtapa = useMemo(
    () =>
      etapas.map((etapa) => ({
        etapa,
        itens: filtrados.filter((negocio) => negocio.etapa_id === etapa.id),
      })),
    [etapas, filtrados],
  );
  const totalAberto = negocios
    .filter((n) => n.etapa?.tipo === "aberto")
    .reduce((soma, n) => soma + n.valor, 0);

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: ["crm"] });
  };

  const abrirNovo = () => {
    setForm({
      titulo: "",
      etapa_id: etapas[0]?.id ?? "",
      cliente_id: "",
      contato_nome: "",
      contato_telefone: "",
      contato_email: "",
      valor: "",
      probabilidade: "30",
      origem: "outro",
      proxima_acao_em: "",
      observacoes: "",
    });
    setErroForm(null);
    setModalAberto(true);
  };

  const abrirEdicao = (negocio: CrmNegocio) => {
    setForm({
      id: negocio.id,
      titulo: negocio.titulo,
      etapa_id: negocio.etapa_id,
      cliente_id: negocio.cliente_id ?? "",
      contato_nome: negocio.contato_nome ?? "",
      contato_telefone: negocio.contato_telefone ?? "",
      contato_email: negocio.contato_email ?? "",
      valor: String(negocio.valor || ""),
      probabilidade: String(negocio.probabilidade ?? 0),
      origem: negocio.origem || "outro",
      proxima_acao_em: isoParaInput(negocio.proxima_acao_em),
      observacoes: negocio.observacoes ?? "",
    });
    setErroForm(null);
    setModalAberto(true);
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setErroForm(null);
    if (form.titulo.trim().length < 2) return setErroForm("Informe o título do negócio.");
    if (!form.etapa_id) return setErroForm("Escolha uma etapa do funil.");
    setSalvando(true);
    try {
      const cliente = clientes.find((c) => c.id === form.cliente_id);
      await salvarCrmNegocio({
        id: form.id,
        titulo: form.titulo,
        etapa_id: form.etapa_id,
        cliente_id: form.cliente_id || null,
        contato_nome: form.contato_nome || cliente?.nome || null,
        contato_telefone: form.contato_telefone || cliente?.telefone || null,
        contato_email: form.contato_email || cliente?.email || null,
        valor: Math.max(0, Number(form.valor) || 0),
        probabilidade: Math.min(100, Math.max(0, Number(form.probabilidade) || 0)),
        origem: form.origem,
        proxima_acao_em: inputParaIso(form.proxima_acao_em),
        observacoes: form.observacoes,
      });
      toast.success(form.id ? "Negócio atualizado." : "Negócio criado no funil.");
      setModalAberto(false);
      setForm(null);
      await invalidar();
    } catch (erro) {
      setErroForm(erro instanceof Error ? erro.message : "Não foi possível salvar o negócio.");
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async () => {
    if (!form?.id) return;
    if (!window.confirm(`Excluir o negócio "${form.titulo}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    setSalvando(true);
    try {
      await excluirCrmNegocio(form.id);
      toast.success("Negócio excluído.");
      setModalAberto(false);
      setForm(null);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir o negócio.");
    } finally {
      setSalvando(false);
    }
  };

  const mover = async (negocio: CrmNegocio, etapaId: string) => {
    if (negocio.etapa_id === etapaId) return;
    try {
      await moverCrmNegocio(negocio.id, etapaId);
      const etapa = etapas.find((e) => e.id === etapaId);
      toast.success(`"${negocio.titulo}" movido para ${etapa?.nome ?? "nova etapa"}.`);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível mover o negócio.");
    }
  };

  const carregando = negociosQuery.isLoading || etapasQuery.isLoading;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">CRM · Pipeline</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Negócios & funil</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Arraste os cartões entre as etapas ou use o seletor do cartão. Acompanhe valores,
            probabilidade e próximas ações de cada oportunidade.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-medium text-gold">
            Pipeline aberto: {moedaBRL(totalAberto)}
          </span>
          <Button onClick={abrirNovo} disabled={!etapas.length}>
            <Plus className="h-4 w-4" /> Novo negócio
          </Button>
        </div>
      </header>

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          placeholder="Buscar por título, contato, cliente ou origem..."
          className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        />
      </div>

      {carregando ? (
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : negociosQuery.error || etapasQuery.error ? (
        <EstadoErro
          mensagem={
            negociosQuery.error instanceof Error
              ? negociosQuery.error.message
              : etapasQuery.error instanceof Error
                ? etapasQuery.error.message
                : "Não foi possível carregar o funil."
          }
          aoTentarNovamente={() => {
            void negociosQuery.refetch();
            void etapasQuery.refetch();
          }}
        />
      ) : !etapas.length ? (
        <EstadoVazio
          titulo="Nenhuma etapa ativa no funil"
          descricao="Ative ou crie etapas em CRM > Configurações para montar seu funil."
          icone={<Handshake className="h-6 w-6" />}
        />
      ) : (
        <div className="hide-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
          {porEtapa.map(({ etapa, itens }) => {
            const total = itens.reduce((soma, n) => soma + n.valor, 0);
            const sobre = colunaSobre === etapa.id;
            return (
              <section
                key={etapa.id}
                onDragOver={(event) => {
                  event.preventDefault();
                  setColunaSobre(etapa.id);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                    setColunaSobre((atual) => (atual === etapa.id ? null : atual));
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData("text/plain") || arrastando;
                  setColunaSobre(null);
                  setArrastando(null);
                  const negocio = negocios.find((n) => n.id === id);
                  if (negocio) void mover(negocio, etapa.id);
                }}
                className={cn(
                  "w-[300px] shrink-0 snap-start rounded-2xl border bg-card/80 p-3 transition sm:w-[310px]",
                  sobre ? "border-primary/60 bg-primary/[0.05]" : "border-border",
                )}
              >
                <header className="flex items-start justify-between gap-2 px-1 pb-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: etapa.cor }}
                      />
                      <span className="truncate">{etapa.nome}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {itens.length} negócio(s) • {moedaBRL(total)}
                    </p>
                  </div>
                  <span
                    className="grid h-7 min-w-7 place-items-center rounded-full px-2 text-xs font-semibold tabular-nums"
                    style={{ backgroundColor: `${etapa.cor}22`, color: etapa.cor }}
                  >
                    {itens.length}
                  </span>
                </header>

                <div className="space-y-2.5">
                  {itens.map((negocio) => {
                    const atrasada =
                      negocio.proxima_acao_em &&
                      new Date(negocio.proxima_acao_em).getTime() < Date.now() &&
                      etapa.tipo === "aberto";
                    return (
                      <article
                        key={negocio.id}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", negocio.id);
                          event.dataTransfer.effectAllowed = "move";
                          setArrastando(negocio.id);
                        }}
                        onDragEnd={() => {
                          setArrastando(null);
                          setColunaSobre(null);
                        }}
                        className={cn(
                          "cursor-grab rounded-xl border border-border bg-background/55 p-3 shadow-[0_14px_35px_-28px_rgba(0,0,0,0.9)] transition hover:border-primary/45 active:cursor-grabbing",
                          arrastando === negocio.id && "opacity-50",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => abrirEdicao(negocio)}
                            className="min-w-0 text-left"
                          >
                            <p className="line-clamp-2 text-sm font-semibold leading-tight hover:text-gold">
                              {negocio.titulo}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirEdicao(negocio)}
                            aria-label={`Editar ${negocio.titulo}`}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <User className="h-3.5 w-3.5 shrink-0 text-gold" />
                          <span className="truncate">
                            {negocio.cliente?.nome || negocio.contato_nome || "Sem contato"}
                          </span>
                        </p>
                        {(negocio.cliente?.telefone || negocio.contato_telefone) ? (
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">
                            {negocio.contato_telefone || negocio.cliente?.telefone}
                          </p>
                        ) : null}

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-base font-semibold tabular-nums text-gold">
                            {moedaBRL(negocio.valor)}
                          </span>
                          <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                            {negocio.probabilidade}% • {ORIGEM_LABEL[negocio.origem] ?? negocio.origem}
                          </span>
                        </div>

                        {negocio.proxima_acao_em ? (
                          <p
                            className={cn(
                              "mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px]",
                              atrasada
                                ? "border-danger/35 bg-danger/10 text-danger"
                                : "border-border bg-secondary/30 text-muted-foreground",
                            )}
                          >
                            <CalendarClock className="h-3 w-3" />
                            {dataHoraBR(negocio.proxima_acao_em)} ({tempoRelativo(negocio.proxima_acao_em)})
                          </p>
                        ) : null}

                        <select
                          value={negocio.etapa_id}
                          onChange={(event) => void mover(negocio, event.target.value)}
                          aria-label={`Mover ${negocio.titulo} de etapa`}
                          className="mt-3 h-8 w-full rounded-lg border border-input bg-card px-2 text-[11px] text-muted-foreground focus:border-primary focus:outline-none"
                        >
                          {etapas.map((opcao: CrmEtapa) => (
                            <option key={opcao.id} value={opcao.id}>
                              {opcao.nome}
                            </option>
                          ))}
                        </select>
                      </article>
                    );
                  })}
                  {!itens.length ? (
                    <div className="rounded-xl border border-dashed border-border px-3 py-8 text-center text-xs text-muted-foreground">
                      Nenhum negócio nesta etapa.
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        aberto={modalAberto && Boolean(form)}
        aoFechar={() => {
          if (!salvando) {
            setModalAberto(false);
            setForm(null);
          }
        }}
        titulo={form?.id ? "Editar negócio" : "Novo negócio"}
        descricao="Registre a oportunidade, vincule um cliente e defina a próxima ação."
        largura="max-w-2xl"
      >
        {form ? (
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Título do negócio"
                obrigatorio
                value={form.titulo}
                onChange={(event) => setForm({ ...form, titulo: event.target.value })}
                placeholder="Ex.: Jantar de aniversário 12 pessoas"
              />
              <Select
                label="Etapa do funil"
                obrigatorio
                value={form.etapa_id}
                onChange={(event) => setForm({ ...form, etapa_id: event.target.value })}
              >
                {etapas.map((etapa) => (
                  <option key={etapa.id} value={etapa.id}>
                    {etapa.nome}
                  </option>
                ))}
              </Select>
              <Select
                label="Cliente cadastrado (opcional)"
                value={form.cliente_id}
                onChange={(event) => setForm({ ...form, cliente_id: event.target.value })}
                className="sm:col-span-2"
              >
                <option value="">Sem vínculo — usar contato abaixo</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nome} • {cliente.telefone}
                  </option>
                ))}
              </Select>
              <Input
                label="Nome do contato"
                value={form.contato_nome}
                onChange={(event) => setForm({ ...form, contato_nome: event.target.value })}
                placeholder="Se não houver cliente cadastrado"
              />
              <Input
                label="Telefone do contato"
                value={form.contato_telefone}
                onChange={(event) => setForm({ ...form, contato_telefone: event.target.value })}
                placeholder="(77) 99999-9999"
              />
              <Input
                label="E-mail do contato"
                type="email"
                value={form.contato_email}
                onChange={(event) => setForm({ ...form, contato_email: event.target.value })}
              />
              <Select
                label="Origem"
                value={form.origem}
                onChange={(event) => setForm({ ...form, origem: event.target.value })}
              >
                {ORIGENS.map((origem) => (
                  <option key={origem.valor} value={origem.valor}>
                    {origem.rotulo}
                  </option>
                ))}
              </Select>
              <Input
                label="Valor estimado (R$)"
                type="number"
                min={0}
                step="0.01"
                value={form.valor}
                onChange={(event) => setForm({ ...form, valor: event.target.value })}
              />
              <Input
                label="Probabilidade (%)"
                type="number"
                min={0}
                max={100}
                value={form.probabilidade}
                onChange={(event) => setForm({ ...form, probabilidade: event.target.value })}
              />
              <Input
                label="Próxima ação"
                type="datetime-local"
                value={form.proxima_acao_em}
                onChange={(event) => setForm({ ...form, proxima_acao_em: event.target.value })}
                className="sm:col-span-2"
                hint="Usado para lembrar o follow-up no painel e nas tarefas."
              />
              <Textarea
                label="Observações"
                className="min-h-[80px] sm:col-span-2"
                value={form.observacoes}
                onChange={(event) => setForm({ ...form, observacoes: event.target.value })}
                placeholder="Detalhes do pedido, preferências, condições..."
              />
            </div>
            {erroForm ? (
              <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              {form.id ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-danger hover:bg-danger/10"
                  onClick={() => void excluir()}
                  disabled={salvando}
                >
                  <Trash2 className="h-4 w-4" /> Excluir negócio
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setModalAberto(false);
                    setForm(null);
                  }}
                  disabled={salvando}
                >
                  Cancelar
                </Button>
                <Button type="submit" carregando={salvando}>
                  {form.id ? "Salvar alterações" : "Criar negócio"}
                </Button>
              </div>
            </div>
          </form>
        ) : null}
        {form?.id && modalAberto ? <NotasNegocio negocioId={form.id} /> : null}
      </Modal>
    </div>
  );
}

function NotasNegocio({ negocioId }: { negocioId: string }) {
  const qc = useQueryClient();
  const notasQuery = useQuery({
    queryKey: ["crm", "notas", "negocio", negocioId],
    queryFn: () => carregarCrmNotas({ negocioId }),
  });
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const notas = notasQuery.data ?? [];

  const adicionar = async () => {
    if (texto.trim().length < 1) return;
    setSalvando(true);
    try {
      await salvarCrmNota({ negocioId, conteudo: texto });
      setTexto("");
      toast.success("Nota adicionada ao negócio.");
      await qc.invalidateQueries({ queryKey: ["crm"] });
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a nota.");
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (id: string) => {
    try {
      await excluirCrmNota(id);
      await qc.invalidateQueries({ queryKey: ["crm"] });
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir a nota.");
    }
  };

  return (
    <div className="mt-5 rounded-2xl border border-border bg-background/35 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <StickyNote className="h-4 w-4 text-gold" /> Notas do negócio
      </p>
      <div className="mt-3 space-y-2">
        {notas.map((nota) => (
          <div
            key={nota.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm"
          >
            <div className="min-w-0">
              <p className="whitespace-pre-wrap break-words">{nota.conteudo}</p>
              <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="h-3 w-3" /> {dataHoraBR(nota.created_at)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void remover(nota.id)}
              aria-label="Excluir nota"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {!notas.length ? (
          <p className="text-xs text-muted-foreground">Nenhuma nota neste negócio ainda.</p>
        ) : null}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <textarea
          value={texto}
          onChange={(event) => setTexto(event.target.value)}
          placeholder="Escreva uma nota sobre este negócio..."
          className="min-h-[44px] flex-1 rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
        <Button type="button" onClick={() => void adicionar()} carregando={salvando}>
          Adicionar nota
        </Button>
      </div>
    </div>
  );
}
