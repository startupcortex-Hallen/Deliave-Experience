import { useMemo } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckSquare,
  ChefHat,
  CircleDollarSign,
  ClipboardList,
  Grid3X3,
  Handshake,
  ReceiptText,
  Settings,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import {
  carregarCrmAtividades,
  carregarCrmDashboard,
  carregarCrmEtapas,
  carregarCrmNegocios,
  concluirCrmAtividade,
} from "@/lib/crm";
import { dataHoraBR, moedaBRL, tempoRelativo } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import { usePerfilAdmin } from "@/hooks/use-admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/")({
  component: CrmDashboardPage,
});

const ORIGEM_LABEL: Record<string, string> = {
  site: "Site",
  reserva: "Reserva",
  whatsapp: "WhatsApp",
  indicacao: "Indicação",
  presencial: "Presencial",
  outro: "Outro",
};

function CrmDashboardPage() {
  useTitulo("CRM — Visão geral");
  const { admin } = usePerfilAdmin();
  const qc = useQueryClient();
  const dashboardQuery = useQuery({
    queryKey: ["crm", "dashboard"],
    queryFn: carregarCrmDashboard,
    refetchInterval: 30_000,
  });
  const negociosQuery = useQuery({
    queryKey: ["crm", "negocios"],
    queryFn: carregarCrmNegocios,
  });
  const atividadesQuery = useQuery({
    queryKey: ["crm", "atividades"],
    queryFn: carregarCrmAtividades,
  });
  const etapasQuery = useQuery({
    queryKey: ["crm", "etapas"],
    queryFn: carregarCrmEtapas,
  });

  const dashboard = dashboardQuery.data;
  const negocios = useMemo(() => negociosQuery.data ?? [], [negociosQuery.data]);
  const atividades = useMemo(() => atividadesQuery.data ?? [], [atividadesQuery.data]);
  const etapas = useMemo(() => etapasQuery.data ?? [], [etapasQuery.data]);

  const porEtapa = useMemo(
    () =>
      etapas
        .filter((etapa) => etapa.ativo)
        .map((etapa) => {
          const lista = negocios.filter((negocio) => negocio.etapa_id === etapa.id);
          return {
            etapa,
            quantidade: lista.length,
            valor: lista.reduce((soma, negocio) => soma + negocio.valor, 0),
          };
        }),
    [etapas, negocios],
  );
  const maiorValor = Math.max(1, ...porEtapa.map((item) => item.valor));

  const pendentes = useMemo(
    () =>
      atividades
        .filter((atividade) => !atividade.concluida)
        .sort((a, b) => {
          const aData = a.data_hora ? new Date(a.data_hora).getTime() : Number.MAX_SAFE_INTEGER;
          const bData = b.data_hora ? new Date(b.data_hora).getTime() : Number.MAX_SAFE_INTEGER;
          return aData - bData;
        }),
    [atividades],
  );
  const atrasadas = pendentes.filter(
    (atividade) => atividade.data_hora && new Date(atividade.data_hora).getTime() < Date.now(),
  ).length;
  const recentes = negocios.slice(0, 5);

  const concluir = async (id: string) => {
    try {
      await concluirCrmAtividade(id, true);
      toast.success("Tarefa concluída.");
      await qc.invalidateQueries({ queryKey: ["crm"] });
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível concluir a tarefa.");
    }
  };

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-20 rounded-2xl" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-32 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  }

  if (dashboardQuery.error || !dashboard) {
    return (
      <EstadoErro
        mensagem={
          dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : "Não foi possível carregar o CRM."
        }
        aoTentarNovamente={() => void dashboardQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Deliave CRM</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Visão geral</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Relacionamento, funil de vendas e operação do salão em um só lugar. Tudo em tempo real.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/crm/negocios">
            <span className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:brightness-95">
              <Handshake className="h-4 w-4" /> Novo negócio
            </span>
          </Link>
          <Link to="/crm/tarefas">
            <span className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm transition hover:bg-secondary/50">
              <CheckSquare className="h-4 w-4" /> Nova tarefa
            </span>
          </Link>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CardMetrica
          rotulo="Pipeline em aberto"
          valor={moedaBRL(dashboard.pipeline_valor)}
          detalhe={`${dashboard.negocios_abertos} negócio(s) em andamento`}
          icone={<Handshake className="h-4 w-4" />}
          destaque
          to="/crm/negocios"
        />
        <CardMetrica
          rotulo="Faturamento hoje"
          valor={moedaBRL(dashboard.faturamento_hoje)}
          detalhe={`${dashboard.pedidos_hoje} pedido(s) hoje • mês ${moedaBRL(dashboard.faturamento_mes)}`}
          icone={<CircleDollarSign className="h-4 w-4" />}
          to="/admin/relatorios"
        />
        <CardMetrica
          rotulo="Clientes"
          valor={String(dashboard.clientes_total)}
          detalhe={`${dashboard.clientes_novos_mes} novo(s) neste mês`}
          icone={<Users className="h-4 w-4" />}
          to="/crm/clientes"
        />
        <CardMetrica
          rotulo="Tarefas pendentes"
          valor={String(dashboard.tarefas_pendentes)}
          detalhe={
            atrasadas > 0 ? `${atrasadas} atrasada(s)` : "Nenhuma atrasada"
          }
          icone={<CheckSquare className="h-4 w-4" />}
          destaque={atrasadas > 0}
          to="/crm/tarefas"
        />
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Operação da casa</p>
            <h2 className="mt-1 text-2xl">Reservas, mesas, cozinha e salão</h2>
          </div>
          <Link
            to="/admin"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            Abrir painel completo <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <MiniOperacao
            to="/admin/reservas"
            icone={<CalendarDays className="h-4 w-4" />}
            rotulo="Reservas hoje"
            valor={String(dashboard.reservas_hoje)}
            detalhe={`${dashboard.reservas_pendentes} pendente(s)`}
          />
          <MiniOperacao
            to="/admin/mesas"
            icone={<Grid3X3 className="h-4 w-4" />}
            rotulo="Mesas"
            valor={`${dashboard.mesas_livres}/${dashboard.mesas_total}`}
            detalhe={`${dashboard.mesas_ocupadas} ocupada(s) agora`}
          />
          <MiniOperacao
            to="/admin/comandas"
            icone={<ClipboardList className="h-4 w-4" />}
            rotulo="Comandas abertas"
            valor={String(dashboard.comandas_abertas)}
            detalhe="Atendimento no salão"
          />
          <MiniOperacao
            to="/admin/cozinha"
            icone={<ChefHat className="h-4 w-4" />}
            rotulo="Cozinha"
            valor={String(dashboard.cozinha_pendente)}
            detalhe="Pedidos em preparo"
          />
          <MiniOperacao
            to="/admin/pedidos"
            icone={<ReceiptText className="h-4 w-4" />}
            rotulo="Pedidos hoje"
            valor={String(dashboard.pedidos_hoje)}
            detalhe={moedaBRL(dashboard.faturamento_hoje)}
          />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Funil de relacionamento</p>
              <h2 className="mt-1 text-2xl">Negócios por etapa</h2>
            </div>
            <Link
              to="/crm/negocios"
              className="inline-flex items-center gap-1 text-xs text-gold hover:underline"
            >
              Abrir funil <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {porEtapa.length ? (
            <div className="mt-5 space-y-3.5">
              {porEtapa.map(({ etapa, quantidade, valor }) => (
                <div key={etapa.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: etapa.cor }}
                      />
                      <span className="truncate font-medium">{etapa.nome}</span>
                      {etapa.tipo === "ganho" ? <Badge cor="success">Ganho</Badge> : null}
                      {etapa.tipo === "perdido" ? <Badge cor="danger">Perdido</Badge> : null}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {quantidade} • <strong className="text-foreground">{moedaBRL(valor)}</strong>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary/40">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(3, (valor / maiorValor) * 100)}%`,
                        backgroundColor: etapa.cor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-5 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Nenhuma etapa ativa. Configure o funil em Configurações do CRM.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Agenda</p>
              <h2 className="mt-1 text-2xl">Próximas tarefas</h2>
            </div>
            <Badge cor={atrasadas > 0 ? "danger" : "neutral"}>{pendentes.length} aberta(s)</Badge>
          </div>
          <div className="mt-4 space-y-2">
            {pendentes.slice(0, 6).map((atividade) => {
              const atrasada =
                atividade.data_hora &&
                new Date(atividade.data_hora).getTime() < Date.now();
              return (
                <div
                  key={atividade.id}
                  className="flex items-start gap-3 rounded-xl border border-border bg-background/35 px-3 py-2.5"
                >
                  <button
                    type="button"
                    aria-label={`Concluir ${atividade.titulo}`}
                    onClick={() => void concluir(atividade.id)}
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-border text-transparent transition hover:border-success hover:text-success"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{atividade.titulo}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                      <span className="capitalize">{atividade.tipo}</span>
                      {atividade.cliente?.nome || atividade.negocio?.titulo ? (
                        <span>• {atividade.cliente?.nome || atividade.negocio?.titulo}</span>
                      ) : null}
                      {atividade.data_hora ? (
                        <span className={cn(atrasada && "text-danger")}>
                          • {dataHoraBR(atividade.data_hora)} ({tempoRelativo(atividade.data_hora)})
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
              );
            })}
            {!pendentes.length ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma tarefa pendente. Crie follow-ups na aba Tarefas.
              </p>
            ) : null}
          </div>
          <Link
            to="/crm/tarefas"
            className="mt-4 inline-flex items-center gap-1 text-xs text-gold hover:underline"
          >
            Ver todas as tarefas <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Movimentações</p>
              <h2 className="mt-1 text-2xl">Negócios recentes</h2>
            </div>
            <Link
              to="/crm/negocios"
              className="inline-flex items-center gap-1 text-xs text-gold hover:underline"
            >
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-4 space-y-2">
            {recentes.map((negocio) => (
              <div
                key={negocio.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/35 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{negocio.titulo}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {negocio.cliente?.nome || negocio.contato_nome || "Sem contato"} •{" "}
                    {ORIGEM_LABEL[negocio.origem] ?? negocio.origem} •{" "}
                    {tempoRelativo(negocio.updated_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-gold">
                    {moedaBRL(negocio.valor)}
                  </span>
                  <span
                    className="rounded-full px-2.5 py-1 text-[10px] font-medium"
                    style={{
                      backgroundColor: `${negocio.etapa?.cor ?? "#B18A4A"}22`,
                      color: negocio.etapa?.cor ?? "#B18A4A",
                    }}
                  >
                    {negocio.etapa?.nome ?? "Etapa"}
                  </span>
                </div>
              </div>
            ))}
            {!recentes.length ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhum negócio cadastrado ainda. Comece criando uma oportunidade no funil.
              </p>
            ) : null}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div>
            <p className="eyebrow">Controle total</p>
            <h2 className="mt-1 text-2xl">Atalhos da gestão</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Atalho to="/admin/reservas" icone={<CalendarDays className="h-4 w-4" />} rotulo="Reservas e bloqueios" />
            <Atalho to="/admin/mesas" icone={<Grid3X3 className="h-4 w-4" />} rotulo="Mapa de mesas" />
            <Atalho to="/admin/comandas" icone={<ClipboardList className="h-4 w-4" />} rotulo="Comandas & garçom" />
            <Atalho to="/admin/cozinha" icone={<ChefHat className="h-4 w-4" />} rotulo="Painel da cozinha" />
            <Atalho to="/admin/relatorios" icone={<BarChart3 className="h-4 w-4" />} rotulo="Relatórios" />
            <Atalho to="/admin/configuracoes" icone={<Settings className="h-4 w-4" />} rotulo="Configurações" />
            <Atalho to="/crm/clientes" icone={<Users className="h-4 w-4" />} rotulo="Clientes 360º" />
            <Atalho to="/crm/tarefas" icone={<CheckSquare className="h-4 w-4" />} rotulo="Tarefas e follow-ups" />
            {admin ? (
              <Atalho to="/admin/equipe" icone={<TrendingUp className="h-4 w-4" />} rotulo="Equipe e acessos" />
            ) : null}
            <Atalho to="/admin/pedidos" icone={<ReceiptText className="h-4 w-4" />} rotulo="Pedidos" />
          </div>
        </section>
      </div>
    </div>
  );
}

function CardMetrica({
  rotulo,
  valor,
  detalhe,
  icone,
  destaque,
  to,
}: {
  rotulo: string;
  valor: string;
  detalhe: string;
  icone: React.ReactNode;
  destaque?: boolean;
  to: string;
}) {
  return (
    <Link
      to={to as "/crm"}
      className={cn(
        "block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40",
        destaque && "border-primary/30 bg-primary/[0.05]",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{rotulo}</p>
        <span className={cn("text-muted-foreground", destaque && "text-primary")}>{icone}</span>
      </div>
      <p className={cn("mt-2 text-3xl font-semibold tabular-nums", destaque && "text-primary")}>
        {valor}
      </p>
      <p className="mt-1 text-[11px] text-muted-foreground">{detalhe}</p>
    </Link>
  );
}

function MiniOperacao({
  to,
  icone,
  rotulo,
  valor,
  detalhe,
}: {
  to: string;
  icone: React.ReactNode;
  rotulo: string;
  valor: string;
  detalhe: string;
}) {
  return (
    <Link
      to={to as "/admin"}
      className="rounded-xl border border-border bg-background/35 p-3 transition hover:border-primary/40 hover:bg-primary/[0.04]"
    >
      <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        <span className="text-gold">{icone}</span> {rotulo}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{valor}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{detalhe}</p>
    </Link>
  );
}

function Atalho({
  to,
  icone,
  rotulo,
}: {
  to: string;
  icone: React.ReactNode;
  rotulo: string;
}) {
  return (
    <Link
      to={to as "/admin"}
      className="flex items-center gap-2.5 rounded-xl border border-border bg-background/35 px-3 py-2.5 text-sm transition hover:border-primary/40 hover:bg-primary/[0.04]"
    >
      <span className="text-gold">{icone}</span>
      <span className="truncate">{rotulo}</span>
    </Link>
  );
}
