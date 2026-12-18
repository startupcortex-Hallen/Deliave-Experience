import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  carregarCrmAtividades,
  carregarCrmNegocios,
  concluirCrmAtividade,
  excluirCrmAtividade,
  salvarCrmAtividade,
  type CrmAtividade,
} from "@/lib/crm";
import { carregarClientes } from "@/lib/operacao";
import { dataHoraBR, tempoRelativo } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/tarefas")({
  component: CrmTarefasPage,
});

const TIPOS: { valor: string; rotulo: string }[] = [
  { valor: "tarefa", rotulo: "Tarefa" },
  { valor: "ligacao", rotulo: "Ligação" },
  { valor: "whatsapp", rotulo: "WhatsApp" },
  { valor: "email", rotulo: "E-mail" },
  { valor: "reuniao", rotulo: "Reunião" },
  { valor: "visita", rotulo: "Visita" },
];
const TIPO_LABEL: Record<string, string> = Object.fromEntries(TIPOS.map((t) => [t.valor, t.rotulo]));

type Aba = "pendentes" | "atrasadas" | "hoje" | "concluidas" | "todas";

function isoParaInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

type FormTarefa = {
  id?: string;
  titulo: string;
  tipo: string;
  data_hora: string;
  cliente_id: string;
  negocio_id: string;
  descricao: string;
};

