import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarX2,
  Check,
  Clock,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader, AdminSection, BotaoExcluir } from "@/components/admin/ui";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  adminBloqueiosQuery,
  adminConfiguracoesQuery,
  adminMesasQuery,
  adminReservasQuery,
  adminTurnosQuery,
  chaves,
} from "@/lib/queries";
import {
  atualizarStatusReserva,
  excluirBloqueio,
  excluirTurnoReserva,
  horariosDisponiveis,
  reagendarReserva,
  salvarBloqueio,
  salvarTurnoReserva,
} from "@/lib/operacao";
import { salvarConfiguracoes } from "@/lib/api";
import { usePerfilAdmin, useRealtimeInvalidate } from "@/hooks/use-admin";
import { formatarTelefone, horaDoBanco } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type {
  BloqueioReserva,
  Mesa,
  Reserva,
  StatusReserva,
  TurnoReserva,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/reservas")({
  component: ReservasPage,
});

const DIAS_SEMANA = [
  { valor: 0, nome: "Domingo" },
  { valor: 1, nome: "Segunda-feira" },
  { valor: 2, nome: "Terça-feira" },
  { valor: 3, nome: "Quarta-feira" },
  { valor: 4, nome: "Quinta-feira" },
  { valor: 5, nome: "Sexta-feira" },
  { valor: 6, nome: "Sábado" },
];

const STATUS_INFO: Record<StatusReserva, { rotulo: string; cor: "success" | "accent" | "danger" | "neutral" }> = {
  pendente: { rotulo: "Pendente", cor: "accent" },
  confirmada: { rotulo: "Confirmada", cor: "success" },
  cancelada: { rotulo: "Cancelada", cor: "danger" },
  concluida: { rotulo: "Concluída", cor: "neutral" },
};

function formatarData(data: string): string {
  if (!data) return "—";
  const [ano, mes, dia] = data.split("-");
  if (!ano || !mes || !dia) return data;
  return `${dia}/${mes}/${ano}`;
}

type Aba = "reservas" | "turnos" | "bloqueios" | "regras";

