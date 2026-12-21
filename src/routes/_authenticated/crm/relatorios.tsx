import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDollarSign, Handshake, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { carregarCrmEtapas, carregarCrmNegocios } from "@/lib/crm";
import { carregarCrmMetas, salvarCrmMeta } from "@/lib/crm-extra";
import { moedaBRL } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import { usePerfilAdmin } from "@/hooks/use-admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/relatorios")({
  component: CrmRelatoriosPage,
});

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const ORIGEM_LABEL: Record<string, string> = {
  site: "Site / pedidos",
  reserva: "Reservas",
  whatsapp: "WhatsApp",
  indicacao: "Indicação",
  presencial: "Presencial",
  outro: "Outro",
};
const MOTIVO_LABEL: Record<string, string> = {
  preco: "Preço",
  concorrencia: "Concorrência",
  desistiu: "Desistiu",
  sem_resposta: "Sem resposta",
  nao_e_perfil: "Não é o perfil",
  outro: "Outro",
};

function chaveMes(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function CrmRelatoriosPage() {
  useTitulo("CRM — Relatórios do funil");
  const { gestao } = usePerfilAdmin();
  const qc = useQueryClient();
  const negociosQuery = useQuery({ queryKey: ["crm", "negocios"], queryFn: carregarCrmNegocios });
  const etapasQuery = useQuery({ queryKey: ["crm", "etapas"], queryFn: carregarCrmEtapas });
  const metasQuery = useQuery({ queryKey: ["crm", "metas"], queryFn: carregarCrmMetas });

  const hoje = new Date();
  const anoAtual = hoje.getFullYear();
  const mesAtual = hoje.getMonth() + 1;
  const [anoMeta, setAnoMeta] = useState(String(anoAtual));
  const [mesMeta, setMesMeta] = useState(String(mesAtual));
  const [metaValor, setMetaValor] = useState("");
  const [metaNegocios, setMetaNegocios] = useState("");
  const [salvandoMeta, setSalvandoMeta] = useState(false);

  const negocios = useMemo(() => negociosQuery.data ?? [], [negociosQuery.data]);
  const etapas = useMemo(() => etapasQuery.data ?? [], [etapasQuery.data]);
  const metas = metasQuery.data ?? [];

  const r = useMemo(() => {
    const ganhos = negocios.filter((n) => n.etapa?.tipo === "ganho");
    const perdidos = negocios.filter((n) => n.etapa?.tipo === "perdido");
    const abertos = negocios.filter((n) => n.etapa?.tipo === "aberto");
    const ganhoTotal = ganhos.reduce((s, n) => s + n.valor, 0);
    const perdidoTotal = perdidos.reduce((s, n) => s + n.valor, 0);
    const pipeline = abertos.reduce((s, n) => s + n.valor, 0);
    const forecast = abertos.reduce((s, n) => s + (n.valor * n.probabilidade) / 100, 0);
    const convertidos = ganhos.length + perdidos.length;
    const taxaConversao = convertidos ? Math.round((ganhos.length / convertidos) * 100) : 0;
    const ticketMedio = ganhos.length ? ganhoTotal / ganhos.length : 0;

    const porEtapa = etapas
      .filter((e) => e.ativo)
      .map((etapa) => {
        const lista = negocios.filter((n) => n.etapa_id === etapa.id);
        return { etapa, quantidade: lista.length, valor: lista.reduce((s, n) => s + n.valor, 0) };
      });
    const maxEtapa = Math.max(1, ...porEtapa.map((e) => e.quantidade));

    const porOrigem = Object.entries(
      negocios.reduce<Record<string, { qtd: number; valor: number }>>((acc, n) => {
        const chave = n.origem || "outro";
        acc[chave] = acc[chave] ?? { qtd: 0, valor: 0 };
        acc[chave].qtd += 1;
        acc[chave].valor += n.valor;
        return acc;
      }, {}),
    ).sort((a, b) => b[1].qtd - a[1].qtd);

    const porMotivo = Object.entries(
      perdidos.reduce<Record<string, number>>((acc, n) => {
        const chave = n.motivo_perda?.trim() || "sem_resposta";
        acc[chave] = (acc[chave] ?? 0) + 1;
        return acc;
      }, {}),
    ).sort((a, b) => b[1] - a[1]);

    const serie: { chave: string; rotulo: string; qtd: number; valor: number }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const doMes = ganhos.filter((n) => chaveMes(n.updated_at) === chave);
      serie.push({
        chave,
        rotulo: `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(-2)}`,
        qtd: doMes.length,
        valor: doMes.reduce((s, n) => s + n.valor, 0),
      });
    }
    const maxSerie = Math.max(1, ...serie.map((s) => s.valor));

    const mesAtualChave = `${anoAtual}-${String(mesAtual).padStart(2, "0")}`;
    const ganhoMesAtual = serie.find((s) => s.chave === mesAtualChave)?.valor ?? 0;
    const ganhosMesAtual = serie.find((s) => s.chave === mesAtualChave)?.qtd ?? 0;
    const metaAtual = metas.find((m) => m.ano === anoAtual && m.mes === mesAtual);

    return {
      ganhos,
      perdidos,
      abertos,
      ganhoTotal,
      perdidoTotal,
      pipeline,
      forecast,
      taxaConversao,
      ticketMedio,
      porEtapa,
      maxEtapa,
      porOrigem,
      porMotivo,
      serie,
      maxSerie,
      ganhoMesAtual,
      ganhosMesAtual,
      metaAtual,
    };
  }, [negocios, etapas, metas, anoAtual, mesAtual, hoje]);

  // preenche formulário de meta do mês selecionado
  const metaSelecionada = metas.find(
    (m) => m.ano === Number(anoMeta) && m.mes === Number(mesMeta),
  );
  const valorExibido = metaValor !== "" ? metaValor : String(metaSelecionada?.meta_valor ?? "");
  const negociosExibido =
    metaNegocios !== "" ? metaNegocios : String(metaSelecionada?.meta_negocios ?? "");

  const salvarMeta = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!gestao) return;
    const ano = Number(anoMeta);
    const mes = Number(mesMeta);
    if (!ano || !mes) return toast.error("Informe ano e mês da meta.");
    setSalvandoMeta(true);
    try {
      await salvarCrmMeta({
        ano,
        mes,
        meta_valor: Math.max(0, Number(valorExibido) || 0),
        meta_negocios: Math.max(0, Math.floor(Number(negociosExibido) || 0)),
      });
      toast.success("Meta salva.");
      setMetaValor("");
      setMetaNegocios("");
      await qc.invalidateQueries({ queryKey: ["crm"] });
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a meta.");
    } finally {
      setSalvandoMeta(false);
    }
  };

  if (negociosQuery.isLoading || etapasQuery.isLoading || metasQuery.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-72" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-28 rounded-2xl" />)}</div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }
  if (negociosQuery.error || etapasQuery.error || metasQuery.error) {
    return (
      <EstadoErro
        mensagem="Não foi possível carregar os relatórios do funil."
        aoTentarNovamente={() => {
          void negociosQuery.refetch();
          void etapasQuery.refetch();
          void metasQuery.refetch();
        }}
      />
    );
  }

  const progressoMeta = r.metaAtual?.meta_valor ? Math.min(100, Math.round((r.ganhoMesAtual / r.metaAtual.meta_valor) * 100)) : 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">CRM · Inteligência do funil</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Relatórios do funil</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Conversão, forecast ponderado, metas, motivos de perda, origem dos negócios e evolução dos ganhos.
          </p>
        </div>
        <Link to="/crm/configuracoes" className="text-xs text-gold underline underline-offset-4">Configurações do CRM</Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Resumo rotulo="Pipeline em aberto" valor={moedaBRL(r.pipeline)} detalhe={`${r.abertos.length} negócio(s) aberto(s)`} icone={<Handshake className="h-4 w-4" />} />
        <Resumo rotulo="Forecast ponderado" valor={moedaBRL(r.forecast)} detalhe="Valor × probabilidade" icone={<TrendingUp className="h-4 w-4" />} destaque />
        <Resumo rotulo="Ganhos totais" valor={moedaBRL(r.ganhoTotal)} detalhe={`${r.ganhos.length} ganho(s) • ticket ${moedaBRL(r.ticketMedio)}`} icone={<CircleDollarSign className="h-4 w-4" />} />
        <Resumo rotulo="Taxa de conversão" valor={`${r.taxaConversao}%`} detalhe={`${r.ganhos.length} ganho(s) × ${r.perdidos.length} perdido(s)`} icone={<CheckCircle2 className="h-4 w-4" />} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="eyebrow">Meta do mês</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-2xl">{MESES[mesAtual - 1]} / {anoAtual}</h2>
            <span className="text-sm text-muted-foreground">
              {moedaBRL(r.ganhoMesAtual)} de {moedaBRL(r.metaAtual?.meta_valor ?? 0)}
            </span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-secondary/40">
            <div className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary" style={{ width: `${progressoMeta}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>{progressoMeta}% da meta financeira</span>
            <span>{r.ganhosMesAtual} de {r.metaAtual?.meta_negocios ?? 0} negócio(s) ganho(s)</span>
          </div>

          <form onSubmit={salvarMeta} className="mt-5 grid gap-3 border-t border-border pt-4 sm:grid-cols-[0.8fr_0.8fr_1.3fr_1fr_auto]">
            <Select label="Mês" value={mesMeta} onChange={(e) => { setMesMeta(e.target.value); setMetaValor(""); setMetaNegocios(""); }}>
              {MESES.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
            </Select>
            <Input label="Ano" type="number" value={anoMeta} onChange={(e) => { setAnoMeta(e.target.value); setMetaValor(""); setMetaNegocios(""); }} />
            <Input label="Meta (R$)" type="number" min={0} step="0.01" value={valorExibido} onChange={(e) => setMetaValor(e.target.value)} disabled={!gestao} />
            <Input label="Meta negócios" type="number" min={0} value={negociosExibido} onChange={(e) => setMetaNegocios(e.target.value)} disabled={!gestao} />
            <Button type="submit" carregando={salvandoMeta} disabled={!gestao} className="self-end">Salvar meta</Button>
          </form>
          {!gestao ? <p className="mt-2 text-[11px] text-muted-foreground">Somente administrador/gerente edita metas.</p> : null}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="eyebrow">Conversão</p>
          <h2 className="mt-1 text-2xl">Negócios por etapa</h2>
          <div className="mt-4 space-y-2.5">
            {r.porEtapa.map(({ etapa, quantidade, valor }) => (
              <div key={etapa.id}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: etapa.cor }} />
                    <span className="truncate">{etapa.nome}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{quantidade} • {moedaBRL(valor)}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary/40">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(3, (quantidade / r.maxEtapa) * 100)}%`, backgroundColor: etapa.cor }} />
                </div>
              </div>
            ))}
            {!r.porEtapa.length ? <p className="text-sm text-muted-foreground">Sem etapas ativas.</p> : null}
          </div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="eyebrow">Aquisição</p>
          <h2 className="mt-1 text-2xl">Origem dos negócios</h2>
          <div className="mt-4 space-y-2">
            {r.porOrigem.length ? r.porOrigem.map(([chave, v]) => (
              <div key={chave} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/35 px-3 py-2 text-sm">
                <span className="truncate">{ORIGEM_LABEL[chave] ?? chave}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{v.qtd} • <strong className="text-foreground">{moedaBRL(v.valor)}</strong></span>
              </div>
            )) : <p className="text-sm text-muted-foreground">Nenhum negócio ainda.</p>}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="eyebrow">Perdas</p>
          <h2 className="mt-1 text-2xl">Motivos de perda</h2>
          <div className="mt-4 space-y-2">
            {r.porMotivo.length ? r.porMotivo.map(([chave, qtd]) => (
              <div key={chave} className="flex items-center justify-between rounded-xl border border-border bg-background/35 px-3 py-2 text-sm">
                <span>{MOTIVO_LABEL[chave] ?? chave}</span>
                <Badge cor="danger">{qtd}</Badge>
              </div>
            )) : <p className="text-sm text-muted-foreground">Nenhum negócio perdido registrado.</p>}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">Valor perdido: {moedaBRL(r.perdidoTotal)}</p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="eyebrow">Evolução</p>
          <h2 className="mt-1 text-2xl">Ganhos por mês</h2>
          <div className="mt-4 space-y-2.5">
            {r.serie.map((s) => (
              <div key={s.chave} className="flex items-center gap-2 text-xs">
                <span className="w-12 shrink-0 text-muted-foreground">{s.rotulo}</span>
                <div className="h-5 flex-1 overflow-hidden rounded-full bg-secondary/40">
                  <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(2, (s.valor / r.maxSerie) * 100)}%` }} />
                </div>
                <span className="w-24 shrink-0 text-right tabular-nums">{moedaBRL(s.valor)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}


function Resumo({
  rotulo,
  valor,
  detalhe,
  icone,
  destaque,
}: {
  rotulo: string;
  valor: string;
  detalhe: string;
  icone: React.ReactNode;
  destaque?: boolean;
}) {
  return (
    <div className={cn("rounded-2xl border border-border bg-card p-4", destaque && "border-primary/30 bg-primary/[0.05]")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{rotulo}</p>
        <span className={cn("text-muted-foreground", destaque && "text-primary")}>{icone}</span>
      </div>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums", destaque && "text-primary")}>{valor}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{detalhe}</p>
    </div>
  );
}
