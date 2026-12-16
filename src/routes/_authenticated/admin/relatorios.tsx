import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Clock,
  ReceiptText,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { AdminPageHeader, AdminSection, StatCard } from "@/components/admin/ui";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { carregarDadosRelatorios } from "@/lib/operacao";
import { dataBR, moedaBRL } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type { StatusReserva } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/relatorios")({
  component: RelatoriosPage,
});

const STATUS_RESERVA_ROTULO: Record<StatusReserva, string> = {
  pendente: "Pendentes",
  confirmada: "Confirmadas",
  cancelada: "Canceladas",
  concluida: "Concluídas",
};

function chaveDia(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function rotuloDia(chave: string): string {
  const [ano, mes, dia] = chave.split("-");
  if (!ano || !mes || !dia) return chave;
  return `${dia}/${mes}`;
}

function RelatoriosPage() {
  useTitulo("Relatórios");
  const [dias, setDias] = useState(30);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["admin", "relatorios", dias],
    queryFn: () => carregarDadosRelatorios(dias),
    refetchInterval: 60_000,
  });

  const metricas = useMemo(() => {
    if (!data) return null;
    const validos = data.pedidos.filter((p) => p.status !== "cancelado");
    const faturamento = validos.reduce((soma, p) => soma + p.total, 0);
    const ticket = validos.length ? faturamento / validos.length : 0;
    const cancelados = data.pedidos.filter((p) => p.status === "cancelado").length;

    const porDia = new Map<string, { total: number; pedidos: number }>();
    for (const pedido of validos) {
      const chave = chaveDia(pedido.created_at);
      const atual = porDia.get(chave) ?? { total: 0, pedidos: 0 };
      atual.total += pedido.total;
      atual.pedidos += 1;
      porDia.set(chave, atual);
    }
    const serie = [...porDia.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dia, valor]) => ({ dia, ...valor }));

    const porOrigem = new Map<string, { total: number; pedidos: number }>();
    for (const pedido of validos) {
      const chave =
        pedido.modalidade === "mesa"
          ? "Mesa"
          : pedido.modalidade === "delivery"
            ? "Entrega"
            : "Retirada";
      const atual = porOrigem.get(chave) ?? { total: 0, pedidos: 0 };
      atual.total += pedido.total;
      atual.pedidos += 1;
      porOrigem.set(chave, atual);
    }

    const porPagamento = new Map<string, { total: number; pedidos: number }>();
    for (const pedido of validos) {
      const chave =
        pedido.forma_pagamento === "pix"
          ? "PIX"
          : pedido.forma_pagamento === "cartao"
            ? "Cartão"
            : "Dinheiro";
      const atual = porPagamento.get(chave) ?? { total: 0, pedidos: 0 };
      atual.total += pedido.total;
      atual.pedidos += 1;
      porPagamento.set(chave, atual);
    }

    const produtos = new Map<string, { quantidade: number; receita: number }>();
    for (const pedido of validos) {
      for (const item of pedido.itens) {
        const atual = produtos.get(item.nome) ?? { quantidade: 0, receita: 0 };
        atual.quantidade += item.quantidade;
        atual.receita += item.preco_unitario * item.quantidade;
        produtos.set(item.nome, atual);
      }
    }
    const topProdutos = [...produtos.entries()]
      .sort((a, b) => b[1].receita - a[1].receita)
      .slice(0, 8)
      .map(([nome, valor]) => ({ nome, ...valor }));

    const reservasPorStatus: Record<StatusReserva, number> = {
      pendente: 0,
      confirmada: 0,
      cancelada: 0,
      concluida: 0,
    };
    for (const reserva of data.reservas) reservasPorStatus[reserva.status] += 1;

    const pagamentosAprovados = data.pagamentos.filter((p) => p.status === "aprovado");
    const totalPagamentos = pagamentosAprovados.reduce((soma, p) => soma + p.valor, 0);

    return {
      faturamento,
      ticket,
      pedidos: validos.length,
      cancelados,
      serie,
      porOrigem: [...porOrigem.entries()].map(([rotulo, valor]) => ({ rotulo, ...valor })),
      porPagamento: [...porPagamento.entries()].map(([rotulo, valor]) => ({ rotulo, ...valor })),
      topProdutos,
      reservasPorStatus,
      totalReservas: data.reservas.length,
      reservasPessoas: data.reservas
        .filter((r) => r.status !== "cancelada")
        .reduce((soma, r) => soma + r.pessoas, 0),
      totalPagamentos,
    };
  }, [data]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-64" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  }

  if (error || !data || !metricas) {
    return (
      <EstadoErro
        mensagem={error instanceof Error ? error.message : "Não foi possível carregar os relatórios."}
        aoTentarNovamente={() => void refetch()}
      />
    );
  }

  const maxDia = Math.max(1, ...metricas.serie.map((item) => item.total));
  const maxProduto = Math.max(1, ...metricas.topProdutos.map((item) => item.receita));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Relatórios"
        descricao={`Faturamento, pedidos, reservas e itens mais vendidos nos últimos ${dias} dias.`}
        acao={
          <>
            <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
              {[7, 30, 90].map((opcao) => (
                <button
                  key={opcao}
                  type="button"
                  onClick={() => setDias(opcao)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium transition",
                    dias === opcao
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opcao} dias
                </button>
              ))}
            </div>
            <Button variant="outline" onClick={() => void refetch()} carregando={isFetching}>
              <RefreshCw className="h-4 w-4" /> Atualizar
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          rotulo="Faturamento"
          valor={moedaBRL(metricas.faturamento)}
          detalhe={`${metricas.pedidos} pedido(s) não cancelado(s)`}
          icone={<CircleDollarSign className="h-4 w-4" />}
          destaque
        />
        <StatCard
          rotulo="Ticket médio"
          valor={moedaBRL(metricas.ticket)}
          detalhe="Por pedido"
          icone={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          rotulo="Reservas"
          valor={String(metricas.totalReservas)}
          detalhe={`${metricas.reservasPessoas} pessoa(s) (exceto canceladas)`}
          icone={<CalendarDays className="h-4 w-4" />}
        />
        <StatCard
          rotulo="Pagamentos registrados"
          valor={moedaBRL(metricas.totalPagamentos)}
          detalhe={`${data.pagamentos.filter((p) => p.status === "aprovado").length} aprovado(s)`}
          icone={<ReceiptText className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
        <AdminSection
          titulo="Faturamento por dia"
          descricao="Pedidos não cancelados, incluindo salão, entrega e retirada."
        >
          {metricas.serie.length ? (
            <div className="space-y-2.5">
              {metricas.serie.map((item) => (
                <div key={item.dia} className="flex items-center gap-3">
                  <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {rotuloDia(item.dia)}
                  </span>
                  <div className="h-6 flex-1 overflow-hidden rounded-full bg-secondary/40">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#70452F] to-[#B18A4A]"
                      style={{ width: `${Math.max(4, (item.total / maxDia) * 100)}%` }}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-right text-xs font-medium tabular-nums">
                    {moedaBRL(item.total)}
                  </span>
                  <span className="hidden w-16 shrink-0 text-right text-[11px] text-muted-foreground sm:block">
                    {item.pedidos} ped.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Nenhum pedido registrado neste período.
            </p>
          )}
        </AdminSection>

        <div className="space-y-5">
          <AdminSection titulo="Pedidos por origem">
            <div className="space-y-3">
              {metricas.porOrigem.length ? (
                metricas.porOrigem.map((item) => (
                  <div key={item.rotulo} className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium">{item.rotulo}</p>
                      <p className="text-xs text-muted-foreground">{item.pedidos} pedido(s)</p>
                    </div>
                    <span className="tabular-nums">{moedaBRL(item.total)}</span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Sem pedidos no período.</p>
              )}
            </div>
          </AdminSection>

          <AdminSection titulo="Formas de pagamento">
            <div className="space-y-3">
              {metricas.porPagamento.length ? (
                metricas.porPagamento.map((item) => (
                  <div key={item.rotulo} className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium">{item.rotulo}</p>
                      <p className="text-xs text-muted-foreground">{item.pedidos} pedido(s)</p>
                    </div>
                    <span className="tabular-nums">{moedaBRL(item.total)}</span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Sem pedidos no período.</p>
              )}
            </div>
          </AdminSection>

          <AdminSection titulo="Reservas por status">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(metricas.reservasPorStatus) as StatusReserva[]).map((status) => (
                <Badge
                  key={status}
                  cor={
                    status === "confirmada"
                      ? "success"
                      : status === "pendente"
                        ? "accent"
                        : status === "cancelada"
                          ? "danger"
                          : "neutral"
                  }
                >
                  {STATUS_RESERVA_ROTULO[status]}: {metricas.reservasPorStatus[status]}
                </Badge>
              ))}
            </div>
            {data.reservas.length ? (
              <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
                {data.reservas.slice(0, 5).map((reserva) => (
                  <li
                    key={reserva.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/30 px-3 py-2"
                  >
                    <span className="truncate">
                      {dataBR(`${reserva.data}T12:00:00`)} • {reserva.hora} •{" "}
                      {reserva.cliente_nome}
                    </span>
                    <span className="shrink-0">{reserva.pessoas} pes.</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </AdminSection>
        </div>
      </div>

      <AdminSection
        titulo="Itens mais vendidos"
        descricao="Receita por item nos pedidos não cancelados."
      >
        {metricas.topProdutos.length ? (
          <div className="space-y-3">
            {metricas.topProdutos.map((item, indice) => (
              <div key={item.nome} className="flex items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  {indice + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{item.nome}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {item.quantidade} un. • {moedaBRL(item.receita)}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary/40">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(4, (item.receita / maxProduto) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            Nenhum item vendido neste período.
          </p>
        )}
      </AdminSection>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
          <Users className="h-4 w-4 text-gold" />
          <span>
            <strong>{metricas.reservasPessoas}</strong> pessoas em reservas ativas
          </span>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
          <Clock className="h-4 w-4 text-gold" />
          <span>
            <strong>{metricas.cancelados}</strong> pedido(s) cancelado(s)
          </span>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
          <BarChart3 className="h-4 w-4 text-gold" />
          <span>
            Período de <strong>{dias} dias</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
