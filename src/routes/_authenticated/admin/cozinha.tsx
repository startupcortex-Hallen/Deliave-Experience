import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChefHat,
  Clock,
  Flame,
  RefreshCw,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/ui";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { adminCozinhaQuery, chaves } from "@/lib/queries";
import { atualizarStatusPedidoRpc, type PedidoCozinha } from "@/lib/operacao";
import { usePerfilAdmin, useRealtimeInvalidate } from "@/hooks/use-admin";
import { horaBR, tempoRelativo } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type { StatusPedido } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/cozinha")({
  component: CozinhaPage,
});

const PONTO_LABEL: Record<string, string> = {
  mal_passado: "Mal passado",
  ao_ponto_para_malpassado: "Ao ponto p/ mal passado",
  ao_ponto: "Ao ponto",
  ao_ponto_para_bem_passado: "Ao ponto p/ bem passado",
  bem_passado: "Bem passado",
};

type StatusCozinha = "novo" | "em_preparo" | "pronto";

const COLUNAS: {
  status: StatusCozinha;
  titulo: string;
  descricao: string;
  destaque: string;
  icone: typeof Flame;
}[] = [
  {
    status: "novo",
    titulo: "Novos",
    descricao: "Aguardando início do preparo",
    destaque: "border-primary/40 bg-primary/[0.06]",
    icone: Flame,
  },
  {
    status: "em_preparo",
    titulo: "Em preparo",
    descricao: "Na chapa, na parrilla ou no forno",
    destaque: "border-orange-400/40 bg-orange-400/[0.06]",
    icone: ChefHat,
  },
  {
    status: "pronto",
    titulo: "Prontos",
    descricao: "Aguardando entrega no salão",
    destaque: "border-success/40 bg-success/[0.06]",
    icone: UtensilsCrossed,
  },
];

