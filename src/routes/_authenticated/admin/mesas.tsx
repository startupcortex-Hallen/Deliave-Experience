import { lazy, Suspense, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Box,
  CalendarDays,
  Clock,
  Grid3X3,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Unlock,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader, BotaoExcluir } from "@/components/admin/ui";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { adminMapaMesasQuery, chaves } from "@/lib/queries";
import {
  alternarBloqueioMesa,
  excluirMesa,
  salvarMesa,
} from "@/lib/operacao";
import { usePerfilAdmin, useRealtimeInvalidate } from "@/hooks/use-admin";
import { moedaBRL, tempoRelativo } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import type { MapaMesa, StatusMesa } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/mesas")({
  component: MesasPage,
});

const SalaoEditor = lazy(() => import("@/components/salao/SalaoEditor"));

const STATUS_MESA: Record<
  StatusMesa,
  { rotulo: string; borda: string; fundo: string; badge: "success" | "accent" | "danger" | "neutral"; ponto: string }
> = {
  livre: {
    rotulo: "Livre",
    borda: "border-success/40",
    fundo: "bg-success/[0.06]",
    badge: "success",
    ponto: "bg-success",
  },
  reservada: {
    rotulo: "Reservada",
    borda: "border-primary/50",
    fundo: "bg-primary/[0.08]",
    badge: "accent",
    ponto: "bg-primary",
  },
  ocupada: {
    rotulo: "Ocupada",
    borda: "border-orange-400/50",
    fundo: "bg-orange-400/[0.08]",
    badge: "danger",
    ponto: "bg-orange-400",
  },
  bloqueada: {
    rotulo: "Bloqueada",
    borda: "border-border",
    fundo: "bg-secondary/30",
    badge: "neutral",
    ponto: "bg-muted-foreground",
  },
};

const MESA_VAZIA = {
  id: "",
  nome: "",
  capacidade: 4,
  area: "",
  posicao_x: 0,
  posicao_y: 0,
  ativa: true,
  bloqueada: false,
  motivo_bloqueio: "",
};

function MesasPage() {
  useTitulo("Mapa de mesas");
  const { gestao } = usePerfilAdmin();
  const qc = useQueryClient();
  const [aba, setAba] = useState<"operacao" | "editor">("operacao");

  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-full border border-border bg-card p-1">
        <button
          type="button"
          onClick={() => setAba("operacao")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
            aba === "operacao"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Grid3X3 className="h-3.5 w-3.5" /> Operação
        </button>
        <button
          type="button"
          onClick={() => setAba("editor")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
            aba === "editor"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Box className="h-3.5 w-3.5" /> Editor do salão 3D
        </button>
      </div>

      {aba === "editor" ? (
        <Suspense
          fallback={
            <div className="space-y-4">
              <Skeleton className="h-12 w-72" />
              <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)_310px]">
                <Skeleton className="h-[520px] rounded-2xl" />
                <Skeleton className="h-[520px] rounded-2xl" />
                <Skeleton className="h-[520px] rounded-2xl" />
              </div>
            </div>
          }
        >
          <SalaoEditor
            podeEditar={gestao}
            onAlterou={async () => {
              await Promise.all([
                qc.invalidateQueries({ queryKey: chaves.adminMapaMesas }),
                qc.invalidateQueries({ queryKey: chaves.adminMesas }),
                qc.invalidateQueries({ queryKey: ["deliave", "salao-publico"] }),
                qc.invalidateQueries({ queryKey: ["layout-publico"] }),
              ]);
            }}
          />
        </Suspense>
      ) : (
        <MesasOperacao onAbrirEditor={() => setAba("editor")} />
      )}
    </div>
  );
}

