import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Box,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  LoaderCircle,
  Map as MapIcon,
  Maximize2,
  RotateCcw,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { detectaWebGL } from "@/lib/device";
import { carregarSalaoPublico } from "@/lib/operacao";
import { boundsDeItens, boundsDoSetor, ROTULO_MOTIVO_MESA } from "@/lib/salao";
import type { MesaSalaoPublica, SalaoPublico, SetorSalao } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SalaoPlanta2D } from "./SalaoPlanta2D";
import type { CameraSalao, MesaCena, SelecaoSalao } from "./SalaoCanvas";

const SalaoCanvas = lazy(() => import("./SalaoCanvas"));

export type SalaoViewerPublicoProps = {
  data: string;
  hora: string;
  pessoas: number;
  selecionadaId: string | null;
  onSelecionar: (mesa: MesaSalaoPublica | null) => void;
  onReservar?: () => void;
  className?: string;
};

function centrarMesa(mesa: MesaSalaoPublica): MesaCena {
  return {
    ...mesa,
    status: mesa.status,
    ativo: true,
  };
}

function cameraGeral(
  bounds: ReturnType<typeof boundsDeItens>,
  sequencia: number,
): CameraSalao {
  const maior = Math.max(bounds.largura, bounds.profundidade);
  const distancia = maior * 0.92 + 5.2;
  return {
    chave: `geral-${sequencia}`,
    posicao: [0, distancia * 0.78, distancia * 0.72],
    alvo: [0, 0.55, 0],
  };
}

function cameraSetor(
  setor: SetorSalao,
  mesas: MesaSalaoPublica[],
  elementos: SalaoPublico["elementos"],
  centro: [number, number],
  sequencia: number,
): CameraSalao | null {
  const bounds = boundsDoSetor(setor.id, mesas, elementos);
  if (!bounds) return null;
  const maior = Math.max(bounds.largura, bounds.profundidade);
  const distancia = maior * 0.72 + 3.8;
  const alvoX = bounds.centroX - centro[0];
  const alvoZ = bounds.centroY - centro[1];
  return {
    chave: `setor-${setor.id}-${sequencia}`,
    posicao: [alvoX, Math.min(9, distancia * 0.72), alvoZ + distancia * 0.8],
    alvo: [alvoX, 0.55, alvoZ],
  };
}

function cameraMesa(
  mesa: MesaSalaoPublica,
  centro: [number, number],
  sequencia: number,
): CameraSalao {
  const alvoX = mesa.posicao_x - centro[0];
  const alvoZ = mesa.posicao_y - centro[1];
  return {
    chave: `mesa-${mesa.id}-${sequencia}`,
    posicao: [alvoX + 1.75, 2.25, alvoZ + 2.55],
    alvo: [alvoX, Math.min(0.95, mesa.altura * 1.1), alvoZ],
  };
}

