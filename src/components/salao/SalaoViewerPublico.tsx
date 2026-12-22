import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Box,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Home,
  LoaderCircle,
  Map as MapIcon,
  Maximize2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { detectaWebGL } from "@/lib/device";
import { carregarSalaoPublico } from "@/lib/operacao";
import {
  boundsDeItens,
  boundsDoSetor,
  distanciaEnquadramento,
  ROTULO_MOTIVO_MESA,
} from "@/lib/salao";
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
  aspect: number,
): CameraSalao {
  const distancia = distanciaEnquadramento(bounds.largura, bounds.profundidade, aspect, 42);
  return {
    chave: `geral-${sequencia}`,
    posicao: [0, Math.max(8, distancia * 0.72), Math.max(8, distancia * 0.72)],
    alvo: [0, 0.55, 0],
  };
}

function cameraSetor(
  setor: SetorSalao,
  mesas: MesaSalaoPublica[],
  elementos: SalaoPublico["elementos"],
  centro: [number, number],
  sequencia: number,
  aspect: number,
): CameraSalao | null {
  const bounds = boundsDoSetor(setor.id, mesas, elementos);
  if (!bounds) return null;
  const distancia = distanciaEnquadramento(bounds.largura, bounds.profundidade, aspect, 42) * 0.92;
  const alvoX = bounds.centroX - centro[0];
  const alvoZ = bounds.centroY - centro[1];
  return {
    chave: `setor-${setor.id}-${sequencia}`,
    posicao: [alvoX, Math.max(4.4, distancia * 0.7), alvoZ + Math.max(4.4, distancia * 0.72)],
    alvo: [alvoX, 0.55, alvoZ],
  };
}

function cameraMesa(
  mesa: MesaSalaoPublica,
  centro: [number, number],
  sequencia: number,
  aspect: number,
): CameraSalao {
  const alvoX = mesa.posicao_x - centro[0];
  const alvoZ = mesa.posicao_y - centro[1];
  const fator = aspect < 0.85 ? 1.18 : 1;
  return {
    chave: `mesa-${mesa.id}-${sequencia}`,
    posicao: [alvoX + 1.75 * fator, 2.25 * fator, alvoZ + 2.55 * fator],
    alvo: [alvoX, Math.min(0.95, mesa.altura * 1.1), alvoZ],
  };
}

function LegendaDisponibilidade({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground",
        className,
      )}
    >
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
    </div>
  );
}