function CrmTarefasPage() {
  useTitulo("CRM — Tarefas");
  const qc = useQueryClient();
  const atividadesQuery = useQuery({
    queryKey: ["crm", "atividades"],
    queryFn: carregarCrmAtividades,
  });
  const clientesQuery = useQuery({
    queryKey: ["crm", "clientes-lista"],
    queryFn: carregarClientes,
  });
  const negociosQuery = useQuery({
    queryKey: ["crm", "negocios"],
    queryFn: carregarCrmNegocios,
  });

  const [aba, setAba] = useState<Aba>("pendentes");
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<FormTarefa | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const atividades = useMemo(() => atividadesQuery.data ?? [], [atividadesQuery.data]);
  const clientes = clientesQuery.data ?? [];
  const negocios = negociosQuery.data ?? [];

  const contagens = useMemo(() => {
    const hoje = new Date();
    const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
    const fimHoje = inicioHoje + 24 * 3600 * 1000;
    return {
      pendentes: atividades.filter((a) => !a.concluida).length,
      atrasadas: atividades.filter(
        (a) => !a.concluida && a.data_hora && new Date(a.data_hora).getTime() < Date.now(),
      ).length,
      hoje: atividades.filter((a) => {
        if (!a.data_hora) return false;
        const t = new Date(a.data_hora).getTime();
        return t >= inicioHoje && t < fimHoje;
      }).length,
      concluidas: atividades.filter((a) => a.concluida).length,
      todas: atividades.length,
    };
  }, [atividades]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const agora = Date.now();
    const hoje = new Date();
    const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
    const fimHoje = inicioHoje + 24 * 3600 * 1000;
    return atividades.filter((atividade) => {
      if (aba === "pendentes" && atividade.concluida) return false;
      if (aba === "concluidas" && !atividade.concluida) return false;
      if (aba === "atrasadas") {
        if (atividade.concluida || !atividade.data_hora) return false;
        if (new Date(atividade.data_hora).getTime() >= agora) return false;
      }
      if (aba === "hoje") {
        if (!atividade.data_hora) return false;
        const t = new Date(atividade.data_hora).getTime();
        if (t < inicioHoje || t >= fimHoje) return false;
      }
      if (!termo) return true;
      return [
        atividade.titulo,
        atividade.descricao ?? "",
        atividade.cliente?.nome ?? "",
        atividade.negocio?.titulo ?? "",
        TIPO_LABEL[atividade.tipo] ?? atividade.tipo,
      ]
        .join(" ")
        .toLowerCase()
        .includes(termo);
    });
  }, [atividades, aba, busca]);

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: ["crm"] });
  };

  const abrirNova = () => {
    setForm({
      titulo: "",
      tipo: "tarefa",
      data_hora: "",
      cliente_id: "",
      negocio_id: "",
      descricao: "",
    });
    setErroForm(null);
  };

  const abrirEdicao = (atividade: CrmAtividade) => {
    setForm({
      id: atividade.id,
      titulo: atividade.titulo,
      tipo: atividade.tipo,
      data_hora: isoParaInput(atividade.data_hora),
      cliente_id: atividade.cliente_id ?? "",
      negocio_id: atividade.negocio_id ?? "",
      descricao: atividade.descricao ?? "",
    });
    setErroForm(null);
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setErroForm(null);
    if (form.titulo.trim().length < 2) return setErroForm("Informe o título da tarefa.");
    setSalvando(true);
    try {
      await salvarCrmAtividade({
        id: form.id,
        titulo: form.titulo,
        tipo: form.tipo,
        data_hora: form.data_hora ? new Date(form.data_hora).toISOString() : null,
        cliente_id: form.cliente_id || null,
        negocio_id: form.negocio_id || null,
        descricao: form.descricao,
      });
      toast.success(form.id ? "Tarefa atualizada." : "Tarefa criada.");
      setForm(null);
      await invalidar();
    } catch (erro) {
      setErroForm(erro instanceof Error ? erro.message : "Não foi possível salvar a tarefa.");
    } finally {
      setSalvando(false);
    }
  };

  const concluir = async (atividade: CrmAtividade) => {
    try {
      await concluirCrmAtividade(atividade.id, !atividade.concluida);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar a tarefa.");
    }
  };

  const excluir = async () => {
    if (!form?.id) return;
    if (!window.confirm(`Excluir a tarefa "${form.titulo}"?`)) return;
    setSalvando(true);
    try {
      await excluirCrmAtividade(form.id);
      toast.success("Tarefa excluída.");
      setForm(null);
      await invalidar();
    } catch (erro) {
      setErroForm(erro instanceof Error ? erro.message : "Não foi possível excluir a tarefa.");
    } finally {
      setSalvando(false);
    }
  };

  const abas: { id: Aba; rotulo: string; qtd: number }[] = [
    { id: "pendentes", rotulo: "Pendentes", qtd: contagens.pendentes },
    { id: "atrasadas", rotulo: "Atrasadas", qtd: contagens.atrasadas },
    { id: "hoje", rotulo: "Hoje", qtd: contagens.hoje },
    { id: "concluidas", rotulo: "Concluídas", qtd: contagens.concluidas },
    { id: "todas", rotulo: "Todas", qtd: contagens.todas },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">CRM · Follow-ups</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Tarefas e follow-ups</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Organize ligações, mensagens, visitas e lembretes. Tarefas atrasadas aparecem
            destacadas para a equipe não perder nenhum retorno.
          </p>
        </div>
        <Button onClick={abrirNova}>
          <Plus className="h-4 w-4" /> Nova tarefa
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {abas.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setAba(item.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition",
              aba === item.id
                ? "border-primary/45 bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {item.rotulo}
            <span className="rounded-full bg-secondary/60 px-1.5 text-[10px] tabular-nums">
              {item.qtd}
            </span>
          </button>
        ))}
        <div className="relative ml-auto min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar tarefa..."
            className="h-9 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {atividadesQuery.isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : atividadesQuery.error ? (
        <EstadoErro
          mensagem={
            atividadesQuery.error instanceof Error
              ? atividadesQuery.error.message
              : "Não foi possível carregar as tarefas."
          }
          aoTentarNovamente={() => void atividadesQuery.refetch()}
        />
      ) : filtradas.length ? (
        <div className="space-y-2">
          {filtradas.map((atividade) => {
            const atrasada =
              !atividade.concluida &&
              atividade.data_hora &&
              new Date(atividade.data_hora).getTime() < Date.now();
            return (
              <article
                key={atividade.id}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border border-border bg-card p-4 transition",
                  atrasada && "border-danger/30 bg-danger/[0.03]",
                  atividade.concluida && "opacity-65",
                )}
              >
                <button
                  type="button"
                  onClick={() => void concluir(atividade)}
                  aria-label={atividade.concluida ? "Reabrir tarefa" : "Concluir tarefa"}
                  className={cn(
                    "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border transition",
                    atividade.concluida
                      ? "border-success bg-success text-white"
                      : "border-border hover:border-success",
                  )}
                >
                  {atividade.concluida ? <CheckSquare className="h-3 w-3" /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      atividade.concluida && "text-muted-foreground line-through",
                    )}
                  >
                    {atividade.titulo}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <Badge cor="accent">{TIPO_LABEL[atividade.tipo] ?? atividade.tipo}</Badge>
                    {atividade.cliente?.nome ? (
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3 w-3" /> {atividade.cliente.nome}
                      </span>
                    ) : null}
                    {atividade.negocio?.titulo ? <span>• {atividade.negocio.titulo}</span> : null}
                    {atividade.data_hora ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1",
                          atrasada && "font-medium text-danger",
                        )}
                      >
                        <Clock className="h-3 w-3" /> {dataHoraBR(atividade.data_hora)} (
                        {tempoRelativo(atividade.data_hora)})
                      </span>
                    ) : null}
                  </div>
                  {atividade.descricao ? (
                    <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                      {atividade.descricao}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => abrirEdicao(atividade)}
                    aria-label={`Editar ${atividade.titulo}`}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EstadoVazio
          titulo="Nenhuma tarefa nesta visão"
          descricao="Troque a aba, ajuste a busca ou crie uma nova tarefa de follow-up."
          icone={<CheckSquare className="h-6 w-6" />}
          acao={
            <Button onClick={abrirNova}>
              <Plus className="h-4 w-4" /> Nova tarefa
            </Button>
          }
        />
      )}

      <Modal
        aberto={Boolean(form)}
        aoFechar={() => {
          if (!salvando) setForm(null);
        }}
        titulo={form?.id ? "Editar tarefa" : "Nova tarefa"}
        descricao="Defina o que precisa ser feito, quando e para qual cliente/negócio."
        largura="max-w-xl"
      >
        {form ? (
          <form onSubmit={salvar} className="space-y-4">
            <Input
              label="Título"
              obrigatorio
              value={form.titulo}
              onChange={(event) => setForm({ ...form, titulo: event.target.value })}
              placeholder="Ex.: Confirmar reserva de aniversário"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Tipo"
                value={form.tipo}
                onChange={(event) => setForm({ ...form, tipo: event.target.value })}
              >
                {TIPOS.map((tipo) => (
                  <option key={tipo.valor} value={tipo.valor}>
                    {tipo.rotulo}
                  </option>
                ))}
              </Select>
              <Input
                label="Data e hora"
                type="datetime-local"
                value={form.data_hora}
                onChange={(event) => setForm({ ...form, data_hora: event.target.value })}
              />
              <Select
                label="Cliente (opcional)"
                value={form.cliente_id}
                onChange={(event) => setForm({ ...form, cliente_id: event.target.value })}
              >
                <option value="">Sem cliente</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nome}
                  </option>
                ))}
              </Select>
              <Select
                label="Negócio (opcional)"
                value={form.negocio_id}
                onChange={(event) => setForm({ ...form, negocio_id: event.target.value })}
              >
                <option value="">Sem negócio</option>
                {negocios.map((negocio) => (
                  <option key={negocio.id} value={negocio.id}>
                    {negocio.titulo}
                  </option>
                ))}
              </Select>
            </div>
            <Textarea
              label="Descrição (opcional)"
              value={form.descricao}
              onChange={(event) => setForm({ ...form, descricao: event.target.value })}
              placeholder="Detalhes, telefone, combinados..."
            />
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
                  <Trash2 className="h-4 w-4" /> Excluir
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setForm(null)} disabled={salvando}>
                  Cancelar
                </Button>
                <Button type="submit" carregando={salvando}>
                  {form.id ? "Salvar alterações" : "Criar tarefa"}
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