export function SalaoViewerPublico({
  data,
  hora,
  pessoas,
  selecionadaId,
  onSelecionar,
  onReservar,
  className,
}: SalaoViewerPublicoProps) {
  const [suportaWebgl] = useState(() => detectaWebGL());
  const [modoVisualizacao, setModoVisualizacao] = useState<"3d" | "2d">(
    suportaWebgl ? "3d" : "2d",
  );
  const [presetAtivo, setPresetAtivo] = useState("geral");
  const [camera, setCamera] = useState<CameraSalao>({
    chave: "inicial",
    posicao: [0, 11, 13],
    alvo: [0, 0.5, 0],
  });
  const sequencia = useRef(0);
  const cameraInicialDefinida = useRef(false);
  const ultimaMesaFocada = useRef<string | null>(null);
  const avisoMesaRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const selecionarRef = useRef(onSelecionar);
  selecionarRef.current = onSelecionar;

  const consulta = useQuery({
    queryKey: ["deliave", "salao-publico", data, hora || null, pessoas],
    queryFn: () =>
      carregarSalaoPublico({
        data: data || null,
        hora: hora || null,
        pessoas,
      }),
    enabled: Boolean(data),
    staleTime: 10_000,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });

  const salao = consulta.data;
  const mesas = useMemo(() => salao?.mesas ?? [], [salao]);
  const elementos = useMemo(() => salao?.elementos ?? [], [salao]);
  const setores = useMemo(() => salao?.setores ?? [], [salao]);
  const bounds = useMemo(
    () =>
      boundsDeItens([
        ...mesas.map((mesa) => ({
          posicao_x: mesa.posicao_x,
          posicao_y: mesa.posicao_y,
          rotacao: mesa.rotacao,
          largura: mesa.largura,
          profundidade: mesa.profundidade,
        })),
        ...elementos.map((elemento) => ({
          posicao_x: elemento.posicao_x,
          posicao_y: elemento.posicao_y,
          rotacao: elemento.rotacao,
          largura: elemento.largura,
          profundidade: elemento.profundidade,
        })),
      ]),
    [mesas, elementos],
  );
  const centro = useMemo<[number, number]>(() => [bounds.centroX, bounds.centroY], [bounds]);
  const mesasCena = useMemo(() => mesas.map(centrarMesa), [mesas]);

  const selecionada = useMemo(
    () => mesas.find((mesa) => mesa.id === selecionadaId) ?? null,
    [mesas, selecionadaId],
  );
  const setorSelecionado = useMemo(
    () => setores.find((setor) => setor.id === selecionada?.setor_id) ?? null,
    [setores, selecionada],
  );
  const setoresComConteudo = useMemo(
    () => setores.filter((setor) => boundsDoSetor(setor.id, mesas, elementos) !== null),
    [setores, mesas, elementos],
  );

  const horarioPronto = Boolean(hora) && Boolean(salao?.turno_encontrado);
  const motivoBloqueioHorario =
    hora && salao && salao.motivo ? ROTULO_MOTIVO_MESA[salao.motivo] ?? "Horário indisponível." : null;
  const podeSelecionar =
    Boolean(salao?.publicado) && horarioPronto && salao?.turno_encontrado === true;

  useEffect(() => {
    if (!salao?.publicado || !mesas.length) return;
    if (cameraInicialDefinida.current) return;
    cameraInicialDefinida.current = true;
    sequencia.current += 1;
    setCamera(cameraGeral(bounds, sequencia.current));
  }, [salao?.publicado, mesas.length, bounds]);

  useEffect(() => {
    if (!selecionadaId) {
      ultimaMesaFocada.current = null;
      return;
    }
    if (!consulta.data) return;
    const mesa = mesas.find((item) => item.id === selecionadaId);
    if (!mesa) {
      ultimaMesaFocada.current = null;
      if (avisoMesaRef.current !== `${selecionadaId}-ausente`) {
        avisoMesaRef.current = `${selecionadaId}-ausente`;
        toast.info("A mesa selecionada não está mais disponível.");
        selecionarRef.current(null);
      }
      return;
    }
    if (podeSelecionar && mesa.status !== "disponivel") {
      ultimaMesaFocada.current = null;
      if (avisoMesaRef.current !== `${mesa.id}-${mesa.status}`) {
        avisoMesaRef.current = `${mesa.id}-${mesa.status}`;
        toast.info(`${mesa.nome} não está mais disponível neste horário.`);
        selecionarRef.current(null);
      }
      return;
    }
    if (ultimaMesaFocada.current === selecionadaId) return;
    ultimaMesaFocada.current = selecionadaId;
    setPresetAtivo("mesa");
    if (modoVisualizacao === "3d" && suportaWebgl) {
      sequencia.current += 1;
      setCamera(cameraMesa(mesa, centro, sequencia.current));
    }
  }, [selecionadaId, mesas, centro, modoVisualizacao, podeSelecionar, suportaWebgl, consulta.data]);

  const selecionarMesa = (id: string) => {
    if (!podeSelecionar) return;
    const mesa = mesas.find((item) => item.id === id);
    if (!mesa || mesa.status !== "disponivel") return;
    avisoMesaRef.current = null;
    onSelecionar(mesa);
  };

  const irParaPreset = (id: string) => {
    setPresetAtivo(id);
    sequencia.current += 1;
    if (id === "geral") {
      setCamera(cameraGeral(bounds, sequencia.current));
      return;
    }
    if (id === "mesa" && selecionada) {
      setCamera(cameraMesa(selecionada, centro, sequencia.current));
      return;
    }
    const setor = setores.find((item) => item.id === id);
    if (!setor) return;
    const destino = cameraSetor(setor, mesas, elementos, centro, sequencia.current);
    if (destino) setCamera(destino);
  };

  const tentarTelaCheia = () => {
    const elemento = containerRef.current;
    if (!elemento) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    void elemento.requestFullscreen?.().catch(() => undefined);
  };

  const selecao: SelecaoSalao | null = selecionada
    ? { tipo: "mesa", id: selecionada.id }
    : null;

  if (consulta.isLoading) {
    return (
      <div className={cn("space-y-3", className)}>
        <Skeleton className="h-[420px] rounded-2xl sm:h-[480px]" />
      </div>
    );
  }

  if (consulta.isError) {
    return (
      <EstadoErro
        mensagem={
          consulta.error instanceof Error
            ? consulta.error.message
            : "Não foi possível carregar o salão 3D."
        }
        aoTentarNovamente={() => void consulta.refetch()}
      />
    );
  }

  if (!salao?.publicado) {
    return (
      <EstadoVazio
        titulo="Mapa 3D ainda não publicado"
        descricao="A equipe está preparando o salão. Use o formulário abaixo para reservar sua mesa."
        icone={<MapIcon className="h-6 w-6" />}
      />
    );
  }

  if (!mesas.length) {
    return (
      <EstadoVazio
        titulo="Nenhuma mesa publicada no salão"
        descricao="As mesas ativas aparecerão aqui assim que forem cadastradas pela equipe."
        icone={<Box className="h-6 w-6" />}
      />
    );
  }

  return (
    <div ref={containerRef} className={cn("overflow-hidden rounded-2xl border border-border bg-[#131210]", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-card/70 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
            <Box className="h-3 w-3" /> Salão 3D
          </span>
          {salao.demonstrativo ? (
            <span className="rounded-full border border-border bg-background/50 px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Layout demonstrativo editável
            </span>
          ) : null}
          {horarioPronto ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
              Disponibilidade atualizada
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          {suportaWebgl ? (
            <div className="flex rounded-full border border-border bg-background/50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setModoVisualizacao("3d")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition",
                  modoVisualizacao === "3d"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Eye className="h-3 w-3" /> 3D
              </button>
              <button
                type="button"
                onClick={() => setModoVisualizacao("2d")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition",
                  modoVisualizacao === "2d"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <MapIcon className="h-3 w-3" /> 2D
              </button>
            </div>
          ) : (
            <span className="rounded-full border border-border bg-background/50 px-2.5 py-1 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              Planta 2D
            </span>
          )}
          {modoVisualizacao === "3d" && suportaWebgl ? (
            <button
              type="button"
              onClick={tentarTelaCheia}
              className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"
              aria-label="Tela cheia"
              title="Tela cheia"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative">
        <div className="relative h-[380px] w-full sm:h-[460px] lg:h-[500px]">
          {modoVisualizacao === "3d" && suportaWebgl ? (
            <Suspense
              fallback={
                <div className="grid h-full place-items-center bg-[#131210] text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle className="h-4 w-4 animate-spin" /> Preparando o salão em 3D...
                  </span>
                </div>
              }
            >
              <SalaoCanvas
                modo="cliente"
                setores={setores}
                mesas={mesasCena}
                elementos={elementos}
                camera={camera}
                selecionado={selecao}
                onSelecionarMesa={podeSelecionar ? selecionarMesa : undefined}
              />
            </Suspense>
          ) : (
            <div className="h-full w-full bg-[#17150f] p-2">
              <SalaoPlanta2D
                modo="cliente"
                setores={setores}
                mesas={mesasCena}
                elementos={elementos}
                selecionado={selecao}
                setorDestaque={presetAtivo !== "geral" && presetAtivo !== "mesa" ? presetAtivo : null}
                onSelecionarMesa={podeSelecionar ? selecionarMesa : undefined}
                onSelecionarSetor={(id) => {
                  setPresetAtivo(id);
                  onSelecionar(null);
                }}
              />
            </div>
          )}

          {!suportaWebgl ? (
            <div className="pointer-events-none absolute left-3 top-3 max-w-[240px] rounded-xl border border-border bg-black/65 px-3 py-2 text-[11px] leading-snug text-white/75 backdrop-blur">
              Este dispositivo não suporta WebGL. Exibindo a planta 2D com a mesma disponibilidade
              real.
            </div>
          ) : null}

          {!hora ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-12 mx-auto max-w-md rounded-2xl border border-gold/30 bg-black/70 px-4 py-3 text-center text-xs leading-relaxed text-white/80 backdrop-blur sm:bottom-4">
              <CalendarDays className="mr-1.5 inline h-3.5 w-3.5 text-gold" />
              Escolha data, quantidade de pessoas e horário para ver a disponibilidade real e
              selecionar sua mesa.
            </div>
          ) : null}

          {hora && motivoBloqueioHorario ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-12 mx-auto max-w-md rounded-2xl border border-danger/35 bg-black/75 px-4 py-3 text-center text-xs text-danger backdrop-blur sm:bottom-4">
              {motivoBloqueioHorario} Escolha outro horário para selecionar uma mesa.
            </div>
          ) : null}

          {modoVisualizacao === "3d" && suportaWebgl ? (
            <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-24px)] flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => irParaPreset("geral")}
                className={cn(
                  "pointer-events-auto rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
                  presetAtivo === "geral"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-white/15 bg-black/55 text-white/75 hover:border-primary/50 hover:text-white",
                )}
              >
                Visão geral
              </button>
              {setoresComConteudo.map((setor) => (
                <button
                  key={setor.id}
                  type="button"
                  onClick={() => irParaPreset(setor.id)}
                  className={cn(
                    "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
                    presetAtivo === setor.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-white/15 bg-black/55 text-white/75 hover:border-primary/50 hover:text-white",
                  )}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: setor.cor }}
                  />
                  {setor.nome}
                </button>
              ))}
            </div>
          ) : (
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
              {setoresComConteudo.map((setor) => (
                <button
                  key={setor.id}
                  type="button"
                  onClick={() => {
                    setPresetAtivo(setor.id);
                    onSelecionar(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
                    presetAtivo === setor.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-white/15 bg-black/55 text-white/75 hover:border-primary/50 hover:text-white",
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: setor.cor }} />
                  {setor.nome}
                </button>
              ))}
            </div>
          )}

          {selecionada ? (
            <aside className="absolute inset-x-3 bottom-3 z-10 rounded-2xl border border-gold/35 bg-[#171612]/95 p-4 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.95)] backdrop-blur sm:inset-x-auto sm:right-3 sm:top-3 sm:bottom-auto sm:w-[270px]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="eyebrow text-gold">Mesa selecionada</p>
                  <h3 className="mt-1 font-display text-3xl uppercase leading-none text-white">
                    {selecionada.nome}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onSelecionar(null)}
                  className="grid h-7 w-7 place-items-center rounded-full border border-white/10 text-white/60 transition hover:text-white"
                  aria-label="Limpar seleção de mesa"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs text-white/70">
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-white/45">
                    <MapIcon className="h-3 w-3" /> Setor
                  </dt>
                  <dd>{setorSelecionado?.nome ?? "Salão"}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-white/45">
                    <Users className="h-3 w-3" /> Capacidade
                  </dt>
                  <dd>
                    {selecionada.capacidade_min}–{selecionada.capacidade} pessoas
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-white/45">
                    <CalendarDays className="h-3 w-3" /> Data
                  </dt>
                  <dd>{data ? data.split("-").reverse().join("/") : "—"}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-white/45">
                    <Clock className="h-3 w-3" /> Horário
                  </dt>
                  <dd>
                    {hora}
                    {salao.duracao_min ? ` · ${salao.duracao_min} min` : ""}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex items-center gap-1.5 text-[10px] leading-snug text-success">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                A vaga será validada novamente no servidor ao confirmar.
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {onReservar ? (
                  <Button type="button" size="sm" className="flex-1" onClick={onReservar}>
                    Continuar reserva
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onSelecionar(null)}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Limpar
                </Button>
              </div>
            </aside>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/80 bg-card/60 px-4 py-2.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gold" /> Disponível
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#F0C674] ring-2 ring-[#F0C674]/30" /> Selecionada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#8a8478]" /> Indisponível
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-danger" /> Bloqueada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#6f6a60]" /> Capacidade incompatível
          </span>
          <span className="ml-auto hidden items-center gap-1.5 sm:inline-flex">
            Arraste para girar · role ou pinça para aproximar
          </span>
        </div>
      </div>
    </div>
  );
}

export default SalaoViewerPublico;
