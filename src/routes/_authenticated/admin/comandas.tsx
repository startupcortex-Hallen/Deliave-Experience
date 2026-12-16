import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Clock,
  Minus,
  Plus,
  ReceiptText,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader, AdminSection } from "@/components/admin/ui";
import { StatusPedidoBadge } from "@/components/admin/status";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  adminComandaDetalheQuery,
  adminComandasQuery,
  adminMapaMesasQuery,
  cardapioQuery,
  chaves,
} from "@/lib/queries";
import {
  abrirComanda,
  atualizarStatusPedidoRpc,
  cancelarComanda,
  enviarPedidoComanda,
  fecharComanda,
  type ItemPedidoComanda,
} from "@/lib/operacao";
import { usePerfilAdmin, useRealtimeInvalidate } from "@/hooks/use-admin";
import { dataHoraBR, horaBR, moedaBRL, tempoRelativo } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type {
  Adicional,
  CardapioPublico,
  Comanda,
  MapaMesa,
  Pedido,
  PontoCarne,
  Produto,
  StatusMesa,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/comandas")({
  validateSearch: (search: Record<string, unknown>): { mesa?: string } => {
    const resultado: { mesa?: string } = {};
    if (typeof search.mesa === "string" && search.mesa) resultado.mesa = search.mesa;
    return resultado;
  },
  component: ComandasPage,
});

const PONTO_CARNE: { valor: PontoCarne; rotulo: string }[] = [
  { valor: "mal_passado", rotulo: "Mal passado" },
  { valor: "ao_ponto_para_malpassado", rotulo: "Ao ponto para mal passado" },
  { valor: "ao_ponto", rotulo: "Ao ponto" },
  { valor: "ao_ponto_para_bem_passado", rotulo: "Ao ponto para bem passado" },
  { valor: "bem_passado", rotulo: "Bem passado" },
];

const PONTO_CARNE_LABEL: Record<string, string> = Object.fromEntries(
  PONTO_CARNE.map((item) => [item.valor, item.rotulo]),
);

const FORMAS_PAGAMENTO_COMANDA = [
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "pix", rotulo: "PIX" },
  { valor: "cartao", rotulo: "Cartão" },
  { valor: "transferencia", rotulo: "Transferência" },
];

const STATUS_MESA_COR: Record<StatusMesa, "success" | "accent" | "danger" | "neutral"> = {
  livre: "success",
  reservada: "accent",
  ocupada: "danger",
  bloqueada: "neutral",
};

const STATUS_MESA_ROTULO: Record<StatusMesa, string> = {
  livre: "Livre",
  reservada: "Reservada",
  ocupada: "Ocupada",
  bloqueada: "Bloqueada",
};

type ItemNovo = {
  key: string;
  produto_id?: string;
  combo_id?: string;
  nome: string;
  precoUnitario: number;
  quantidade: number;
  adicionaisIds: string[];
  adicionaisNomes: string[];
  pontoCarne: PontoCarne | null;
  observacao: string;
};

function precoProduto(produto: Produto): number {
  return produto.preco_promocional != null && produto.preco_promocional < produto.preco
    ? produto.preco_promocional
    : produto.preco;
}