function CozinhaPage() {
  useTitulo("Cozinha");
  const { gestao } = usePerfilAdmin();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, isFetching } = useQuery(adminCozinhaQuery);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);

  useRealtimeInvalidate(
    "deliave-admin-cozinha",
    ["deliave_pedidos", "deliave_itens_pedido", "deliave_comandas"],
    [chaves.adminCozinha, chaves.adminPedidos, chaves.adminComandas, chaves.adminMapaMesas],
  );

  const pedidos = useMemo(() => data ?? [], [data]);
  const porStatus = useMemo<Record<StatusCozinha, PedidoCozinha[]>>(
    () => ({
      novo: pedidos.filter((p) => p.status === "novo"),
      em_preparo: pedidos.filter((p) => p.status === "em_preparo"),
      pronto: pedidos.filter((p) => p.status === "pronto"),
    }),
    [pedidos],
  );

  const mudarStatus = async (pedido: PedidoCozinha, status: StatusPedido) => {
    setOcupadoId(pedido.id);
    try {
      await atualizarStatusPedidoRpc(pedido.id, status);
      const rotulo =
        status === "em_preparo"
          ? "em preparo"
          : status === "pronto"
            ? "pronto"
            : status === "entregue"
              ? "entregue"
              : status;
      toast.success(`Pedido #${pedido.numero} marcado como ${rotulo}.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: chaves.adminCozinha }),
        qc.invalidateQueries({ queryKey: chaves.adminPedidos }),
        qc.invalidateQueries({ queryKey: chaves.adminComandas }),
        qc.invalidateQueries({ queryKey: chaves.adminMapaMesas }),
      ]);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar o pedido.");
    } finally {
      setOcupadoId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Cozinha"
        descricao="Acompanhe os pedidos em tempo real, inicie o preparo e avise o salão quando estiverem prontos."
        acao={
          <Button variant="outline" onClick={() => void refetch()} carregando={isFetching}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <Badge cor="accent">{porStatus.novo.length} novo(s)</Badge>
        <Badge cor="danger">{porStatus.em_preparo.length} em preparo</Badge>
        <Badge cor="success">{porStatus.pronto.length} pronto(s)</Badge>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-success" /> Atualização
          automática ativa
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div key={n} className="space-y-3">
              <Skeleton className="h-14 rounded-2xl" />
              <Skeleton className="h-44 rounded-2xl" />
            </div>
          ))}
        </div>
      ) : error || !data ? (
        <EstadoErro
          mensagem={error instanceof Error ? error.message : "Não foi possível carregar os pedidos."}
          aoTentarNovamente={() => void refetch()}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUNAS.map((coluna) => {
            const Icone = coluna.icone;
            const lista = porStatus[coluna.status];
            return (
              <section
                key={coluna.status}
                className={cn("rounded-2xl border p-3 sm:p-4", coluna.destaque)}
              >
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-2xl leading-none">
                      <Icone className="h-5 w-5 text-gold" /> {coluna.titulo}
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">{coluna.descricao}</p>
                  </div>
                  <span className="grid h-8 min-w-8 place-items-center rounded-full border border-border bg-background/50 px-2 text-sm font-semibold tabular-nums">
                    {lista.length}
                  </span>
                </header>

                <div className="mt-4 space-y-3">
                  {lista.length ? (
                    lista.map((pedido) => (
                      <article
                        key={pedido.id}
                        className="rounded-2xl border border-border bg-card p-4 shadow-[0_18px_40px_-32px_rgba(0,0,0,0.9)]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-lg font-semibold leading-none">
                              Pedido #{pedido.numero}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {pedido.modalidade === "mesa"
                                ? `${pedido.mesa_nome ? `Mesa ${pedido.mesa_nome}` : "Mesa"}${
                                    pedido.comanda_numero ? ` • Comanda #${pedido.comanda_numero}` : ""
                                  }`
                                : pedido.modalidade === "delivery"
                                  ? "Entrega"
                                  : "Retirada"}
                              {pedido.origem === "site" ? " • Site" : " • Salão"}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" />
                              {tempoRelativo(pedido.created_at)}
                            </span>
                            <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground/80">
                              {horaBR(pedido.created_at)}
                            </p>
                          </div>
                        </div>

                        {pedido.observacoes ? (
                          <p className="mt-2 rounded-lg border border-gold/25 bg-gold/[0.08] px-3 py-2 text-xs text-foreground/85">
                            Observação: {pedido.observacoes}
                          </p>
                        ) : null}

                        <ul className="mt-3 space-y-2">
                          {pedido.itens.map((item) => (
                            <li
                              key={item.id}
                              className="rounded-xl border border-border/70 bg-background/40 px-3 py-2"
                            >
                              <p className="text-sm font-medium">
                                <span className="text-gold">{item.quantidade}×</span> {item.nome}
                              </p>
                              <div className="mt-1 flex flex-wrap gap-1.5">
                                {item.ponto_carne ? (
                                  <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-gold">
                                    {PONTO_LABEL[item.ponto_carne] ?? item.ponto_carne}
                                  </span>
                                ) : null}
                                {item.adicionais.map((adicional) => (
                                  <span
                                    key={adicional.id}
                                    className="rounded-full border border-border bg-secondary/40 px-2 py-0.5 text-[10px] text-muted-foreground"
                                  >
                                    + {adicional.nome}
                                  </span>
                                ))}
                              </div>
                              {item.observacao ? (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  Obs.: {item.observacao}
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {coluna.status === "novo" ? (
                            <Button
                              size="sm"
                              className="w-full"
                              onClick={() => void mudarStatus(pedido, "em_preparo")}
                              carregando={ocupadoId === pedido.id}
                            >
                              <Flame className="h-3.5 w-3.5" /> Iniciar preparo
                            </Button>
                          ) : null}
                          {coluna.status === "em_preparo" ? (
                            <Button
                              size="sm"
                              className="w-full"
                              onClick={() => void mudarStatus(pedido, "pronto")}
                              carregando={ocupadoId === pedido.id}
                            >
                              <ChefHat className="h-3.5 w-3.5" /> Marcar como pronto
                            </Button>
                          ) : null}
                          {coluna.status === "pronto" && pedido.modalidade === "mesa" && gestao ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="w-full"
                              onClick={() => void mudarStatus(pedido, "entregue")}
                              carregando={ocupadoId === pedido.id}
                            >
                              <UtensilsCrossed className="h-3.5 w-3.5" /> Marcar entregue
                            </Button>
                          ) : null}
                          {coluna.status === "pronto" && pedido.modalidade !== "mesa" ? (
                            <p className="w-full text-center text-[11px] text-muted-foreground">
                              Pedido pronto para entrega/retirada.
                            </p>
                          ) : null}
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                      Nenhum pedido nesta etapa.
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
