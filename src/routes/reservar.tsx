import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  LoaderCircle,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { layoutPublicoQuery } from "@/lib/queries";
import {
  consultarReserva,
  criarReserva,
  horariosDisponiveis,
} from "@/lib/operacao";
import { useTitulo } from "@/lib/page-title";
import type { MesaSalaoPublica, ReservaPublica, StatusReserva } from "@/lib/types";
import { cn } from "@/lib/utils";

const SalaoViewerPublico = lazy(() => import("@/components/salao/SalaoViewerPublico"));

export const Route = createFileRoute("/reservar")({
  component: ReservarPage,
});

const STATUS_RESERVA: Record<StatusReserva, { rotulo: string; cor: "success" | "accent" | "danger" | "neutral"; texto: string }> = {
  pendente: {
    rotulo: "Aguardando confirmação",
    cor: "accent",
    texto: "Recebemos o seu pedido de reserva. O restaurante irá confirmar em breve.",
  },
  confirmada: {
    rotulo: "Reserva confirmada",
    cor: "success",
    texto: "Sua mesa está reservada. Apresente o código de reserva na chegada.",
  },
  cancelada: {
    rotulo: "Reserva cancelada",
    cor: "danger",
    texto: "Esta reserva foi cancelada. Para uma nova data, faça uma nova reserva.",
  },
  concluida: {
    rotulo: "Reserva concluída",
    cor: "neutral",
    texto: "Esta reserva já foi concluída. Esperamos você em breve.",
  },
};

const MOTIVO_SLOT: Record<string, string> = {
  esgotado: "Esgotado",
  bloqueado: "Bloqueado",
  encerrado: "Encerrado",
  fora_do_periodo: "Fora do período",
};