function ReservasPage() {
  useTitulo("Reservas");
  const { gestao } = usePerfilAdmin();
  const [aba, setAba] = useState<Aba>("reservas");

  useRealtimeInvalidate(
    "deliave-admin-reservas",
    ["deliave_reservas", "deliave_bloqueios", "deliave_turnos_reserva", "deliave_mesas"],
    [chaves.adminReservas, chaves.adminMapaMesas, chaves.adminMesas],
  );

  const abas: { id: Aba; rotulo: string; icone: typeof CalendarDays }[] = [
    { id: "reservas", rotulo: "Reservas", icone: CalendarDays },
    { id: "turnos", rotulo: "Turnos e horários", icone: Clock },
    { id: "bloqueios", rotulo: "Bloqueios", icone: CalendarX2 },
    { id: "regras", rotulo: "Regras", icone: Settings2 },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Reservas"
        descricao="Acompanhe reservas, configure turnos, duração, capacidade por intervalo, bloqueios e regras gerais."
      />

      <div className="hide-scrollbar flex gap-2 overflow-x-auto border-b border-border pb-2">
        {abas.map((item) => {
          const Icone = item.icone;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setAba(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition",
                aba === item.id
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
              )}
            >
              <Icone className="h-3.5 w-3.5" /> {item.rotulo}
            </button>
          );
        })}
      </div>

      {aba === "reservas" ? <AbaReservas /> : null}
      {aba === "turnos" ? <AbaTurnos gestao={gestao} /> : null}
      {aba === "bloqueios" ? <AbaBloqueios gestao={gestao} /> : null}
      {aba === "regras" ? <AbaRegras gestao={gestao} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reservas
// ---------------------------------------------------------------------------

function AbaReservas() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, isFetching } = useQuery(adminReservasQuery);
  const { data: mesas } = useQuery(adminMesasQuery);
  const [filtroStatus, setFiltroStatus] = useState<"todas" | StatusReserva>("todas");
  const [filtroData, setFiltroData] = useState("");
  const [busca, setBusca] = useState("");
  const [reagendando, setReagendando] = useState<Reserva | null>(null);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);

  const invalidar = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.adminReservas }),
      qc.invalidateQueries({ queryKey: chaves.adminMapaMesas }),
    ]);
  };

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (data ?? []).filter((reserva) => {
      if (filtroStatus !== "todas" && reserva.status !== filtroStatus) return false;
      if (filtroData && reserva.data !== filtroData) return false;
      if (!termo) return true;
      return [reserva.codigo, reserva.cliente_nome, reserva.cliente_telefone, reserva.mesa_nome ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(termo);
    });
  }, [data, filtroStatus, filtroData, busca]);

  const contagens = useMemo(() => {
    const base = data ?? [];
    return {
      total: base.length,
      pendentes: base.filter((r) => r.status === "pendente").length,
      confirmadas: base.filter((r) => r.status === "confirmada").length,
      hoje: base.filter((r) => r.data === new Date().toISOString().slice(0, 10)).length,
    };
  }, [data]);

  const mudarStatus = async (reserva: Reserva, status: StatusReserva) => {
    setOcupadoId(reserva.id);
    try {
      await atualizarStatusReserva(reserva.id, status);
      toast.success(`Reserva ${reserva.codigo} atualizada.`);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar a reserva.");
    } finally {
      setOcupadoId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((n) => (
          <Skeleton key={n} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <EstadoErro
        mensagem={error instanceof Error ? error.message : "Não foi possível carregar as reservas."}
        aoTentarNovamente={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Resumo rotulo="Total" valor={String(contagens.total)} />
        <Resumo rotulo="Confirmadas" valor={String(contagens.confirmadas)} />
        <Resumo rotulo="Pendentes" valor={String(contagens.pendentes)} />
        <Resumo rotulo="Hoje" valor={String(contagens.hoje)} />
      </div>

      <AdminSection
        titulo="Lista de reservas"
        descricao="Confirme, cancele, conclua ou reagende. Os horários disponíveis são recalculados automaticamente."
        acao={
          <Button variant="outline" size="sm" onClick={() => void refetch()} carregando={isFetching}>
            <RefreshCw className="h-3.5 w-3.5" /> Atualizar
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Buscar por código, cliente, telefone ou mesa..."
              className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <Select
            value={filtroStatus}
            onChange={(event) => setFiltroStatus(event.target.value as "todas" | StatusReserva)}
          >
            <option value="todas">Todos os status</option>
            <option value="pendente">Pendentes</option>
            <option value="confirmada">Confirmadas</option>
            <option value="cancelada">Canceladas</option>
            <option value="concluida">Concluídas</option>
          </Select>
          <Input
            type="date"
            value={filtroData}
            onChange={(event) => setFiltroData(event.target.value)}
            aria-label="Filtrar por data"
          />
        </div>

        <div className="mt-4 space-y-2">
          {lista.length ? (
            lista.map((reserva) => {
              const info = STATUS_INFO[reserva.status];
              const podeReagendar = reserva.status === "pendente" || reserva.status === "confirmada";
              return (
                <div
                  key={reserva.id}
                  className="rounded-2xl border border-border bg-background/35 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-gold">
                          {reserva.codigo}
                        </span>
                        <Badge cor={info.cor}>{info.rotulo}</Badge>
                        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                          {reserva.origem === "site"
                            ? "Site"
                            : reserva.origem === "whatsapp"
                              ? "WhatsApp"
                              : "Painel"}
                        </span>
                      </div>
                      <p className="mt-1.5 font-medium">{reserva.cliente_nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatarTelefone(reserva.cliente_telefone)}
                        {reserva.cliente_email ? ` • ${reserva.cliente_email}` : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5 text-gold" />
                          {formatarData(reserva.data)} às {reserva.hora}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-gold" />
                          {reserva.pessoas} {reserva.pessoas === 1 ? "pessoa" : "pessoas"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-gold" />
                          {reserva.duracao_min} min • {reserva.mesa_nome || "Mesa"}
                        </span>
                      </div>
                      {reserva.observacoes ? (
                        <p className="mt-2 rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                          {reserva.observacoes}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {reserva.status === "pendente" ? (
                        <Button
                          size="sm"
                          onClick={() => void mudarStatus(reserva, "confirmada")}
                          disabled={ocupadoId === reserva.id}
                        >
                          <Check className="h-3.5 w-3.5" /> Confirmar
                        </Button>
                      ) : null}
                      {reserva.status === "confirmada" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void mudarStatus(reserva, "concluida")}
                          disabled={ocupadoId === reserva.id}
                        >
                          <Check className="h-3.5 w-3.5" /> Concluir
                        </Button>
                      ) : null}
                      {podeReagendar ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setReagendando(reserva)}
                          disabled={ocupadoId === reserva.id}
                        >
                          <CalendarDays className="h-3.5 w-3.5" /> Reagendar
                        </Button>
                      ) : null}
                      {podeReagendar ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger hover:bg-danger/10"
                          onClick={() => {
                            if (window.confirm(`Cancelar a reserva ${reserva.codigo}?`)) {
                              void mudarStatus(reserva, "cancelada");
                            }
                          }}
                          disabled={ocupadoId === reserva.id}
                        >
                          <X className="h-3.5 w-3.5" /> Cancelar
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <EstadoVazio
              titulo="Nenhuma reserva encontrada"
              descricao="Ajuste os filtros ou aguarde novas reservas feitas pelo site."
              icone={<CalendarDays className="h-6 w-6" />}
            />
          )}
        </div>
      </AdminSection>

      <Modal
        aberto={Boolean(reagendando)}
        aoFechar={() => {
          if (!ocupadoId) setReagendando(null);
        }}
        titulo="Reagendar reserva"
        descricao={reagendando ? `${reagendando.codigo} • ${reagendando.cliente_nome}` : undefined}
        largura="max-w-xl"
      >
        {reagendando ? (
          <FormularioReagendamento
            reserva={reagendando}
            mesas={mesas ?? []}
            onCancelar={() => setReagendando(null)}
            onConcluir={async () => {
              setReagendando(null);
              await invalidar();
            }}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function FormularioReagendamento({
  reserva,
  mesas,
  onCancelar,
  onConcluir,
}: {
  reserva: Reserva;
  mesas: Mesa[];
  onCancelar: () => void;
  onConcluir: () => Promise<void>;
}) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [data, setData] = useState(reserva.data);
  const [pessoas, setPessoas] = useState(reserva.pessoas);
  const [hora, setHora] = useState(reserva.hora);
  const [mesaId, setMesaId] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setHora("");
  }, [data, pessoas]);

  const slotsQuery = useQuery({
    queryKey: ["deliave", "reagendar-slots", data, pessoas],
    queryFn: () => horariosDisponiveis(data, pessoas),
    enabled: Boolean(data && pessoas >= 1),
    staleTime: 10_000,
  });
  const slots = (slotsQuery.data ?? []).filter((slot) => slot.disponivel);
  const mesasDisponiveis = mesas.filter((mesa) => mesa.ativa);

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    if (!data || !hora) return setErro("Escolha a nova data e o novo horário.");
    setSalvando(true);
    try {
      await reagendarReserva({
        id: reserva.id,
        data,
        hora,
        pessoas,
        mesaId: mesaId || null,
      });
      toast.success("Reserva reagendada.");
      await onConcluir();
    } catch (erroReagendamento) {
      setErro(
        erroReagendamento instanceof Error
          ? erroReagendamento.message
          : "Não foi possível reagendar a reserva.",
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={salvar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Nova data"
          type="date"
          obrigatorio
          min={hoje}
          value={data}
          onChange={(event) => setData(event.target.value)}
        />
        <Input
          label="Pessoas"
          type="number"
          min={1}
          max={50}
          obrigatorio
          value={pessoas}
          onChange={(event) => setPessoas(Number(event.target.value))}
        />
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Novo horário</p>
        {slotsQuery.isLoading ? (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-10 rounded-lg" />
            ))}
          </div>
        ) : slots.length ? (
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((slot) => (
              <button
                key={slot.horario}
                type="button"
                onClick={() => setHora(slot.horario)}
                className={cn(
                  "rounded-lg border px-2 py-2 text-sm font-medium tabular-nums transition",
                  hora === slot.horario
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background/40 hover:border-primary/60 hover:bg-primary/10",
                )}
              >
                {slot.horario}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 rounded-lg border border-gold/25 bg-gold/[0.06] px-3 py-2 text-xs text-foreground/75">
            Nenhum horário disponível para esta data e quantidade de pessoas.
          </p>
        )}
      </div>

      <Select
        label="Mesa"
        value={mesaId}
        onChange={(event) => setMesaId(event.target.value)}
      >
        <option value="">Automática (melhor mesa disponível)</option>
        {mesasDisponiveis.map((mesa) => (
          <option key={mesa.id} value={mesa.id}>
            {mesa.nome} • {mesa.capacidade} lugares{mesa.area ? ` • ${mesa.area}` : ""}
          </option>
        ))}
      </Select>

      {erro ? (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erro}</p>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" onClick={onCancelar} disabled={salvando}>
          Cancelar
        </Button>
        <Button type="submit" carregando={salvando}>
          Salvar reagendamento
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Turnos
// ---------------------------------------------------------------------------

const TURNO_VAZIO = {
  id: "",
  nome: "Jantar",
  dia_semana: 2,
  abre: "18:00",
  fecha: "23:00",
  intervalo_min: 30,
  duracao_min: 90,
  capacidade: "",
  ativo: true,
};

function AbaTurnos({ gestao }: { gestao: boolean }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery(adminTurnosQuery);
  const [form, setForm] = useState(TURNO_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const invalidar = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.adminTurnos }),
      qc.invalidateQueries({ queryKey: chaves.adminReservas }),
    ]);
  };

  const editar = (turno: TurnoReserva) => {
    setForm({
      id: turno.id,
      nome: turno.nome,
      dia_semana: turno.dia_semana,
      abre: turno.abre,
      fecha: turno.fecha,
      intervalo_min: turno.intervalo_min,
      duracao_min: turno.duracao_min,
      capacidade: turno.capacidade_por_horario == null ? "" : String(turno.capacidade_por_horario),
      ativo: turno.ativo,
    });
    setErroForm(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (!form.nome.trim()) return setErroForm("Informe o nome do turno.");
    if (!form.abre || !form.fecha) return setErroForm("Informe abertura e fechamento.");
    if (form.abre >= form.fecha) return setErroForm("O fechamento deve ser depois da abertura.");
    if (form.duracao_min < 15) return setErroForm("A duração mínima é de 15 minutos.");
    if (form.intervalo_min < 5) return setErroForm("O intervalo mínimo é de 5 minutos.");
    setSalvando(true);
    try {
      await salvarTurnoReserva({
        id: form.id || undefined,
        nome: form.nome,
        dia_semana: form.dia_semana,
        abre: form.abre,
        fecha: form.fecha,
        intervalo_min: form.intervalo_min,
        duracao_min: form.duracao_min,
        capacidade_por_horario: form.capacidade ? Number(form.capacidade) : null,
        ativo: form.ativo,
      });
      toast.success(form.id ? "Turno atualizado." : "Turno criado.");
      setForm(TURNO_VAZIO);
      await invalidar();
    } catch (erroSalvar) {
      setErroForm(erroSalvar instanceof Error ? erroSalvar.message : "Não foi possível salvar o turno.");
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (id: string) => {
    try {
      await excluirTurnoReserva(id);
      toast.success("Turno excluído.");
      if (form.id === id) setForm(TURNO_VAZIO);
      await invalidar();
    } catch (erroExcluir) {
      toast.error(erroExcluir instanceof Error ? erroExcluir.message : "Não foi possível excluir o turno.");
    }
  };

  const turnos = data ?? [];

  return (
    <div className="space-y-5">
      {gestao ? (
        <AdminSection
          titulo={form.id ? "Editar turno" : "Novo turno"}
          descricao="Defina dias, janela de atendimento, intervalo entre horários, duração da reserva e capacidade máxima de pessoas por horário (deixe vazio para usar a capacidade das mesas)."
        >
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Nome do turno"
                obrigatorio
                value={form.nome}
                onChange={(event) => setForm({ ...form, nome: event.target.value })}
                placeholder="Almoço, Jantar..."
              />
              <Select
                label="Dia da semana"
                value={String(form.dia_semana)}
                onChange={(event) => setForm({ ...form, dia_semana: Number(event.target.value) })}
              >
                {DIAS_SEMANA.map((dia) => (
                  <option key={dia.valor} value={dia.valor}>
                    {dia.nome}
                  </option>
                ))}
              </Select>
              <Input
                label="Abre"
                type="time"
                obrigatorio
                value={form.abre}
                onChange={(event) => setForm({ ...form, abre: event.target.value })}
              />
              <Input
                label="Fecha"
                type="time"
                obrigatorio
                value={form.fecha}
                onChange={(event) => setForm({ ...form, fecha: event.target.value })}
              />
              <Input
                label="Intervalo entre horários (min)"
                type="number"
                min={5}
                max={240}
                value={form.intervalo_min}
                onChange={(event) => setForm({ ...form, intervalo_min: Number(event.target.value) })}
              />
              <Input
                label="Duração da reserva (min)"
                type="number"
                min={15}
                max={480}
                value={form.duracao_min}
                onChange={(event) => setForm({ ...form, duracao_min: Number(event.target.value) })}
              />
              <Input
                label="Capacidade por horário (pessoas)"
                type="number"
                min={1}
                placeholder="Automática pelas mesas"
                value={form.capacidade}
                onChange={(event) => setForm({ ...form, capacidade: event.target.value })}
                hint="Opcional. Limita o total de pessoas por horário."
              />
              <label className="flex items-center gap-2 self-end rounded-lg border border-border px-3 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.ativo}
                  onChange={(event) => setForm({ ...form, ativo: event.target.checked })}
                  className="h-4 w-4 accent-[#B18A4A]"
                />
                Turno ativo
              </label>
            </div>
            {erroForm ? (
              <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              {form.id ? (
                <Button type="button" variant="ghost" onClick={() => setForm(TURNO_VAZIO)}>
                  Cancelar edição
                </Button>
              ) : null}
              <Button type="submit" carregando={salvando}>
                <Plus className="h-4 w-4" /> {form.id ? "Salvar turno" : "Adicionar turno"}
              </Button>
            </div>
          </form>
        </AdminSection>
      ) : (
        <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Apenas administrador e gerente podem configurar turnos. Você pode consultar os turnos
          ativos abaixo.
        </div>
      )}

      <AdminSection titulo="Turnos configurados" descricao="Horários oferecidos na página de reservas.">
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <EstadoErro
            mensagem={error instanceof Error ? error.message : "Não foi possível carregar os turnos."}
            aoTentarNovamente={() => void refetch()}
          />
        ) : turnos.length ? (
          <div className="space-y-5">
            {DIAS_SEMANA.map((dia) => {
              const doDia = turnos.filter((turno) => turno.dia_semana === dia.valor);
              if (!doDia.length) return null;
              return (
                <div key={dia.valor}>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {dia.nome}
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {doDia.map((turno) => (
                      <div
                        key={turno.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/35 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                            {turno.nome}
                            <Badge cor={turno.ativo ? "success" : "neutral"}>
                              {turno.ativo ? "Ativo" : "Inativo"}
                            </Badge>
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {turno.abre}–{turno.fecha} • a cada {turno.intervalo_min} min • duração{" "}
                            {turno.duracao_min} min
                            {turno.capacidade_por_horario
                              ? ` • capacidade ${turno.capacidade_por_horario} pessoas/horário`
                              : " • capacidade pelas mesas"}
                          </p>
                        </div>
                        {gestao ? (
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="outline" onClick={() => editar(turno)}>
                              Editar
                            </Button>
                            <BotaoExcluir
                              rotulo={`o turno ${turno.nome}`}
                              aoConfirmar={() => void excluir(turno.id)}
                            />
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EstadoVazio
            titulo="Nenhum turno cadastrado"
            descricao="Cadastre ao menos um turno para liberar horários na página de reservas."
            icone={<Clock className="h-6 w-6" />}
          />
        )}
      </AdminSection>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bloqueios
// ---------------------------------------------------------------------------

function AbaBloqueios({ gestao }: { gestao: boolean }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery(adminBloqueiosQuery);
  const { data: mesas } = useQuery(adminMesasQuery);
  const [dataBloqueio, setDataBloqueio] = useState("");
  const [diaInteiro, setDiaInteiro] = useState(true);
  const [horaInicio, setHoraInicio] = useState("18:00");
  const [horaFim, setHoraFim] = useState("23:00");
  const [mesaId, setMesaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const invalidar = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.adminBloqueios }),
      qc.invalidateQueries({ queryKey: chaves.adminMapaMesas }),
      qc.invalidateQueries({ queryKey: chaves.adminReservas }),
    ]);
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (!dataBloqueio) return setErroForm("Informe a data do bloqueio.");
    if (!diaInteiro && (!horaInicio || !horaFim || horaInicio >= horaFim)) {
      return setErroForm("Informe um intervalo de horário válido.");
    }
    setSalvando(true);
    try {
      await salvarBloqueio({
        data: dataBloqueio,
        hora_inicio: diaInteiro ? null : horaInicio,
        hora_fim: diaInteiro ? null : horaFim,
        mesa_id: mesaId || null,
        motivo: motivo || null,
      });
      toast.success("Bloqueio criado.");
      setDataBloqueio("");
      setMotivo("");
      await invalidar();
    } catch (erroSalvar) {
      setErroForm(erroSalvar instanceof Error ? erroSalvar.message : "Não foi possível criar o bloqueio.");
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (id: string) => {
    try {
      await excluirBloqueio(id);
      toast.success("Bloqueio removido.");
      await invalidar();
    } catch (erroExcluir) {
      toast.error(erroExcluir instanceof Error ? erroExcluir.message : "Não foi possível remover o bloqueio.");
    }
  };

  const bloqueios = data ?? [];
  const nomeMesa = (id: string | null) =>
    id ? (mesas ?? []).find((mesa) => mesa.id === id)?.nome ?? "Mesa" : "Todas as mesas";

  return (
    <div className="space-y-5">
      {gestao ? (
        <AdminSection
          titulo="Novo bloqueio"
          descricao="Bloqueie uma data inteira, um intervalo de horário ou uma mesa específica. Reservas existentes não são canceladas automaticamente."
        >
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Data"
                type="date"
                obrigatorio
                value={dataBloqueio}
                onChange={(event) => setDataBloqueio(event.target.value)}
              />
              <label className="flex items-center gap-2 self-end rounded-lg border border-border px-3 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={diaInteiro}
                  onChange={(event) => setDiaInteiro(event.target.checked)}
                  className="h-4 w-4 accent-[#B18A4A]"
                />
                Dia inteiro
              </label>
              <Input
                label="Hora inicial"
                type="time"
                disabled={diaInteiro}
                value={horaInicio}
                onChange={(event) => setHoraInicio(event.target.value)}
              />
              <Input
                label="Hora final"
                type="time"
                disabled={diaInteiro}
                value={horaFim}
                onChange={(event) => setHoraFim(event.target.value)}
              />
              <Select label="Mesa" value={mesaId} onChange={(event) => setMesaId(event.target.value)}>
                <option value="">Todas as mesas</option>
                {(mesas ?? []).map((mesa) => (
                  <option key={mesa.id} value={mesa.id}>
                    {mesa.nome} • {mesa.capacidade} lugares
                  </option>
                ))}
              </Select>
              <Input
                label="Motivo (opcional)"
                className="lg:col-span-2"
                value={motivo}
                onChange={(event) => setMotivo(event.target.value)}
                placeholder="Evento privado, manutenção..."
              />
            </div>
            {erroForm ? (
              <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
            ) : null}
            <div className="flex justify-end">
              <Button type="submit" carregando={salvando}>
                <Plus className="h-4 w-4" /> Adicionar bloqueio
              </Button>
            </div>
          </form>
        </AdminSection>
      ) : (
        <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Apenas administrador e gerente podem criar ou remover bloqueios.
        </div>
      )}

      <AdminSection titulo="Bloqueios cadastrados">
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <EstadoErro
            mensagem={error instanceof Error ? error.message : "Não foi possível carregar os bloqueios."}
            aoTentarNovamente={() => void refetch()}
          />
        ) : bloqueios.length ? (
          <div className="space-y-2">
            {bloqueios.map((bloqueio: BloqueioReserva) => (
              <div
                key={bloqueio.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/35 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {formatarData(bloqueio.data)} •{" "}
                    {bloqueio.hora_inicio
                      ? `${horaDoBanco(bloqueio.hora_inicio)} às ${horaDoBanco(bloqueio.hora_fim)}`
                      : "Dia inteiro"}{" "}
                    • {nomeMesa(bloqueio.mesa_id)}
                  </p>
                  {bloqueio.motivo ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{bloqueio.motivo}</p>
                  ) : null}
                </div>
                {gestao ? (
                  <BotaoExcluir
                    rotulo="este bloqueio"
                    aoConfirmar={() => void excluir(bloqueio.id)}
                  />
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <EstadoVazio
            titulo="Nenhum bloqueio cadastrado"
            descricao="Datas e horários bloqueados ficam indisponíveis automaticamente na página de reservas."
            icone={<CalendarX2 className="h-6 w-6" />}
          />
        )}
      </AdminSection>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Regras
// ---------------------------------------------------------------------------

function AbaRegras({ gestao }: { gestao: boolean }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery(adminConfiguracoesQuery);
  const config = data?.configuracoes;
  const [form, setForm] = useState({
    reserva_ativa: true,
    reserva_duracao_min: 90,
    reserva_intervalo_min: 30,
    reserva_antecedencia_min: 60,
    reserva_antecedencia_max_dias: 60,
    reserva_confirmacao_automatica: true,
    reserva_max_pessoas: 20,
  });
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  useEffect(() => {
    if (!config) return;
    setForm({
      reserva_ativa: config.reserva_ativa,
      reserva_duracao_min: config.reserva_duracao_min,
      reserva_intervalo_min: config.reserva_intervalo_min,
      reserva_antecedencia_min: config.reserva_antecedencia_min,
      reserva_antecedencia_max_dias: config.reserva_antecedencia_max_dias,
      reserva_confirmacao_automatica: config.reserva_confirmacao_automatica,
      reserva_max_pessoas: config.reserva_max_pessoas,
    });
  }, [config]);

  if (isLoading) return <Skeleton className="h-72 rounded-2xl" />;
  if (error || !config) {
    return (
      <EstadoErro
        mensagem={error instanceof Error ? error.message : "Não foi possível carregar as regras."}
        aoTentarNovamente={() => void refetch()}
      />
    );
  }

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (form.reserva_duracao_min < 15) return setErroForm("A duração mínima é de 15 minutos.");
    if (form.reserva_intervalo_min < 5) return setErroForm("O intervalo mínimo é de 5 minutos.");
    if (form.reserva_max_pessoas < 1) return setErroForm("Informe ao menos 1 pessoa por reserva.");
    if (form.reserva_antecedencia_max_dias < 1) return setErroForm("Informe ao menos 1 dia de antecedência máxima.");
    setSalvando(true);
    try {
      await salvarConfiguracoes(form);
      await Promise.all([
        qc.invalidateQueries({ queryKey: chaves.adminConfiguracoes }),
        qc.invalidateQueries({ queryKey: ["layout-publico"] }),
        qc.invalidateQueries({ queryKey: chaves.cardapio }),
      ]);
      toast.success("Regras de reserva atualizadas.");
    } catch (erroSalvar) {
      setErroForm(erroSalvar instanceof Error ? erroSalvar.message : "Não foi possível salvar as regras.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <AdminSection
      titulo="Regras gerais de reserva"
      descricao="A duração e a capacidade por intervalo também podem ser definidas em cada turno. Os valores do turno têm prioridade para os horários gerados."
    >
      <form onSubmit={salvar} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-3 text-sm">
            <input
              type="checkbox"
              checked={form.reserva_ativa}
              disabled={!gestao}
              onChange={(event) => setForm({ ...form, reserva_ativa: event.target.checked })}
              className="h-4 w-4 accent-[#B18A4A]"
            />
            Reservas online ativas
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-3 text-sm">
            <input
              type="checkbox"
              checked={form.reserva_confirmacao_automatica}
              disabled={!gestao}
              onChange={(event) =>
                setForm({ ...form, reserva_confirmacao_automatica: event.target.checked })
              }
              className="h-4 w-4 accent-[#B18A4A]"
            />
            Confirmar reservas automaticamente
          </label>
          <Input
            label="Máximo de pessoas por reserva"
            type="number"
            min={1}
            max={100}
            disabled={!gestao}
            value={form.reserva_max_pessoas}
            onChange={(event) => setForm({ ...form, reserva_max_pessoas: Number(event.target.value) })}
          />
          <Input
            label="Duração padrão (min)"
            type="number"
            min={15}
            max={480}
            disabled={!gestao}
            value={form.reserva_duracao_min}
            onChange={(event) => setForm({ ...form, reserva_duracao_min: Number(event.target.value) })}
          />
          <Input
            label="Intervalo entre horários (min)"
            type="number"
            min={5}
            max={240}
            disabled={!gestao}
            value={form.reserva_intervalo_min}
            onChange={(event) => setForm({ ...form, reserva_intervalo_min: Number(event.target.value) })}
          />
          <Input
            label="Antecedência mínima (min)"
            type="number"
            min={0}
            disabled={!gestao}
            value={form.reserva_antecedencia_min}
            onChange={(event) =>
              setForm({ ...form, reserva_antecedencia_min: Number(event.target.value) })
            }
          />
          <Input
            label="Reservar com até (dias)"
            type="number"
            min={1}
            max={365}
            disabled={!gestao}
            value={form.reserva_antecedencia_max_dias}
            onChange={(event) =>
              setForm({ ...form, reserva_antecedencia_max_dias: Number(event.target.value) })
            }
          />
        </div>
        {erroForm ? (
          <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
        ) : null}
        {gestao ? (
          <div className="flex justify-end">
            <Button type="submit" carregando={salvando}>
              Salvar regras
            </Button>
          </div>
        ) : null}
      </form>
    </AdminSection>
  );
}

function Resumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}