function ComandasPage() {
  useTitulo("Comandas & Garçom");
  const search = Route.useSearch();
  const { gestao } = usePerfilAdmin();
  const qc = useQueryClient();
  const [mesaSelecionadaId, setMesaSelecionadaId] = useState<string>(search.mesa ?? "");

  useEffect(() => {
    if (search.mesa) setMesaSelecionadaId(search.mesa);
  }, [search.mesa]);

  const mapaQuery = useQuery(adminMapaMesasQuery);
  const comandasQuery = useQuery(adminComandasQuery);
  const cardapioQueryResult = useQuery(cardapioQuery);

  useRealtimeInvalidate(
    "deliave-admin-comandas",
    ["deliave_comandas", "deliave_pedidos", "deliave_itens_pedido", "deliave_mesas"],
    [chaves.adminComandas, chaves.adminComandaDetalhe, chaves.adminMapaMesas, chaves.adminCozinha],
  );

  const mesas = useMemo(
    () => [...(mapaQuery.data ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [mapaQuery.data],
  );
  const mesaSelecionada = mesas.find((mesa) => mesa.id === mesaSelecionadaId) ?? null;
  const comandaAberta = (comandasQuery.data ?? []).find(
    (comanda) => comanda.mesa_id === mesaSelecionadaId && comanda.status === "aberta",
  );
  const detalheQuery = useQuery({
    ...adminComandaDetalheQuery(comandaAberta?.id ?? ""),
    enabled: Boolean(comandaAberta?.id),
  });
  const comanda = detalheQuery.data ?? null;

  const invalidarTudo = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.adminComandas }),
      qc.invalidateQueries({ queryKey: chaves.adminComandaDetalhe }),
      qc.invalidateQueries({ queryKey: chaves.adminMapaMesas }),
      qc.invalidateQueries({ queryKey: chaves.adminCozinha }),
      qc.invalidateQueries({ queryKey: chaves.adminPedidos }),
    ]);
  };

  const selecionarMesa = (id: string) => {
    setMesaSelecionadaId(id);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Comandas & Garçom"
        descricao="Selecione a mesa, abra a comanda, envie os pedidos para a cozinha e acompanhe a preparação até o fechamento."
      />

      <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
        <aside className="space-y-3">
          <AdminSection
            titulo="Mesas"
            descricao="Status atualizado automaticamente."
            className="p-4 sm:p-5"
          >
            {mapaQuery.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2, 3].map((n) => (
                  <Skeleton key={n} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : mapaQuery.error ? (
              <p className="text-sm text-danger">
                {mapaQuery.error instanceof Error
                  ? mapaQuery.error.message
                  : "Não foi possível carregar as mesas."}
              </p>
            ) : mesas.length ? (
              <div className="space-y-2">
                {mesas.map((mesa) => {
                  const selecionada = mesa.id === mesaSelecionadaId;
                  return (
                    <button
                      key={mesa.id}
                      type="button"
                      onClick={() => selecionarMesa(mesa.id)}
                      className={cn(
                        "w-full rounded-xl border px-3 py-2.5 text-left transition",
                        selecionada
                          ? "border-primary/60 bg-primary/10"
                          : "border-border bg-background/35 hover:border-primary/40 hover:bg-secondary/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{mesa.nome}</span>
                        <Badge cor={STATUS_MESA_COR[mesa.status]}>
                          {STATUS_MESA_ROTULO[mesa.status]}
                        </Badge>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" /> {mesa.capacidade}
                        </span>
                        {mesa.comanda_numero ? <span>Comanda #{mesa.comanda_numero}</span> : null}
                        {mesa.reserva_hora && !mesa.comanda_numero ? (
                          <span>Reserva {mesa.reserva_hora}</span>
                        ) : null}
                        {mesa.area ? <span>{mesa.area}</span> : null}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nenhuma mesa cadastrada. Peça ao administrador ou gerente para cadastrar as mesas.
              </p>
            )}
          </AdminSection>
        </aside>

        <div className="min-w-0 space-y-4">
          {!mesaSelecionadaId ? (
            <EstadoVazio
              titulo="Selecione uma mesa"
              descricao="Escolha uma mesa ao lado para abrir uma comanda ou acompanhar o atendimento em andamento."
              icone={<ClipboardList className="h-6 w-6" />}
            />
          ) : !mesaSelecionada ? (
            <EstadoErro mensagem="Mesa não encontrada. Atualize a página ou selecione outra mesa." />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMesaSelecionadaId("")}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground xl:hidden"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Mesas
                    </button>
                    <h1 className="text-3xl leading-none">{mesaSelecionada.nome}</h1>
                    <Badge cor={STATUS_MESA_COR[mesaSelecionada.status]}>
                      {STATUS_MESA_ROTULO[mesaSelecionada.status]}
                    </Badge>
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {mesaSelecionada.capacidade} lugares
                    </span>
                    {mesaSelecionada.area ? <span>{mesaSelecionada.area}</span> : null}
                    {mesaSelecionada.reserva_codigo && !comandaAberta ? (
                      <span className="text-gold">
                        Reserva {mesaSelecionada.reserva_codigo} • {mesaSelecionada.reserva_hora} •{" "}
                        {mesaSelecionada.reserva_cliente}
                      </span>
                    ) : null}
                  </p>
                </div>
                {comandaAberta ? (
                  <Badge cor="success">Comanda #{comandaAberta.numero} aberta</Badge>
                ) : null}
              </div>

              {!comandaAberta ? (
                <AbrirComandaCard
                  mesa={mesaSelecionada}
                  onAberta={async () => {
                    await invalidarTudo();
                  }}
                />
              ) : !comanda ? (
                <div className="space-y-3">
                  <Skeleton className="h-32 rounded-2xl" />
                  <Skeleton className="h-48 rounded-2xl" />
                </div>
              ) : (
                <ComandaEmAndamento
                  comanda={comanda}
                  mesa={mesaSelecionada}
                  cardapio={cardapioQueryResult.data}
                  gestao={gestao}
                  onAtualizar={invalidarTudo}
                  onFechada={() => {
                    void invalidarTudo();
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Abrir comanda
// ---------------------------------------------------------------------------

function AbrirComandaCard({
  mesa,
  onAberta,
}: {
  mesa: MapaMesa;
  onAberta: () => Promise<void>;
}) {
  const [clienteNome, setClienteNome] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const indisponivel = !mesa.ativa || mesa.bloqueada || mesa.status === "bloqueada";

  if (indisponivel) {
    return (
      <div className="rounded-2xl border border-gold/25 bg-gold/[0.06] px-5 py-8 text-center">
        <p className="text-lg font-medium">Mesa indisponível para atendimento</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {mesa.bloqueada
            ? mesa.motivo_bloqueio || "Esta mesa está bloqueada."
            : "Esta mesa está inativa ou bloqueada. Desbloqueie no mapa de mesas para abrir uma comanda."}
        </p>
      </div>
    );
  }

  const abrir = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    setAbrindo(true);
    try {
      const resposta = await abrirComanda({
        mesaId: mesa.id,
        clienteNome,
        observacoes,
      });
      toast.success(`Comanda #${resposta.numero} aberta na ${mesa.nome}.`);
      setClienteNome("");
      setObservacoes("");
      await onAberta();
    } catch (erroAbertura) {
      setErro(
        erroAbertura instanceof Error ? erroAbertura.message : "Não foi possível abrir a comanda.",
      );
    } finally {
      setAbrindo(false);
    }
  };

  return (
    <form onSubmit={abrir} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <p className="eyebrow">Atendimento no salão</p>
      <h2 className="mt-1 text-3xl">Abrir comanda</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {mesa.status === "ocupada"
          ? "A mesa está ocupada, mas a comanda aberta não foi encontrada. Atualize a página."
          : "A comanda vincula os pedidos enviados à cozinha e é encerrada no pagamento."}
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Input
          label="Nome do cliente (opcional)"
          value={clienteNome}
          onChange={(event) => setClienteNome(event.target.value)}
          placeholder="Ex.: João"
        />
        <Input
          label="Observação (opcional)"
          value={observacoes}
          onChange={(event) => setObservacoes(event.target.value)}
          placeholder="Aniversário, preferência de local..."
        />
      </div>
      {erro ? (
        <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erro}</p>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" carregando={abrindo}>
          <ReceiptText className="h-4 w-4" /> Abrir comanda
        </Button>
        {mesa.reserva_codigo ? (
          <span className="text-xs text-muted-foreground">
            Reserva {mesa.reserva_codigo} será vinculada automaticamente.
          </span>
        ) : null}
      </div>
      {mesa.status === "ocupada" ? (
        <p className="mt-3 text-xs text-danger">
          A mesa já aparece como ocupada. Atualize a lista de comandas para localizar a comanda
          aberta.
        </p>
      ) : null}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Comanda em andamento
// ---------------------------------------------------------------------------

function ComandaEmAndamento({
  comanda,
  mesa,
  cardapio,
  gestao,
  onAtualizar,
  onFechada,
}: {
  comanda: Comanda;
  mesa: MapaMesa;
  cardapio: CardapioPublico | undefined;
  gestao: boolean;
  onAtualizar: () => Promise<void>;
  onFechada: () => void;
}) {
  const [itensNovos, setItensNovos] = useState<ItemNovo[]>([]);
  const [observacaoPedido, setObservacaoPedido] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [produtoSelecionado, setProdutoSelecionado] = useState<Produto | null>(null);
  const [modalFechar, setModalFechar] = useState(false);
  const [ocupadoPedido, setOcupadoPedido] = useState<string | null>(null);

  const pedidos = comanda.pedidos ?? [];
  const totalNovo = itensNovos.reduce((soma, item) => soma + item.precoUnitario * item.quantidade, 0);

  const enviarPedido = async () => {
    setErroEnvio(null);
    if (!itensNovos.length) {
      setErroEnvio("Adicione ao menos um item antes de enviar para a cozinha.");
      return;
    }
    setEnviando(true);
    try {
      const itens: ItemPedidoComanda[] = itensNovos.map((item) => ({
        ...(item.produto_id ? { produto_id: item.produto_id } : { combo_id: item.combo_id }),
        quantidade: item.quantidade,
        adicionais: item.adicionaisIds,
        ponto_carne: item.pontoCarne,
        observacao: item.observacao || undefined,
      }));
      const resposta = await enviarPedidoComanda(comanda.id, itens, observacaoPedido);
      toast.success(`Pedido #${resposta.numero} enviado para a cozinha.`);
      setItensNovos([]);
      setObservacaoPedido("");
      await onAtualizar();
    } catch (erro) {
      setErroEnvio(erro instanceof Error ? erro.message : "Não foi possível enviar o pedido.");
    } finally {
      setEnviando(false);
    }
  };

  const entregarPedido = async (pedido: Pedido) => {
    setOcupadoPedido(pedido.id);
    try {
      await atualizarStatusPedidoRpc(pedido.id, "entregue");
      toast.success(`Pedido #${pedido.numero} marcado como entregue.`);
      await onAtualizar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar o pedido.");
    } finally {
      setOcupadoPedido(null);
    }
  };

  const cancelar = async () => {
    const motivo = window.prompt("Motivo do cancelamento da comanda (opcional):", "");
    if (motivo === null) return;
    try {
      await cancelarComanda(comanda.id, motivo);
      toast.success("Comanda cancelada.");
      await onAtualizar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível cancelar a comanda.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Comanda #{comanda.numero}</p>
            <h2 className="mt-1 text-3xl leading-none">
              {comanda.cliente_nome || mesa.nome}
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-gold" /> Aberta às{" "}
                {horaBR(comanda.aberta_em)} ({tempoRelativo(comanda.aberta_em)})
              </span>
              {comanda.garcom_nome ? <span>Garçom: {comanda.garcom_nome}</span> : null}
              <span>Mesa: {mesa.nome}</span>
            </p>
            {comanda.observacoes ? (
              <p className="mt-2 rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                {comanda.observacoes}
              </p>
            ) : null}
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Total da comanda</p>
            <p className="text-3xl font-semibold tabular-nums text-gold">
              {moedaBRL(comanda.total)}
            </p>
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              <Button size="sm" onClick={() => setModalFechar(true)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Fechar comanda
              </Button>
              {gestao ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger hover:bg-danger/10"
                  onClick={() => void cancelar()}
                >
                  Cancelar comanda
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <AdminSection
        titulo="Pedidos da comanda"
        descricao="Acompanhe o status de preparação na cozinha e marque como entregue quando o pedido chegar à mesa."
      >
        {pedidos.length ? (
          <div className="space-y-3">
            {pedidos.map((pedido) => (
              <div
                key={pedido.id}
                className={cn(
                  "rounded-2xl border p-4",
                  pedido.status === "cancelado"
                    ? "border-border/60 bg-secondary/20 opacity-70"
                    : "border-border bg-background/35",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">Pedido #{pedido.numero}</span>
                    <StatusPedidoBadge status={pedido.status} />
                    <span className="text-[11px] text-muted-foreground">
                      {dataHoraBR(pedido.created_at)} • {tempoRelativo(pedido.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums">
                      {moedaBRL(pedido.total)}
                    </span>
                    {pedido.status === "pronto" ? (
                      <Button
                        size="sm"
                        onClick={() => void entregarPedido(pedido)}
                        carregando={ocupadoPedido === pedido.id}
                      >
                        Marcar entregue
                      </Button>
                    ) : null}
                  </div>
                </div>

                {pedido.observacoes ? (
                  <p className="mt-2 rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                    Observação do pedido: {pedido.observacoes}
                  </p>
                ) : null}

                <ul className="mt-3 space-y-2">
                  {pedido.itens.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          <span className="text-gold">{item.quantidade}×</span> {item.nome}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {item.ponto_carne ? (
                            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-gold">
                              {PONTO_CARNE_LABEL[item.ponto_carne] ?? item.ponto_carne}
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
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            Obs.: {item.observacao}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {moedaBRL(item.preco_unitario * item.quantidade)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <EstadoVazio
            titulo="Nenhum pedido enviado ainda"
            descricao="Monte o pedido do cliente abaixo e envie para a cozinha."
            icone={<Send className="h-6 w-6" />}
          />
        )}
      </AdminSection>

      <div id="novo-pedido" className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <CardapioGarcom
          cardapio={cardapio}
          onProduto={(produto) => setProdutoSelecionado(produto)}
          onCombo={(nome, preco, comboId) => {
            setItensNovos((atual) => [
              ...atual,
              {
                key: `${comboId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                combo_id: comboId,
                nome,
                precoUnitario: preco,
                quantidade: 1,
                adicionaisIds: [],
                adicionaisNomes: [],
                pontoCarne: null,
                observacao: "",
              },
            ]);
            toast.success(`${nome} adicionado ao pedido.`);
          }}
        />

        <div className="space-y-4">
          <AdminSection titulo="Novo pedido" descricao="Itens que serão enviados para a cozinha.">
            {itensNovos.length ? (
              <ul className="space-y-2">
                {itensNovos.map((item) => (
                  <li
                    key={item.key}
                    className="rounded-xl border border-border bg-background/35 px-3 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{item.nome}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {item.pontoCarne ? (
                            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] text-gold">
                              {PONTO_CARNE_LABEL[item.pontoCarne]}
                            </span>
                          ) : null}
                          {item.adicionaisNomes.map((nome, indice) => (
                            <span
                              key={`${nome}-${indice}`}
                              className="rounded-full border border-border bg-secondary/40 px-2 py-0.5 text-[10px] text-muted-foreground"
                            >
                              + {nome}
                            </span>
                          ))}
                        </div>
                        {item.observacao ? (
                          <p className="mt-1 text-xs text-muted-foreground">Obs.: {item.observacao}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-semibold tabular-nums">
                          {moedaBRL(item.precoUnitario * item.quantidade)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Diminuir quantidade"
                            onClick={() =>
                              setItensNovos((atual) =>
                                atual
                                  .map((i) =>
                                    i.key === item.key ? { ...i, quantidade: i.quantidade - 1 } : i,
                                  )
                                  .filter((i) => i.quantidade > 0),
                              )
                            }
                            className="grid h-7 w-7 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-medium tabular-nums">
                            {item.quantidade}
                          </span>
                          <button
                            type="button"
                            aria-label="Aumentar quantidade"
                            onClick={() =>
                              setItensNovos((atual) =>
                                atual.map((i) =>
                                  i.key === item.key ? { ...i, quantidade: i.quantidade + 1 } : i,
                                ),
                              )
                            }
                            className="grid h-7 w-7 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover item"
                            onClick={() =>
                              setItensNovos((atual) => atual.filter((i) => i.key !== item.key))
                            }
                            className="ml-1 grid h-7 w-7 place-items-center rounded-full text-danger hover:bg-danger/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Escolha produtos ou combos no cardápio ao lado para montar o pedido.
              </p>
            )}

            <div className="mt-4 space-y-3">
              <Textarea
                label="Observações do pedido (opcional)"
                value={observacaoPedido}
                onChange={(event) => setObservacaoPedido(event.target.value)}
                placeholder="Ex.: servir juntos, sem cebola..."
                className="min-h-[70px]"
              />
              {erroEnvio ? (
                <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroEnvio}</p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">
                  Total do novo pedido:{" "}
                  <strong className="text-foreground">{moedaBRL(totalNovo)}</strong>
                </span>
                <Button
                  type="button"
                  onClick={() => void enviarPedido()}
                  carregando={enviando}
                  disabled={!itensNovos.length}
                >
                  <Send className="h-4 w-4" /> Enviar para cozinha
                </Button>
              </div>
            </div>
          </AdminSection>
        </div>
      </div>

      <ModalItemProduto
        produto={produtoSelecionado}
        categoriaNome={
          produtoSelecionado && cardapio
            ? cardapio.categorias.find((c) => c.id === produtoSelecionado.categoria_id)?.nome ?? ""
            : ""
        }
        permitePonto={
          Boolean(
            produtoSelecionado &&
              cardapio?.categorias.find((c) => c.id === produtoSelecionado.categoria_id)
                ?.permite_ponto_carne,
          )
        }
        onFechar={() => setProdutoSelecionado(null)}
        onAdicionar={(item) => {
          setItensNovos((atual) => [...atual, item]);
          setProdutoSelecionado(null);
        }}
      />

      <ModalFecharComanda
        aberto={modalFechar}
        comanda={comanda}
        gestao={gestao}
        onFechar={() => setModalFechar(false)}
        onConcluir={() => {
          setModalFechar(false);
          onFechada();
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cardápio do garçom
// ---------------------------------------------------------------------------

function CardapioGarcom({
  cardapio,
  onProduto,
  onCombo,
}: {
  cardapio: CardapioPublico | undefined;
  onProduto: (produto: Produto) => void;
  onCombo: (nome: string, preco: number, comboId: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [categoriaId, setCategoriaId] = useState("");

  const categorias = cardapio?.categorias ?? [];
  const produtos = (cardapio?.produtos ?? []).filter(
    (produto) => produto.ativo && produto.disponivel,
  );
  const combos = (cardapio?.combos ?? []).filter((combo) => combo.ativo && combo.disponivel);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtos.filter((produto) => {
      if (categoriaId && produto.categoria_id !== categoriaId) return false;
      if (!termo) return true;
      return [produto.nome, produto.descricao ?? ""].join(" ").toLowerCase().includes(termo);
    });
  }, [produtos, categoriaId, busca]);

  return (
    <AdminSection
      titulo="Cardápio"
      descricao="Toque em um produto para escolher quantidade, ponto da carne, adicionais e observações."
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <Input
          placeholder="Buscar produto..."
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
        />
        <Select value={categoriaId} onChange={(event) => setCategoriaId(event.target.value)}>
          <option value="">Todas as categorias</option>
          {categorias.map((categoria) => (
            <option key={categoria.id} value={categoria.id}>
              {categoria.nome}
            </option>
          ))}
        </Select>
      </div>

      {!cardapio ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-14 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-4 grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filtrados.length ? (
              filtrados.map((produto) => {
                const categoria = categorias.find((c) => c.id === produto.categoria_id);
                return (
                  <button
                    key={produto.id}
                    type="button"
                    onClick={() => onProduto(produto)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/35 px-3 py-2.5 text-left transition hover:border-primary/50 hover:bg-primary/[0.06]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{produto.nome}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {categoria?.nome ?? ""}
                        {categoria?.permite_ponto_carne ? " • escolher ponto" : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-gold">
                      {moedaBRL(precoProduto(produto))}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="col-span-full rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Nenhum produto disponível encontrado.
              </p>
            )}
          </div>

          {combos.length ? (
            <div className="mt-4 border-t border-border pt-4">
              <p className="text-xs font-medium text-muted-foreground">Combos disponíveis</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {combos.map((combo) => (
                  <button
                    key={combo.id}
                    type="button"
                    onClick={() => onCombo(combo.nome, combo.preco, combo.id)}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-background/35 px-3 py-1.5 text-xs transition hover:border-primary/50 hover:bg-primary/[0.06]"
                  >
                    {combo.nome}
                    <span className="font-semibold text-gold">{moedaBRL(combo.preco)}</span>
                    <Plus className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </AdminSection>
  );
}

// ---------------------------------------------------------------------------
// Modal de produto (garçom)
// ---------------------------------------------------------------------------

function ModalItemProduto({
  produto,
  categoriaNome,
  permitePonto,
  onFechar,
  onAdicionar,
}: {
  produto: Produto | null;
  categoriaNome: string;
  permitePonto: boolean;
  onFechar: () => void;
  onAdicionar: (item: ItemNovo) => void;
}) {
  const [quantidade, setQuantidade] = useState(1);
  const [pontoCarne, setPontoCarne] = useState<PontoCarne | "">("");
  const [observacao, setObservacao] = useState("");
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setQuantidade(1);
    setPontoCarne("");
    setObservacao("");
    setSelecionados([]);
    setErro(null);
  }, [produto?.id]);

  const adicionais = useMemo(() => {
    const lista = produto?.adicionais ?? [];
    const mapa = new Map<string, Adicional[]>();
    for (const adicional of lista) {
      const grupo = adicional.grupo || "Opcionais";
      const atual = mapa.get(grupo) ?? [];
      atual.push(adicional);
      mapa.set(grupo, atual);
    }
    return [...mapa.entries()];
  }, [produto]);

  if (!produto) return null;

  const selecionadosObj = (produto.adicionais ?? []).filter((a) => selecionados.includes(a.id));
  const precoUnitario =
    precoProduto(produto) + selecionadosObj.reduce((soma, a) => soma + a.preco, 0);
  const total = precoUnitario * quantidade;

  const alternarAdicional = (id: string) => {
    setSelecionados((atual) =>
      atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id],
    );
  };

  const adicionar = () => {
    setErro(null);
    const ids = selecionados;
    if (ids.length < produto.min_adicionais) {
      setErro(`Escolha ao menos ${produto.min_adicionais} adicional(is) para ${produto.nome}.`);
      return;
    }
    if (ids.length > produto.max_adicionais) {
      setErro(`Escolha no máximo ${produto.max_adicionais} adicional(is).`);
      return;
    }
    for (const [grupo, opcoes] of adicionais) {
      const qtd = opcoes.filter((opcao) => ids.includes(opcao.id)).length;
      const obrigatorio = opcoes.some((opcao) => opcao.obrigatorio);
      const min = Math.max(...opcoes.map((o) => o.min_qtd), obrigatorio ? 1 : 0);
      const max = Math.max(...opcoes.map((o) => o.max_qtd), 1);
      if (qtd < min) {
        setErro(`Escolha ao menos ${min} opção(ões) do grupo ${grupo}.`);
        return;
      }
      if (qtd > max) {
        setErro(`Escolha no máximo ${max} opção(ões) do grupo ${grupo}.`);
        return;
      }
    }
    if (permitePonto && !pontoCarne) {
      setErro("Escolha o ponto da carne.");
      return;
    }
    onAdicionar({
      key: `${produto.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      produto_id: produto.id,
      nome: produto.nome,
      precoUnitario,
      quantidade,
      adicionaisIds: ids,
      adicionaisNomes: selecionadosObj.map((a) => a.nome),
      pontoCarne: pontoCarne || null,
      observacao: observacao.trim(),
    });
  };

  return (
    <Modal
      aberto
      aoFechar={onFechar}
      titulo={produto.nome}
      descricao={[categoriaNome, produto.descricao].filter(Boolean).join(" • ")}
      largura="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Quantidade</p>
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuantidade((q) => Math.max(1, q - 1))}
                className="grid h-10 w-10 place-items-center rounded-full border border-border hover:bg-secondary"
                aria-label="Diminuir quantidade"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-lg font-semibold tabular-nums">
                {quantidade}
              </span>
              <button
                type="button"
                onClick={() => setQuantidade((q) => Math.min(50, q + 1))}
                className="grid h-10 w-10 place-items-center rounded-full border border-border hover:bg-secondary"
                aria-label="Aumentar quantidade"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          {permitePonto ? (
            <Select
              label="Ponto da carne"
              obrigatorio
              value={pontoCarne}
              onChange={(event) => setPontoCarne(event.target.value as PontoCarne | "")}
            >
              <option value="">Escolha o ponto</option>
              {PONTO_CARNE.map((ponto) => (
                <option key={ponto.valor} value={ponto.valor}>
                  {ponto.rotulo}
                </option>
              ))}
            </Select>
          ) : (
            <div className="self-end rounded-xl border border-border bg-secondary/25 px-3 py-2 text-xs text-muted-foreground">
              Preço unitário:{" "}
              <strong className="text-foreground">{moedaBRL(precoUnitario)}</strong>
            </div>
          )}
        </div>

        {adicionais.length ? (
          <div className="space-y-4">
            <p className="text-xs font-medium text-muted-foreground">Adicionais</p>
            {adicionais.map(([grupo, opcoes]) => {
              const obrigatorio = opcoes.some((o) => o.obrigatorio);
              const min = Math.max(...opcoes.map((o) => o.min_qtd), obrigatorio ? 1 : 0);
              const max = Math.max(...opcoes.map((o) => o.max_qtd), 1);
              return (
                <div key={grupo} className="rounded-2xl border border-border bg-background/35 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{grupo}</p>
                    <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                      {min > 0 ? `Mín. ${min} • ` : ""}Máx. {max}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {opcoes.map((opcao) => {
                      const marcado = selecionados.includes(opcao.id);
                      return (
                        <label
                          key={opcao.id}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition",
                            marcado
                              ? "border-primary/60 bg-primary/10"
                              : "border-border hover:bg-secondary/40",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => alternarAdicional(opcao.id)}
                              className="h-4 w-4 shrink-0 accent-[#B18A4A]"
                            />
                            <span className="truncate">{opcao.nome}</span>
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                            {opcao.preco > 0 ? `+ ${moedaBRL(opcao.preco)}` : "Grátis"}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        <Textarea
          label="Observações do item (opcional)"
          value={observacao}
          onChange={(event) => setObservacao(event.target.value)}
          placeholder="Ex.: sem sal, molho à parte, cortar ao meio..."
          className="min-h-[70px]"
        />

        {erro ? (
          <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erro}</p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div>
            <p className="text-xs text-muted-foreground">Total do item</p>
            <p className="text-2xl font-semibold tabular-nums text-gold">{moedaBRL(total)}</p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="button" onClick={adicionar}>
              <Plus className="h-4 w-4" /> Adicionar ao pedido
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Fechar comanda
// ---------------------------------------------------------------------------

function ModalFecharComanda({
  aberto,
  comanda,
  gestao,
  onFechar,
  onConcluir,
}: {
  aberto: boolean;
  comanda: Comanda;
  gestao: boolean;
  onFechar: () => void;
  onConcluir: () => void;
}) {
  const [formaPagamento, setFormaPagamento] = useState("dinheiro");
  const [desconto, setDesconto] = useState(0);
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setFormaPagamento("dinheiro");
    setDesconto(0);
    setObservacoes("");
    setErro(null);
  }, [aberto]);

  const subtotal = comanda.subtotal;
  const descontoAplicado = Math.min(Math.max(desconto || 0, 0), subtotal);
  const total = Math.max(0, subtotal - descontoAplicado);

  const fechar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const resultado = await fecharComanda({
        comandaId: comanda.id,
        formaPagamento,
        desconto: gestao ? descontoAplicado : 0,
        observacoes,
      });
      toast.success(`Comanda #${comanda.numero} fechada. Total ${moedaBRL(resultado.total)}.`);
      onConcluir();
    } catch (erroFechamento) {
      setErro(
        erroFechamento instanceof Error
          ? erroFechamento.message
          : "Não foi possível fechar a comanda.",
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => {
        if (!salvando) onFechar();
      }}
      titulo={`Fechar comanda #${comanda.numero}`}
      descricao="Registre a forma de pagamento e o desconto. O pagamento fica registrado no histórico financeiro."
      largura="max-w-lg"
    >
      <form onSubmit={fechar} className="space-y-4">
        <div className="rounded-2xl border border-border bg-background/40 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="tabular-nums">{moedaBRL(subtotal)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-muted-foreground">Desconto</span>
            <span className="tabular-nums text-danger">- {moedaBRL(descontoAplicado)}</span>
          </div>
          <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-semibold">
            <span>Total a receber</span>
            <span className="tabular-nums text-gold">{moedaBRL(total)}</span>
          </div>
        </div>

        <Select
          label="Forma de pagamento"
          obrigatorio
          value={formaPagamento}
          onChange={(event) => setFormaPagamento(event.target.value)}
        >
          {FORMAS_PAGAMENTO_COMANDA.map((forma) => (
            <option key={forma.valor} value={forma.valor}>
              {forma.rotulo}
            </option>
          ))}
        </Select>

        <Input
          label="Desconto (R$)"
          type="number"
          min={0}
          max={subtotal}
          step="0.01"
          value={desconto}
          onChange={(event) => setDesconto(Number(event.target.value))}
          disabled={!gestao}
          hint={gestao ? "O desconto n?o pode ser maior que o subtotal." : "Somente administrador ou gerente aplica desconto."}
        />

        <Textarea
          label="Observa??es do fechamento (opcional)"
          value={observacoes}
          onChange={(event) => setObservacoes(event.target.value)}
          placeholder="Ex.: pago em dinheiro, cliente dividiu a conta..."
          className="min-h-[70px]"
        />

        {erro ? (
          <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erro}</p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" carregando={salvando}>
            <CheckCircle2 className="h-4 w-4" /> Confirmar fechamento
          </Button>
        </div>
      </form>
    </Modal>
  );
}