function MesasOperacao({ onAbrirEditor }: { onAbrirEditor: () => void }) {
  const { gestao } = usePerfilAdmin();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, isFetching } = useQuery(adminMapaMesasQuery);
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState(MESA_VAZIA);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);

  useRealtimeInvalidate(
    "deliave-admin-mapa-mesas",
    ["deliave_mesas", "deliave_reservas", "deliave_comandas", "deliave_pedidos", "deliave_bloqueios"],
    [chaves.adminMapaMesas, chaves.adminMesas, chaves.adminReservas, chaves.adminComandas],
  );

  const invalidar = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.adminMapaMesas }),
      qc.invalidateQueries({ queryKey: chaves.adminMesas }),
    ]);
  };

  const mesas = useMemo(
    () => [...(data ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [data],
  );
  const contagem = useMemo(
    () => ({
      livre: mesas.filter((m) => m.status === "livre").length,
      reservada: mesas.filter((m) => m.status === "reservada").length,
      ocupada: mesas.filter((m) => m.status === "ocupada").length,
      bloqueada: mesas.filter((m) => m.status === "bloqueada").length,
    }),
    [mesas],
  );

  const abrirNova = () => {
    setForm(MESA_VAZIA);
    setErroForm(null);
    setModalAberto(true);
  };

  const abrirEdicao = (mesa: MapaMesa) => {
    setForm({
      id: mesa.id,
      nome: mesa.nome,
      capacidade: mesa.capacidade,
      area: mesa.area ?? "",
      posicao_x: mesa.posicao_x,
      posicao_y: mesa.posicao_y,
      ativa: mesa.ativa,
      bloqueada: mesa.bloqueada,
      motivo_bloqueio: mesa.motivo_bloqueio ?? "",
    });
    setErroForm(null);
    setModalAberto(true);
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    setErroForm(null);
    if (!form.nome.trim()) return setErroForm("Informe o nome ou número da mesa.");
    if (form.capacidade < 1) return setErroForm("A capacidade mínima é de 1 lugar.");
    setSalvando(true);
    try {
      await salvarMesa({
        id: form.id || undefined,
        nome: form.nome,
        capacidade: form.capacidade,
        area: form.area,
        posicao_x: form.posicao_x,
        posicao_y: form.posicao_y,
        ativa: form.ativa,
        bloqueada: form.bloqueada,
        motivo_bloqueio: form.motivo_bloqueio,
      });
      toast.success(form.id ? "Mesa atualizada." : "Mesa criada.");
      setModalAberto(false);
      await invalidar();
    } catch (erroSalvar) {
      setErroForm(erroSalvar instanceof Error ? erroSalvar.message : "Não foi possível salvar a mesa.");
    } finally {
      setSalvando(false);
    }
  };

  const alternarBloqueio = async (mesa: MapaMesa) => {
    const bloquear = !mesa.bloqueada;
    let motivo: string | null = null;
    if (bloquear) {
      motivo = window.prompt("Motivo do bloqueio (opcional):", "") ?? "";
    }
    setOcupadoId(mesa.id);
    try {
      await alternarBloqueioMesa(mesa.id, bloquear, motivo);
      toast.success(bloquear ? "Mesa bloqueada." : "Mesa desbloqueada.");
      await invalidar();
    } catch (erroBloqueio) {
      toast.error(
        erroBloqueio instanceof Error ? erroBloqueio.message : "Não foi possível atualizar a mesa.",
      );
    } finally {
      setOcupadoId(null);
    }
  };

  const excluir = async (mesa: MapaMesa) => {
    setOcupadoId(mesa.id);
    try {
      await excluirMesa(mesa.id);
      toast.success("Mesa excluída.");
      await invalidar();
    } catch (erroExclusao) {
      toast.error(
        erroExclusao instanceof Error
          ? erroExclusao.message
          : "Não foi possível excluir. Verifique se existem reservas ou comandas ligadas à mesa.",
      );
    } finally {
      setOcupadoId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Mapa de mesas"
        descricao="Acompanhe em tempo real o status de cada mesa: livre, reservada, ocupada ou bloqueada."
        acao={
          <>
            <Button variant="outline" onClick={onAbrirEditor}>
              <Box className="h-4 w-4" /> Editor 3D
            </Button>
            <Button
              variant="outline"
              onClick={() => void refetch()}
              carregando={isFetching}
            >
              <RefreshCw className="h-4 w-4" /> Atualizar
            </Button>
            {gestao ? (
              <Button onClick={abrirNova}>
                <Plus className="h-4 w-4" /> Nova mesa
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ResumoStatus rotulo="Livres" valor={contagem.livre} ponto="bg-success" />
        <ResumoStatus rotulo="Reservadas" valor={contagem.reservada} ponto="bg-primary" />
        <ResumoStatus rotulo="Ocupadas" valor={contagem.ocupada} ponto="bg-orange-400" />
        <ResumoStatus rotulo="Bloqueadas" valor={contagem.bloqueada} ponto="bg-muted-foreground" />
      </div>

      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-success" /> Livre
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-primary" /> Reservada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-orange-400" /> Ocupada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-muted-foreground" /> Bloqueada
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-success" /> Atualização automática ativa
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-52 rounded-2xl" />
          ))}
        </div>
      ) : error || !data ? (
        <EstadoErro
          mensagem={error instanceof Error ? error.message : "Não foi possível carregar o mapa de mesas."}
          aoTentarNovamente={() => void refetch()}
        />
      ) : mesas.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {mesas.map((mesa) => {
            const info = STATUS_MESA[mesa.status];
            const bloqueadaEfetiva = mesa.status === "bloqueada";
            return (
              <article
                key={mesa.id}
                className={cn(
                  "flex min-h-[220px] flex-col rounded-2xl border p-4 transition",
                  info.borda,
                  info.fundo,
                  !mesa.ativa && "opacity-60",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-2xl leading-none">{mesa.nome}</h2>
                      <Badge cor={info.badge}>
                        <span className={cn("h-1.5 w-1.5 rounded-full", info.ponto)} />
                        {info.rotulo}
                      </Badge>
                      {!mesa.ativa ? <Badge cor="neutral">Inativa</Badge> : null}
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" /> {mesa.capacidade} lugares
                      </span>
                      {mesa.area ? <span>{mesa.area}</span> : null}
                    </p>
                  </div>
                  {gestao ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => abrirEdicao(mesa)}
                        aria-label={`Editar ${mesa.nome}`}
                        title="Editar mesa"
                        className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={ocupadoId === mesa.id}
                        onClick={() => void alternarBloqueio(mesa)}
                        aria-label={bloqueadaEfetiva ? `Desbloquear ${mesa.nome}` : `Bloquear ${mesa.nome}`}
                        title={mesa.bloqueada ? "Desbloquear mesa" : "Bloquear mesa"}
                        className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-40"
                      >
                        {mesa.bloqueada ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex-1 space-y-2 text-sm">
                  {mesa.status === "ocupada" ? (
                    <div className="rounded-xl border border-orange-400/30 bg-background/40 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-orange-300">
                        <ReceiptText className="h-3.5 w-3.5" /> Comanda ativa
                      </p>
                      <p className="mt-1.5 font-medium">
                        Comanda #{mesa.comanda_numero ?? "—"} • {moedaBRL(mesa.comanda_total ?? 0)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {mesa.comanda_aberta_em
                          ? `Aberta há ${tempoRelativo(mesa.comanda_aberta_em)}`
                          : "Aberta"}
                        {mesa.comanda_garcom ? ` • Garçom: ${mesa.comanda_garcom}` : ""}
                      </p>
                    </div>
                  ) : null}

                  {mesa.status === "reservada" && mesa.reserva_codigo ? (
                    <div className="rounded-xl border border-primary/30 bg-background/40 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-gold">
                        <CalendarDays className="h-3.5 w-3.5" /> Reserva associada
                      </p>
                      <p className="mt-1.5 font-medium">
                        {mesa.reserva_codigo} • {mesa.reserva_hora} • {mesa.reserva_pessoas}{" "}
                        {mesa.reserva_pessoas === 1 ? "pessoa" : "pessoas"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {mesa.reserva_cliente}
                        {mesa.reserva_status ? ` • ${mesa.reserva_status}` : ""}
                      </p>
                    </div>
                  ) : null}

                  {bloqueadaEfetiva ? (
                    <div className="rounded-xl border border-border bg-background/40 p-3 text-xs text-muted-foreground">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em]">
                        <Lock className="h-3.5 w-3.5" /> Mesa bloqueada
                      </p>
                      <p className="mt-1.5">
                        {mesa.motivo_bloqueio || "Sem motivo informado. Não aceita abertura de comanda nem reservas."}
                      </p>
                    </div>
                  ) : null}

                  {mesa.status === "livre" ? (
                    <div className="rounded-xl border border-dashed border-success/30 bg-background/25 p-3 text-xs text-muted-foreground">
                      <p className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-success" /> Pronta para receber clientes ou
                        uma nova comanda.
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                  {mesa.status === "ocupada" && mesa.comanda_id ? (
                    <Link to="/admin/comandas" search={{ mesa: mesa.id }}>
                      <Button size="sm">
                        <ReceiptText className="h-3.5 w-3.5" /> Ver comanda
                      </Button>
                    </Link>
                  ) : null}
                  {(mesa.status === "livre" || mesa.status === "reservada") && mesa.ativa && !bloqueadaEfetiva ? (
                    <Link to="/admin/comandas" search={{ mesa: mesa.id }}>
                      <Button size="sm" variant="outline">
                        <ReceiptText className="h-3.5 w-3.5" /> Abrir comanda
                      </Button>
                    </Link>
                  ) : null}
                  {gestao ? (
                    <div className="ml-auto">
                      <BotaoExcluir
                        rotulo={`a mesa ${mesa.nome}`}
                        aoConfirmar={() => void excluir(mesa)}
                      />
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EstadoVazio
          titulo="Nenhuma mesa cadastrada"
          descricao={
            gestao
              ? "Cadastre as mesas do salão com nome e capacidade para liberar reservas e comandas."
              : "Peça ao administrador ou gerente para cadastrar as mesas do salão."
          }
          icone={<Users className="h-6 w-6" />}
          acao={
            gestao ? (
              <>
                <Button variant="outline" onClick={onAbrirEditor}>
                  <Box className="h-4 w-4" /> Montar salão em 3D
                </Button>
                <Button onClick={abrirNova}>
                  <Plus className="h-4 w-4" /> Nova mesa
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={onAbrirEditor}>
                <Box className="h-4 w-4" /> Ver salão em 3D
              </Button>
            )
          }
        />
      )}

      <Modal
        aberto={modalAberto}
        aoFechar={() => {
          if (!salvando) setModalAberto(false);
        }}
        titulo={form.id ? "Editar mesa" : "Nova mesa"}
        descricao="Defina o nome, a capacidade e a área da mesa. O status é calculado automaticamente pelas reservas e comandas."
        largura="max-w-xl"
      >
        <form onSubmit={salvar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Nome ou número"
              obrigatorio
              value={form.nome}
              onChange={(event) => setForm({ ...form, nome: event.target.value })}
              placeholder="Mesa 1, Mesa da janela..."
            />
            <Input
              label="Capacidade (lugares)"
              type="number"
              min={1}
              max={50}
              obrigatorio
              value={form.capacidade}
              onChange={(event) => setForm({ ...form, capacidade: Number(event.target.value) })}
            />
            <Input
              label="Área / ambiente"
              value={form.area}
              onChange={(event) => setForm({ ...form, area: event.target.value })}
              placeholder="Salão, varanda, área externa..."
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Posição X"
                type="number"
                step="0.01"
                value={form.posicao_x}
                onChange={(event) => setForm({ ...form, posicao_x: Number(event.target.value) })}
              />
              <Input
                label="Posição Y"
                type="number"
                step="0.01"
                value={form.posicao_y}
                onChange={(event) => setForm({ ...form, posicao_y: Number(event.target.value) })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-3 text-sm">
              <input
                type="checkbox"
                checked={form.ativa}
                onChange={(event) => setForm({ ...form, ativa: event.target.checked })}
                className="h-4 w-4 accent-[#B18A4A]"
              />
              Mesa ativa
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-3 text-sm">
              <input
                type="checkbox"
                checked={form.bloqueada}
                onChange={(event) => setForm({ ...form, bloqueada: event.target.checked })}
                className="h-4 w-4 accent-[#B18A4A]"
              />
              Mesa bloqueada
            </label>
          </div>
          {form.bloqueada ? (
            <Input
              label="Motivo do bloqueio"
              value={form.motivo_bloqueio}
              onChange={(event) => setForm({ ...form, motivo_bloqueio: event.target.value })}
              placeholder="Manutenção, evento privado..."
            />
          ) : null}
          {erroForm ? (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{erroForm}</p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setModalAberto(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button type="submit" carregando={salvando}>
              {form.id ? "Salvar alterações" : "Criar mesa"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function ResumoStatus({
  rotulo,
  valor,
  ponto,
}: {
  rotulo: string;
  valor: number;
  ponto: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className={cn("h-2 w-2 rounded-full", ponto)} /> {rotulo}
      </p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}
