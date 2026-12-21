import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Boxes, RefreshCw, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader, AdminSection, StatCard } from "@/components/admin/ui";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { adminProdutosQuery, chaves } from "@/lib/queries";
import {
  ajustarEstoque,
  carregarMovimentacoesEstoque,
  type MovimentacaoEstoque,
} from "@/lib/crm-extra";
import { estoqueBaixo, rotuloEstoque } from "@/lib/stock";
import { dataHoraBR, moedaBRL } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type { Produto } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/estoque")({
  component: EstoquePage,
});

const TIPO_LABEL: Record<string, string> = {
  venda: "Venda",
  venda_combo: "Venda de combo",
  cancelamento: "Cancelamento",
  cancelamento_combo: "Cancelamento de combo",
  entrada: "Entrada",
  saida: "Saída",
  ajuste: "Ajuste",
};

function EstoquePage() {
  useTitulo("Estoque");
  const qc = useQueryClient();
  const produtosQuery = useQuery(adminProdutosQuery);
  const movQuery = useQuery({
    queryKey: ["admin", "estoque-movimentacoes"],
    queryFn: carregarMovimentacoesEstoque,
    refetchInterval: 20_000,
  });
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "controlados" | "baixo" | "sem">("todos");
  const [ajustando, setAjustando] = useState<Produto | null>(null);

  const produtos = produtosQuery.data?.produtos ?? [];
  const movimentos = movQuery.data ?? [];

  const controlados = produtos.filter((p) => p.estoque != null);
  const baixos = controlados.filter((p) => estoqueBaixo(p.estoque));
  const sem = controlados.filter((p) => (p.estoque ?? 0) <= 0);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtos.filter((p) => {
      if (filtro === "controlados" && p.estoque == null) return false;
      if (filtro === "baixo" && !estoqueBaixo(p.estoque)) return false;
      if (filtro === "sem" && (p.estoque ?? 1) > 0) return false;
      if (!termo) return true;
      return p.nome.toLowerCase().includes(termo);
    });
  }, [produtos, busca, filtro]);

  const invalidar = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.adminProdutos }),
      qc.invalidateQueries({ queryKey: chaves.adminDashboard }),
      qc.invalidateQueries({ queryKey: ["admin", "estoque-movimentacoes"] }),
    ]);
  };

  if (produtosQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-72" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  }

  if (produtosQuery.error) {
    return (
      <EstadoErro
        mensagem={produtosQuery.error instanceof Error ? produtosQuery.error.message : "Não foi possível carregar o estoque."}
        aoTentarNovamente={() => void produtosQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Estoque"
        descricao="Controle por produto com baixa automática de vendas e combos, ajustes com motivo e histórico completo de movimentações."
        acao={
          <Button variant="outline" onClick={() => void movQuery.refetch()} carregando={movQuery.isFetching}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard rotulo="Produtos controlados" valor={String(controlados.length)} detalhe={`${produtos.length} produtos no cardápio`} icone={<Boxes className="h-4 w-4" />} />
        <StatCard rotulo="Estoque baixo" valor={String(baixos.length)} detalhe="5 unidades ou menos" icone={<TriangleAlert className="h-4 w-4" />} destaque={baixos.length > 0} />
        <StatCard rotulo="Sem estoque" valor={String(sem.length)} detalhe="Venda bloqueada automaticamente" icone={<TriangleAlert className="h-4 w-4" />} destaque={sem.length > 0} />
        <StatCard rotulo="Movimentações" valor={String(movimentos.length)} detalhe="Últimos registros" icone={<SlidersHorizontal className="h-4 w-4" />} />
      </div>

      <AdminSection
        titulo="Produtos"
        descricao="Produtos sem estoque definido ficam ilimitados. Ao definir uma quantidade, a baixa passa a ser automática (inclusive componentes de combos)."
      >
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["todos", "Todos"],
              ["controlados", "Controlados"],
              ["baixo", "Estoque baixo"],
              ["sem", "Sem estoque"],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setFiltro(valor)}
              className={cn(
                "rounded-full border px-3.5 py-2 text-xs font-medium transition",
                filtro === valor
                  ? "border-primary/45 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {rotulo}
            </button>
          ))}
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar produto..."
            className="ml-auto h-9 min-w-[200px] flex-1 rounded-lg border border-input bg-card px-3 text-sm focus:border-primary focus:outline-none sm:max-w-xs"
          />
        </div>

        <div className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
          {filtrados.map((produto) => (
            <div key={produto.id} className="flex flex-wrap items-center justify-between gap-3 bg-background/35 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{produto.nome}</p>
                <p className="text-[11px] text-muted-foreground">
                  {produto.estoque == null
                    ? "Estoque ilimitado"
                    : `${rotuloEstoque(produto.estoque)} • ${moedaBRL(produto.preco)}`}
                  {!produto.disponivel ? " • indisponível" : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {produto.estoque != null ? (
                  <Badge cor={produto.estoque <= 0 ? "danger" : estoqueBaixo(produto.estoque) ? "accent" : "success"}>
                    {produto.estoque} un.
                  </Badge>
                ) : (
                  <Badge cor="neutral">Ilimitado</Badge>
                )}
                <Button size="sm" variant="outline" onClick={() => setAjustando(produto)}>
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Ajustar
                </Button>
              </div>
            </div>
          ))}
          {!filtrados.length ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhum produto encontrado.</p>
          ) : null}
        </div>
      </AdminSection>

      <AdminSection titulo="Movimentações recentes" descricao="Vendas, combos, cancelamentos, entradas, saídas e ajustes manuais.">
        {movQuery.isLoading ? (
          <div className="space-y-2">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-14 rounded-xl" />)}</div>
        ) : movQuery.error ? (
          <EstadoErro mensagem={movQuery.error instanceof Error ? movQuery.error.message : "Não foi possível carregar as movimentações."} aoTentarNovamente={() => void movQuery.refetch()} />
        ) : movimentos.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th className="py-2 pr-3">Produto</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">Qtd.</th>
                  <th className="py-2 pr-3">Saldo</th>
                  <th className="py-2 pr-3">Motivo</th>
                  <th className="py-2">Quando</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {movimentos.slice(0, 100).map((mov: MovimentacaoEstoque) => (
                  <tr key={mov.id}>
                    <td className="py-2.5 pr-3 font-medium">{mov.produto_nome ?? "Produto"}</td>
                    <td className="py-2.5 pr-3"><Badge cor={mov.delta < 0 ? "danger" : mov.delta > 0 ? "success" : "neutral"}>{TIPO_LABEL[mov.tipo] ?? mov.tipo}</Badge></td>
                    <td className={cn("py-2.5 pr-3 inline-flex items-center gap-1 font-semibold tabular-nums", mov.delta < 0 ? "text-danger" : "text-success")}>
                      {mov.delta < 0 ? <ArrowDown className="h-3.5 w-3.5" /> : mov.delta > 0 ? <ArrowUp className="h-3.5 w-3.5" /> : null}
                      {mov.delta > 0 ? `+${mov.delta}` : mov.delta}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground tabular-nums">{mov.saldo_anterior} → {mov.saldo_novo}</td>
                    <td className="max-w-[220px] truncate py-2.5 pr-3 text-xs text-muted-foreground">{mov.motivo || "—"}</td>
                    <td className="whitespace-nowrap py-2.5 text-xs text-muted-foreground">{dataHoraBR(mov.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhuma movimentação registrada ainda. Vendas, cancelamentos e ajustes aparecem aqui.
          </p>
        )}
      </AdminSection>

      <Modal
        aberto={Boolean(ajustando)}
        aoFechar={() => setAjustando(null)}
        titulo={`Ajustar estoque — ${ajustando?.nome ?? ""}`}
        descricao="Informe a nova quantidade total e o motivo. O sistema registra entrada, saída ou ajuste no histórico."
        largura="max-w-md"
      >
        {ajustando ? (
          <FormAjuste
            produto={ajustando}
            aoConcluir={async () => {
              setAjustando(null);
              await invalidar();
            }}
            aoCancelar={() => setAjustando(null)}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function FormAjuste({
  produto,
  aoConcluir,
  aoCancelar,
}: {
  produto: Produto;
  aoConcluir: () => Promise<void>;
  aoCancelar: () => void;
}) {
  const [quantidade, setQuantidade] = useState(String(produto.estoque ?? 0));
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    const novo = Math.floor(Number(quantidade));
    if (!Number.isFinite(novo) || novo < 0) return setErro("Informe uma quantidade válida (0 ou mais).");
    setSalvando(true);
    try {
      await ajustarEstoque(produto.id, novo, motivo || "Ajuste manual de estoque");
      toast.success(`Estoque de ${produto.nome} atualizado para ${novo}.`);
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ajustar o estoque.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={salvar} className="space-y-4">
      <p className="rounded-xl border border-border bg-background/35 px-3 py-2 text-xs text-muted-foreground">
        Saldo atual: <strong className="text-foreground">{produto.estoque == null ? "ilimitado" : `${produto.estoque} un.`}</strong>
      </p>
      <Input
        label="Novo estoque total (unidades)"
        type="number"
        min={0}
        obrigatorio
        value={quantidade}
        onChange={(event) => setQuantidade(event.target.value)}
      />
      <Textarea
        label="Motivo (opcional)"
        value={motivo}
        onChange={(event) => setMotivo(event.target.value)}
        placeholder="Ex.: compra de fornecedor, perda, contagem de inventário..."
        className="min-h-[70px]"
      />
      {erro ? <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erro}</p> : null}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" onClick={aoCancelar} disabled={salvando}>Cancelar</Button>
        <Button type="submit" carregando={salvando}>Salvar ajuste</Button>
      </div>
    </form>
  );
}