function dataLocalIso(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function adicionarDias(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return dataLocalIso(d);
}

function formatarData(data: string): string {
  if (!data) return "";
  const [ano, mes, dia] = data.split("-");
  if (!ano || !mes || !dia) return data;
  const d = new Date(Number(ano), Number(mes) - 1, Number(dia), 12);
  return d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function ReservarPage() {
  useTitulo("Reservar mesa", "Reserve sua mesa na Deliave Experience.");
  const { data: layout, isLoading, isError, error, refetch } = useQuery(layoutPublicoQuery);
  const queryClient = useQueryClient();
  const config = layout?.configuracoes;

  const [data, setData] = useState(() => adicionarDias(1));
  const [pessoas, setPessoas] = useState(2);
  const [hora, setHora] = useState("");
  const [mesaSelecionada, setMesaSelecionada] = useState<MesaSalaoPublica | null>(null);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [reservaCriada, setReservaCriada] = useState<ReservaPublica | null>(null);

  const [codigoConsulta, setCodigoConsulta] = useState("");
  const [telefoneConsulta, setTelefoneConsulta] = useState("");
  const [consultando, setConsultando] = useState(false);
  const [erroConsulta, setErroConsulta] = useState<string | null>(null);
  const [consultada, setConsultada] = useState<ReservaPublica | null>(null);

  const hoje = useMemo(() => dataLocalIso(new Date()), []);
  const maxDia = useMemo(
    () => adicionarDias(config?.reserva_antecedencia_max_dias ?? 60),
    [config?.reserva_antecedencia_max_dias],
  );
  const maxPessoas = config?.reserva_max_pessoas ?? 20;

  useEffect(() => {
    setHora("");
    setMesaSelecionada(null);
  }, [data, pessoas]);

  useEffect(() => {
    setMesaSelecionada(null);
  }, [hora]);

  const slotsQuery = useQuery({
    queryKey: ["deliave", "horarios-disponiveis", data, pessoas],
    queryFn: () => horariosDisponiveis(data, pessoas),
    enabled: Boolean(config?.reserva_ativa && data && pessoas >= 1 && pessoas <= maxPessoas),
    staleTime: 15_000,
  });

  const slots = slotsQuery.data ?? [];
  const algumDisponivel = slots.some((slot) => slot.disponivel);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (!config?.reserva_ativa) {
      setErroForm("As reservas online estão desativadas neste momento.");
      return;
    }
    if (!data) return setErroForm("Escolha a data da reserva.");
    if (!hora) return setErroForm("Escolha um horário disponível.");
    if (nome.trim().length < 2) return setErroForm("Informe seu nome completo.");
    if (telefone.replace(/\D/g, "").length < 8) {
      return setErroForm("Informe um telefone válido com DDD.");
    }
    setEnviando(true);
    try {
      const criada = await criarReserva({
        data,
        hora,
        pessoas,
        nome: nome.trim(),
        telefone: telefone.trim(),
        email: email.trim() || undefined,
        observacoes: observacoes.trim() || undefined,
        mesaId: mesaSelecionada?.id ?? null,
      });
      setReservaCriada(criada);
      setNome("");
      setTelefone("");
      setEmail("");
      setObservacoes("");
      setHora("");
      setMesaSelecionada(null);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["deliave", "horarios-disponiveis", data, pessoas],
        }),
        queryClient.invalidateQueries({ queryKey: ["deliave", "salao-publico"] }),
      ]);
      toast.success("Reserva registrada!");
    } catch (erroReserva) {
      const mensagem =
        erroReserva instanceof Error
          ? erroReserva.message
          : "Não foi possível concluir a reserva.";
      setErroForm(mensagem);
      if (/mesa|reservad|bloquead|capacidade|hor[áa]rio/i.test(mensagem)) {
        setMesaSelecionada(null);
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["deliave", "horarios-disponiveis", data, pessoas],
        }),
        queryClient.invalidateQueries({ queryKey: ["deliave", "salao-publico"] }),
      ]);
    } finally {
      setEnviando(false);
    }
  };

  const buscarReserva = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroConsulta(null);
    setConsultada(null);
    if (!codigoConsulta.trim() || !telefoneConsulta.trim()) {
      setErroConsulta("Informe o código da reserva e o telefone usado na reserva.");
      return;
    }
    setConsultando(true);
    try {
      const resultado = await consultarReserva(codigoConsulta.trim(), telefoneConsulta.trim());
      if (!resultado) {
        setErroConsulta("Reserva não encontrada. Confira o código e o telefone.");
        return;
      }
      setConsultada(resultado);
    } catch (erroBusca) {
      setErroConsulta(
        erroBusca instanceof Error ? erroBusca.message : "Não foi possível consultar a reserva.",
      );
    } finally {
      setConsultando(false);
    }
  };

  const copiarCodigo = async (codigo: string) => {
    try {
      await navigator.clipboard.writeText(codigo);
      toast.success("Código copiado.");
    } catch {
      toast.info(`Anote o código: ${codigo}`);
    }
  };

  if (isLoading || !config) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-background p-6">
        <EstadoErro
          mensagem={error instanceof Error ? error.message : "Não foi possível abrir as reservas."}
          aoTentarNovamente={() => void refetch()}
        />
      </div>
    );
  }

  return (
    <PublicLayout
      config={config}
      horarios={layout?.horarios ?? []}
      aberto={Boolean(layout?.aberto)}
    >
      <section className="relative overflow-hidden border-b border-white/10 bg-[#171715]">
        <div className="cinema-glow absolute inset-0" />
        <div className="relative mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-white/55 transition hover:text-gold"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao cardápio
          </Link>
          <p className="eyebrow mt-6">Reservas</p>
          <h1 className="mt-2 font-display text-6xl uppercase leading-[0.9] text-white sm:text-8xl">
            Reservar mesa
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg">
            Escolha a data, o horário e a quantidade de pessoas. A disponibilidade é atualizada em
            tempo real pelas mesas e reservas da casa.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.16em] text-white/50">
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
              Duração padrão: {config.reserva_duracao_min} min
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
              Até {config.reserva_max_pessoas} pessoas por reserva
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
              Antecedência mínima: {config.reserva_antecedencia_min} min
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.35fr_0.85fr]">
        <div className="space-y-6">
          {reservaCriada ? (
            <div className="rounded-3xl border border-success/30 bg-card p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-success/15 text-success">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="eyebrow">Reserva registrada</p>
                  <h2 className="mt-1 text-3xl sm:text-4xl">Código da reserva</h2>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-2 font-mono text-2xl font-semibold tracking-[0.08em] text-gold">
                      {reservaCriada.codigo}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copiarCodigo(reservaCriada.codigo)}
                    >
                      <Copy className="h-3.5 w-3.5" /> Copiar código
                    </Button>
                  </div>
                  <div className="mt-4">
                    <Badge cor={STATUS_RESERVA[reservaCriada.status].cor}>
                      {STATUS_RESERVA[reservaCriada.status].rotulo}
                    </Badge>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {STATUS_RESERVA[reservaCriada.status].texto}
                    </p>
                  </div>
                </div>
              </div>

              <dl className="mt-6 grid gap-3 rounded-2xl border border-border bg-background/40 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Data</dt>
                  <dd className="mt-0.5 font-medium">{formatarData(reservaCriada.data)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Horário</dt>
                  <dd className="mt-0.5 font-medium">
                    {reservaCriada.hora} • {reservaCriada.duracao_min} min
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Pessoas</dt>
                  <dd className="mt-0.5 font-medium">{reservaCriada.pessoas}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Mesa</dt>
                  <dd className="mt-0.5 font-medium">{reservaCriada.mesa_nome}</dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap gap-3">
                <Button
                  type="button"
                  onClick={() => {
                    setReservaCriada(null);
                    setCodigoConsulta(reservaCriada.codigo);
                    setTelefoneConsulta(telefoneConsulta || "");
                  }}
                >
                  Fazer outra reserva
                </Button>
                <Link to="/">
                  <Button type="button" variant="outline">
                    Voltar ao cardápio
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={enviar}
              className="rounded-3xl border border-border bg-card p-5 sm:p-7"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">Nova reserva</p>
                  <h2 className="mt-1 text-3xl sm:text-4xl">Monte sua reserva</h2>
                </div>
                {!config.reserva_ativa ? (
                  <Badge cor="danger">Reservas online desativadas</Badge>
                ) : (
                  <Badge cor="success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" /> Reservas abertas
                  </Badge>
                )}
              </div>

              {!config.reserva_ativa ? (
                <div className="mt-5 rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-3 text-sm text-foreground/80">
                  As reservas online estão desativadas neste momento. Você ainda pode consultar uma
                  reserva existente ao lado.
                </div>
              ) : (
                <>
                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Data"
                      type="date"
                      obrigatorio
                      min={hoje}
                      max={maxDia}
                      value={data}
                      onChange={(event) => setData(event.target.value)}
                    />
                    <Select
                      label="Quantidade de pessoas"
                      obrigatorio
                      value={String(pessoas)}
                      onChange={(event) => setPessoas(Number(event.target.value))}
                    >
                      {Array.from({ length: maxPessoas }, (_, indice) => indice + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? "pessoa" : "pessoas"}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="mt-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">Horários disponíveis</p>
                        <p className="mt-0.5 text-sm text-foreground/80">
                          {formatarData(data)}
                        </p>
                      </div>
                      {slotsQuery.isFetching ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Atualizando...
                        </span>
                      ) : null}
                    </div>

                    {slotsQuery.isLoading ? (
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                          <Skeleton key={n} className="h-14 rounded-xl" />
                        ))}
                      </div>
                    ) : slotsQuery.isError ? (
                      <p className="mt-4 rounded-xl border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger">
                        Não foi possível carregar os horários. Tente novamente.
                      </p>
                    ) : slots.length === 0 ? (
                      <div className="mt-4">
                        <EstadoVazio
                          titulo="Sem horários para esta data"
                          descricao="Escolha outra data ou verifique os dias de funcionamento no rodapé."
                          icone={<CalendarDays className="h-6 w-6" />}
                        />
                      </div>
                    ) : (
                      <>
                        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {slots.map((slot) => {
                            const selecionado = hora === slot.horario;
                            return (
                              <button
                                key={slot.horario}
                                type="button"
                                disabled={!slot.disponivel}
                                onClick={() => setHora(slot.horario)}
                                className={cn(
                                  "flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-sm transition",
                                  selecionado
                                    ? "border-primary bg-primary text-primary-foreground shadow-[0_10px_30px_-16px_rgba(177,138,74,0.9)]"
                                    : slot.disponivel
                                      ? "border-border bg-background/40 text-foreground hover:border-primary/60 hover:bg-primary/10"
                                      : "cursor-not-allowed border-border/60 bg-secondary/20 text-muted-foreground/50 line-through",
                                )}
                              >
                                <span className="font-semibold tabular-nums">{slot.horario}</span>
                                <span
                                  className={cn(
                                    "mt-0.5 text-[10px] uppercase tracking-[0.1em]",
                                    selecionado
                                      ? "text-primary-foreground/75"
                                      : slot.disponivel
                                        ? "text-muted-foreground"
                                        : "no-underline",
                                  )}
                                >
                                  {slot.disponivel
                                    ? slot.mesas_disponiveis === 1
                                      ? "1 mesa livre"
                                      : `${slot.mesas_disponiveis} mesas livres`
                                    : (MOTIVO_SLOT[slot.motivo ?? ""] ?? "Esgotado")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        {!algumDisponivel ? (
                          <p className="mt-4 rounded-xl border border-gold/25 bg-gold/[0.06] px-4 py-3 text-sm text-foreground/75">
                            Todos os horários desta data estão esgotados ou bloqueados. Escolha outra
                            data.
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>

                  {config.mapa_3d_ativo ? (
                    <div className="mt-6">
                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-muted-foreground">
                            Salão em 3D
                          </p>
                          <p className="mt-0.5 text-sm text-foreground/80">
                            Escolha sua mesa no mapa ou deixe que a casa selecione automaticamente.
                          </p>
                        </div>
                        {mesaSelecionada ? (
                          <Badge cor="accent">
                            {mesaSelecionada.nome} •{" "}
                            {mesaSelecionada.capacidade} {mesaSelecionada.capacidade === 1 ? "lugar" : "lugares"}
                          </Badge>
                        ) : (
                          <span className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                            Seleção opcional
                          </span>
                        )}
                      </div>
                      <div className="mt-3">
                        <Suspense
                          fallback={
                            <Skeleton className="h-[420px] rounded-2xl sm:h-[480px]" />
                          }
                        >
                          <SalaoViewerPublico
                            data={data}
                            hora={hora}
                            pessoas={pessoas}
                            selecionadaId={mesaSelecionada?.id ?? null}
                            onSelecionar={setMesaSelecionada}
                            onReservar={() => {
                              document
                                .getElementById("dados-reserva")
                                ?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }}
                          />
                        </Suspense>
                      </div>
                      {mesaSelecionada ? (
                        <p className="mt-2 flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2 text-xs leading-relaxed text-foreground/75">
                          <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                          Mesa {mesaSelecionada.nome} selecionada para {hora}. Ao confirmar, a
                          disponibilidade e a capacidade serão validadas novamente no servidor.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div id="dados-reserva" className="mt-6 grid scroll-mt-24 gap-4 sm:grid-cols-2">
                    <Input
                      label="Nome completo"
                      obrigatorio
                      autoComplete="name"
                      value={nome}
                      onChange={(event) => setNome(event.target.value)}
                      placeholder="Como devemos chamar você?"
                    />
                    <Input
                      label="Telefone / WhatsApp"
                      obrigatorio
                      autoComplete="tel"
                      value={telefone}
                      onChange={(event) => setTelefone(event.target.value)}
                      placeholder="(77) 99999-9999"
                    />
                    <Input
                      label="E-mail (opcional)"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="voce@exemplo.com"
                    />
                    <Textarea
                      label="Observações (opcional)"
                      value={observacoes}
                      onChange={(event) => setObservacoes(event.target.value)}
                      placeholder="Aniversário, cadeirinha, preferência de local..."
                      className="min-h-[44px] sm:min-h-[110px]"
                    />
                  </div>

                  {erroForm ? (
                    <p className="mt-5 rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm text-danger">
                      {erroForm}
                    </p>
                  ) : null}

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Button type="submit" size="lg" carregando={enviando} disabled={!algumDisponivel}>
                      {mesaSelecionada ? `Reservar ${mesaSelecionada.nome}` : "Confirmar reserva"}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      Ao confirmar, você recebe um código para consultar a reserva.
                    </span>
                  </div>
                </>
              )}
            </form>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-3xl border border-border bg-card p-5 sm:p-6">
            <p className="eyebrow">Consulta</p>
            <h2 className="mt-1 text-2xl">Consultar reserva</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Informe o código recebido na reserva e o telefone cadastrado.
            </p>
            <form onSubmit={buscarReserva} className="mt-4 space-y-3">
              <Input
                label="Código da reserva"
                placeholder="DLV-ABC123"
                value={codigoConsulta}
                onChange={(event) => setCodigoConsulta(event.target.value.toUpperCase())}
              />
              <Input
                label="Telefone"
                placeholder="(77) 99999-9999"
                value={telefoneConsulta}
                onChange={(event) => setTelefoneConsulta(event.target.value)}
              />
              {erroConsulta ? (
                <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroConsulta}</p>
              ) : null}
              <Button type="submit" variant="outline" className="w-full" carregando={consultando}>
                <Search className="h-4 w-4" /> Buscar reserva
              </Button>
            </form>

            {consultada ? (
              <div className="mt-5 rounded-2xl border border-border bg-background/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-gold">{consultada.codigo}</span>
                  <Badge cor={STATUS_RESERVA[consultada.status].cor}>
                    {STATUS_RESERVA[consultada.status].rotulo}
                  </Badge>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {STATUS_RESERVA[consultada.status].texto}
                </p>
                <ul className="mt-3 space-y-2 text-sm">
                  <li className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-gold" /> {formatarData(consultada.data)}
                  </li>
                  <li className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-gold" /> {consultada.hora} •{" "}
                    {consultada.duracao_min} min
                  </li>
                  <li className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-gold" /> {consultada.pessoas}{" "}
                    {consultada.pessoas === 1 ? "pessoa" : "pessoas"} • {consultada.mesa_nome}
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-gold" /> {consultada.cliente_nome}
                  </li>
                </ul>
                {consultada.observacoes ? (
                  <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                    <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                    {consultada.observacoes}
                  </p>
                ) : null}
                <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                  Para cancelar ou reagendar, fale com a equipe do restaurante informando o código{" "}
                  {consultada.codigo}.
                </p>
              </div>
            ) : null}
          </div>

          <div className="rounded-3xl border border-border bg-card p-5 sm:p-6">
            <h3 className="text-xl">Como funciona</h3>
            <ol className="mt-3 space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  1
                </span>
                Escolha data, horário e quantidade de pessoas. Os horários esgotados aparecem
                automaticamente.
              </li>
              <li className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  2
                </span>
                Confirme seus dados e receba o código da reserva na tela.
              </li>
              <li className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  3
                </span>
                Guarde o código. Você pode consultar a situação da reserva quando quiser.
              </li>
            </ol>
            <div className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <p className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-gold" />
                {config.telefone || "Telefone informado no cardápio"}
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-gold" />
                {config.email || "Fale com a equipe pelo WhatsApp ou presencialmente"}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </PublicLayout>
  );
}