function DetalhesMesa({
  mesa,
  setor,
  data,
  hora,
  duracaoMin,
  pessoas,
  onReservar,
  onLimpar,
}: {
  mesa: MesaSalaoPublica;
  setor: SetorSalao | null;
  data: string;
  hora: string;
  duracaoMin: number | null;
  pessoas: number;
  onReservar?: () => void;
  onLimpar: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="eyebrow text-gold">Mesa selecionada</p>
          <h3 className="mt-1 font-display text-3xl uppercase leading-none text-white">
            {mesa.nome}
          </h3>
        </div>
        <button
          type="button"
          onClick={onLimpar}
          className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/60 transition hover:text-white"
          aria-label="Limpar seleção de mesa"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <dl className="space-y-1.5 text-xs text-white/70">
        <div className="flex items-center justify-between gap-2">
          <dt className="inline-flex items-center gap-1.5 text-white/45">
            <MapIcon className="h-3 w-3" /> Setor
          </dt>
          <dd>{setor?.nome ?? "Salão"}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="inline-flex items-center gap-1.5 text-white/45">
            <Users className="h-3 w-3" /> Capacidade
          </dt>
          <dd>
            {mesa.capacidade_min}–{mesa.capacidade} pessoas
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
            {duracaoMin ? ` · ${duracaoMin} min` : ""}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="inline-flex items-center gap-1.5 text-white/45">
            <CheckCircle2 className="h-3 w-3" /> Disponibilidade
          </dt>
          <dd className="text-success">
            Comporta {pessoas} {pessoas === 1 ? "pessoa" : "pessoas"}
          </dd>
        </div>
      </dl>
      <p className="flex items-start gap-1.5 text-[10px] leading-snug text-success">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        A vaga será validada novamente no servidor ao confirmar.
      </p>
      <div className="flex flex-wrap gap-2">
        {onReservar ? (
          <Button type="button" size="sm" className="flex-1" onClick={onReservar}>
            Continuar reserva
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="outline" onClick={onLimpar}>
          Limpar
        </Button>
      </div>
    </div>
  );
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
  const [expandido, setExpandido] = useState(false);
  const [painelMobileAberto, setPainelMobileAberto] = useState(false);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<CameraSalao>({
    chave: "inicial",
    posicao: [0, 18, 20],
    alvo: [0, 0.5, 0],
  });
  const sequencia = useRef(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const inicializadoRef = useRef(false);
  const ultimoAspectRef = useRef(0);
  const refitTimerRef = useRef<number | null>(null);
  const ultimaMesaFocada = useRef<string | null>(null);
  const avisoMesaRef = useRef<string | null>(null);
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
  const aspect = viewport.width > 0 && viewport.height > 0 ? viewport.width / viewport.height : 1.6;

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

  const presetRef = useRef(presetAtivo);
  presetRef.current = presetAtivo;
  const selecionadaRef = useRef<MesaSalaoPublica | null>(selecionada);
  selecionadaRef.current = selecionada;

  useEffect(() => {
    if (!consulta.data) inicializadoRef.current = false;
  }, [consulta.data]);

  useEffect(() => {
    const elemento = viewportRef.current;
    if (!elemento) return;
    const medir = () => {
      const rect = elemento.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      setViewport((anterior) => {
        const largura = Math.round(rect.width);
        const altura = Math.round(rect.height);
        if (anterior.width === largura && anterior.height === altura) return anterior;
        return { width: largura, height: altura };
      });
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(elemento);
    return () => observer.disconnect();
  }, [consulta.isLoading, salao?.publicado, mesas.length]);

  useEffect(() => {
    if (!expandido) {
      setPainelMobileAberto(false);
      return;
    }
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setExpandido(false);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", aoTeclar);
    };
  }, [expandido]);

  // Enquadramento inicial e reenquadramento quando o palco muda de tamanho (expandir/fechar/girar tela).
  useEffect(() => {
    if (!salao?.publicado || !mesas.length || viewport.width <= 0 || viewport.height <= 0) return;
    const aspectAtual = viewport.width / viewport.height;
    if (!inicializadoRef.current) {
      inicializadoRef.current = true;
      ultimoAspectRef.current = aspectAtual;
      sequencia.current += 1;
      setCamera(cameraGeral(bounds, sequencia.current, aspectAtual));
      return;
    }
    if (Math.abs(aspectAtual - ultimoAspectRef.current) < 0.04) return;
    ultimoAspectRef.current = aspectAtual;
    if (refitTimerRef.current) window.clearTimeout(refitTimerRef.current);
    refitTimerRef.current = window.setTimeout(() => {
      const preset = presetRef.current;
      const mesa = selecionadaRef.current;
      sequencia.current += 1;
      if (preset === "mesa" && mesa) {
        setCamera(cameraMesa(mesa, centro, sequencia.current, aspectAtual));
        return;
      }
      if (preset && preset !== "geral" && preset !== "mesa") {
        const setor = setores.find((item) => item.id === preset);
        if (setor) {
          const destino = cameraSetor(setor, mesas, elementos, centro, sequencia.current, aspectAtual);
          if (destino) {
            setCamera(destino);
            return;
          }
        }
      }
      setCamera(cameraGeral(bounds, sequencia.current, aspectAtual));
    }, 180);
    return () => {
      if (refitTimerRef.current) window.clearTimeout(refitTimerRef.current);
    };
  }, [viewport.width, viewport.height, salao?.publicado, mesas.length, bounds, centro, setores, mesas, elementos]);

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
      setCamera(cameraMesa(mesa, centro, sequencia.current, aspect));
    }
  }, [selecionadaId, mesas, centro, modoVisualizacao, podeSelecionar, suportaWebgl, consulta.data, aspect]);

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
      setCamera(cameraGeral(bounds, sequencia.current, aspect));
      return;
    }
    if (id === "mesa" && selecionada) {
      setCamera(cameraMesa(selecionada, centro, sequencia.current, aspect));
      return;
    }
    const setor = setores.find((item) => item.id === id);
    if (!setor) return;
    const destino = cameraSetor(setor, mesas, elementos, centro, sequencia.current, aspect);
    if (destino) setCamera(destino);
  };

  const voltarVisaoInicial = () => {
    if (selecionada && presetAtivo === "mesa") {
      irParaPreset("geral");
      return;
    }
    irParaPreset("geral");
  };

  const continuarReserva = () => {
    if (expandido) {
      setExpandido(false);
      window.setTimeout(() => onReservar?.(), 180);
      return;
    }
    onReservar?.();
  };

  const selecao: SelecaoSalao | null = selecionada
    ? { tipo: "mesa", id: selecionada.id }
    : null;

  if (consulta.isLoading) {
    return (
      <div className={cn("space-y-3", className)}>
        <Skeleton className="h-[460px] rounded-3xl sm:h-[560px] lg:h-[620px]" />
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

  const mostrarCanvas = modoVisualizacao === "3d" && suportaWebgl;

  return (
    <div
      className={cn(
        "flex min-w-0 max-w-full flex-col overflow-hidden border border-border bg-[#131210]",
        expandido
          ? "fixed inset-0 z-[110] h-[100dvh] w-screen rounded-none border-0"
          : cn("rounded-3xl", className),
      )}
      role={expandido ? "dialog" : undefined}
      aria-modal={expandido ? true : undefined}
      aria-label={expandido ? "Salão 3D expandido" : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-card/70 px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
            <Box className="h-3 w-3" /> Salão 3D
          </span>
          {salao.demonstrativo ? (
            <span className="hidden rounded-full border border-border bg-background/50 px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground lg:inline-flex">
              Layout demonstrativo editável
            </span>
          ) : null}
          {horarioPronto ? (
            <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground lg:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
              Disponibilidade atualizada
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {suportaWebgl ? (
            <div className="flex rounded-full border border-border bg-background/50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setModoVisualizacao("3d")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition",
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
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition",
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
          {mostrarCanvas ? (
            <button
              type="button"
              onClick={voltarVisaoInicial}
              className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
              title="Voltar à visão inicial"
              aria-label="Voltar à visão inicial"
            >
              <Home className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setExpandido((atual) => !atual)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[10px] font-semibold uppercase tracking-[0.1em] transition sm:px-3.5 sm:text-[11px]",
              expandido
                ? "border border-white/20 bg-white/10 text-white hover:bg-white/15"
                : "bg-primary text-primary-foreground shadow-[0_12px_30px_-14px_rgba(177,138,74,0.95)] hover:brightness-110",
            )}
          >
            {expandido ? (
              <>
                <X className="h-3.5 w-3.5" /> Fechar
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" /> Expandir salão 3D
              </>
            )}
          </button>
        </div>
      </div>

      <div className="hide-scrollbar flex w-full min-w-0 items-center gap-1.5 overflow-x-auto border-b border-border/60 bg-card/40 px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={() => {
            irParaPreset("geral");
            if (modoVisualizacao === "2d") onSelecionar(null);
          }}
          className={cn(
            "shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
            presetAtivo === "geral"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background/40 text-muted-foreground hover:border-primary/50 hover:text-foreground",
          )}
        >
          Visão geral
        </button>
        {setoresComConteudo.map((setor) => (
          <button
            key={setor.id}
            type="button"
            onClick={() => {
              if (modoVisualizacao === "2d") {
                setPresetAtivo(setor.id);
                onSelecionar(null);
                return;
              }
              irParaPreset(setor.id);
            }}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
              presetAtivo === setor.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background/40 text-muted-foreground hover:border-primary/50 hover:text-foreground",
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: setor.cor }} />
            {setor.nome}
          </button>
        ))}
        {selecionada && mostrarCanvas ? (
          <button
            type="button"
            onClick={() => irParaPreset("mesa")}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
              presetAtivo === "mesa"
                ? "border-[#F0C674] bg-[#F0C674] text-[#171715]"
                : "border-gold/40 bg-gold/10 text-gold hover:border-gold/70",
            )}
          >
            Focar {selecionada.nome}
          </button>
        ) : null}
      </div>

      <div
        className={cn(
          "flex min-h-0 flex-1",
          expandido ? "relative flex-col lg:flex-row" : "flex-col",
        )}
      >
        <div
          ref={viewportRef}
          className={cn(
            "relative min-h-0 w-full overflow-hidden bg-[#131210]",
            expandido ? "flex-1" : "h-[440px] sm:h-[540px] lg:h-[620px] xl:h-[660px]",
          )}
        >
          {mostrarCanvas ? (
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
            <div className="pointer-events-none absolute left-3 top-3 max-w-[260px] rounded-xl border border-border bg-black/65 px-3 py-2 text-[11px] leading-snug text-white/75 backdrop-blur">
              Este dispositivo não suporta WebGL. Exibindo a planta 2D com a mesma disponibilidade
              real.
            </div>
          ) : null}

          {!hora ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto max-w-md rounded-2xl border border-gold/30 bg-black/75 px-4 py-2.5 text-center text-xs leading-relaxed text-white/85 backdrop-blur sm:bottom-4">
              <CalendarDays className="mr-1.5 inline h-3.5 w-3.5 text-gold" />
              Escolha data, quantidade de pessoas e horário para ver a disponibilidade real e
              selecionar sua mesa.
            </div>
          ) : null}

          {hora && motivoBloqueioHorario ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto max-w-md rounded-2xl border border-danger/35 bg-black/80 px-4 py-2.5 text-center text-xs text-danger backdrop-blur sm:bottom-4">
              {motivoBloqueioHorario} Escolha outro horário para selecionar uma mesa.
            </div>
          ) : null}

          {hora && !motivoBloqueioHorario && !selecionada && podeSelecionar ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto w-fit max-w-[92%] rounded-full border border-white/10 bg-black/55 px-3 py-1.5 text-center text-[10px] uppercase tracking-[0.1em] text-white/60 backdrop-blur sm:bottom-4">
              Toque em uma mesa dourada para selecionar
            </div>
          ) : null}
        </div>

        {expandido ? (
          <>
            <aside className="hidden min-h-0 w-[310px] shrink-0 flex-col border-l border-border/70 bg-card/70 p-4 lg:flex">
              <div className="min-h-0 flex-1 overflow-y-auto">
                {selecionada ? (
                  <DetalhesMesa
                    mesa={selecionada}
                    setor={setorSelecionado}
                    data={data}
                    hora={hora}
                    duracaoMin={salao.duracao_min}
                    pessoas={pessoas}
                    onReservar={continuarReserva}
                    onLimpar={() => onSelecionar(null)}
                  />
                ) : (
                  <div className="rounded-2xl border border-border bg-background/40 p-4">
                    <p className="eyebrow text-gold">Modo expandido</p>
                    <h3 className="mt-1 font-display text-2xl uppercase leading-none text-white">
                      Escolha sua mesa
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-white/60">
                      {podeSelecionar
                        ? "Toque em uma mesa disponível no salão para ver os detalhes e continuar a reserva."
                        : "Escolha data, pessoas e horário para liberar a seleção de mesas."}
                    </p>
                    <ul className="mt-3 space-y-1.5 text-[11px] text-white/45">
                      <li>Arraste para girar a câmera.</li>
                      <li>Use o scroll ou pinça para aproximar.</li>
                      <li>Use os botões acima para trocar de setor ou voltar à visão geral.</li>
                    </ul>
                  </div>
                )}
              </div>
              <LegendaDisponibilidade className="mt-3 border-t border-border/60 pt-3" />
            </aside>

            <div className="relative shrink-0 border-t border-border/70 bg-card/95 pb-[env(safe-area-inset-bottom)] lg:hidden">
              {painelMobileAberto ? (
                <div className="absolute inset-x-0 bottom-full z-20 max-h-[42dvh] overflow-y-auto border-t border-border/70 bg-card/95 px-4 py-4 shadow-[0_-18px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur">
                  {selecionada ? (
                    <DetalhesMesa
                      mesa={selecionada}
                      setor={setorSelecionado}
                      data={data}
                      hora={hora}
                      duracaoMin={salao.duracao_min}
                      pessoas={pessoas}
                      onReservar={continuarReserva}
                      onLimpar={() => onSelecionar(null)}
                    />
                  ) : (
                    <p className="text-xs leading-relaxed text-white/55">
                      {podeSelecionar
                        ? "Toque em uma mesa disponível para ver nome, setor, capacidade e continuar a reserva."
                        : "Escolha data, quantidade de pessoas e horário para ver a disponibilidade real."}
                    </p>
                  )}
                  <LegendaDisponibilidade className="mt-4 border-t border-border/60 pt-3" />
                </div>
              ) : null}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPainelMobileAberto((atual) => !atual)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-gold">
                      {selecionada ? "Mesa selecionada" : "Salão expandido"}
                    </span>
                    <span className="mt-0.5 block truncate text-sm font-medium text-white">
                      {selecionada
                        ? `${selecionada.nome} · ${selecionada.capacidade_min}–${selecionada.capacidade} pessoas`
                        : podeSelecionar
                          ? "Toque em uma mesa dourada"
                          : "Escolha data, pessoas e horário"}
                    </span>
                  </span>
                  {painelMobileAberto ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-white/60" />
                  ) : (
                    <ChevronUp className="h-4 w-4 shrink-0 text-white/60" />
                  )}
                </button>
                {selecionada && onReservar && !painelMobileAberto ? (
                  <Button type="button" size="sm" className="mr-3 shrink-0" onClick={continuarReserva}>
                    Continuar
                  </Button>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </div>

      {!expandido ? (
        <>
          {selecionada ? (
            <div className="border-t border-border/80 bg-card/70 p-4 sm:p-5">
              <div className="mx-auto max-w-xl">
                <DetalhesMesa
                  mesa={selecionada}
                  setor={setorSelecionado}
                  data={data}
                  hora={hora}
                  duracaoMin={salao.duracao_min}
                  pessoas={pessoas}
                  onReservar={continuarReserva}
                  onLimpar={() => onSelecionar(null)}
                />
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/80 bg-card/60 px-4 py-2.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <LegendaDisponibilidade />
            <span className="ml-auto hidden items-center gap-1.5 sm:inline-flex">
              Arraste para girar · role ou pinça para aproximar
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}

export default SalaoViewerPublico;
