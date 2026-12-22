import "@google/model-viewer";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import {
  Box,
  LoaderCircle,
  Minus,
  Plus,
  RotateCcw,
  Smartphone,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  detectarPlataformaAr,
  ehNavegadorInApp,
  mensagemArIndisponivel,
} from "@/lib/ar";
import {
  calcularEscalaVetorial,
  escalaAjusteValida,
  type DimensoesProduto,
} from "@/lib/produto-3d";
import { obterDimensoesModelo, type DimensoesModelo3D } from "@/lib/glb";
import type { Hotspot3D } from "@/lib/types";
import { cn } from "@/lib/utils";

type ModelViewerComMetodos = ModelViewerElement & {
  updateFraming?: () => Promise<void>;
  jumpCameraToGoal?: () => void;
};

export type EstadoViewer3D = {
  carregando: boolean;
  progresso: number;
  carregado: boolean;
  erro: string | null;
  arSuportado: boolean;
  escalaNormalizada: boolean;
  arStatus: string | null;
};

export const ESTADO_VIEWER_3D_INICIAL: EstadoViewer3D = {
  carregando: true,
  progresso: 0,
  carregado: false,
  erro: null,
  arSuportado: false,
  escalaNormalizada: false,
  arStatus: null,
};

export type DadosModelo3D = {
  dimensoes: { x: number; y: number; z: number };
  escala: { x: number; y: number; z: number } | null;
  normalizado: boolean;
};

export type ModelViewer3DProps = {
  src: string;
  usdzUrl?: string | null;
  alt: string;
  dimensoesReais?: DimensoesProduto | null;
  escalaAjuste?: number;
  hotspots?: Hotspot3D[];
  habilitarAr?: boolean;
  className?: string;
  mostrarDicaAr?: boolean;
  mostrarBotaoAr?: boolean;
  mostrarControles?: boolean;
  onEstado?: (estado: EstadoViewer3D) => void;
  onDadosModelo?: (dados: DadosModelo3D) => void;
};

const ORBIT_INICIAL = "0deg 72deg 112%";
const FOV_INICIAL = 38;
const LIMITE_CARREGAMENTO_MS = 60_000;

export function ModelViewer3D({
  src,
  usdzUrl,
  alt,
  dimensoesReais,
  escalaAjuste = 1,
  hotspots = [],
  habilitarAr = false,
  className,
  mostrarDicaAr = true,
  mostrarBotaoAr = true,
  mostrarControles = false,
  onEstado,
  onDadosModelo,
}: ModelViewer3DProps) {
  const viewerRef = useRef<ModelViewerComMetodos | null>(null);
  const onEstadoRef = useRef(onEstado);
  const onDadosModeloRef = useRef(onDadosModelo);
  onEstadoRef.current = onEstado;
  onDadosModeloRef.current = onDadosModelo;

  const [estado, setEstado] = useState<EstadoViewer3D>(ESTADO_VIEWER_3D_INICIAL);
  const [tentativa, setTentativa] = useState(0);
  const [hotspotAtivoId, setHotspotAtivoId] = useState<string | null>(null);
  const [erroAr, setErroAr] = useState<string | null>(null);
  const [abrindoAr, setAbrindoAr] = useState(false);
  const [fov, setFov] = useState(FOV_INICIAL);
  const [dimensoesModelo, setDimensoesModelo] = useState<DimensoesModelo3D | null>(null);
  const [lendoDimensoes, setLendoDimensoes] = useState(true);

  const plataforma = useMemo(() => detectarPlataformaAr(), []);
  const emApp = useMemo(() => ehNavegadorInApp(), []);
  const hotspotAtivo = useMemo(
    () => hotspots.find((hotspot) => hotspot.id === hotspotAtivoId) ?? null,
    [hotspots, hotspotAtivoId],
  );

  const atualizar = useCallback((patch: Partial<EstadoViewer3D>) => {
    setEstado((atual) => ({ ...atual, ...patch }));
  }, []);

  useEffect(() => {
    onEstadoRef.current?.(estado);
  }, [estado]);

  const larguraReal = dimensoesReais?.largura ?? null;
  const alturaReal = dimensoesReais?.altura ?? null;
  const profundidadeReal = dimensoesReais?.profundidade ?? null;
  const dimensoesReaisEstaveis = useMemo(
    () =>
      larguraReal && alturaReal && profundidadeReal
        ? { largura: larguraReal, altura: alturaReal, profundidade: profundidadeReal }
        : null,
    [larguraReal, alturaReal, profundidadeReal],
  );
  const escalaVetorial = useMemo(
    () =>
      calcularEscalaVetorial({
        dimensoesModelo,
        dimensoesReais: dimensoesReaisEstaveis,
        escalaAjuste: escalaAjusteValida(escalaAjuste),
      }),
    [dimensoesModelo, dimensoesReaisEstaveis, escalaAjuste],
  );
  const escalaNormalizadaRef = useRef(escalaVetorial.normalizado);
  escalaNormalizadaRef.current = escalaVetorial.normalizado;
  const escalaTexto = `${escalaVetorial.x.toFixed(6)} ${escalaVetorial.y.toFixed(6)} ${escalaVetorial.z.toFixed(6)}`;
  const chaveModelo = `${src}:${tentativa}`;

  useEffect(() => {
    let ativo = true;
    setLendoDimensoes(true);
    setDimensoesModelo(null);
    obterDimensoesModelo(src).then((dimensoes) => {
      if (!ativo) return;
      setDimensoesModelo(dimensoes);
      setLendoDimensoes(false);
    });
    return () => {
      ativo = false;
    };
  }, [src, tentativa]);

  useEffect(() => {
    if (lendoDimensoes) return;
    atualizar({ escalaNormalizada: escalaVetorial.normalizado });
    if (dimensoesModelo) {
      onDadosModeloRef.current?.({
        dimensoes: dimensoesModelo,
        escala: escalaVetorial.normalizado
          ? { x: escalaVetorial.x, y: escalaVetorial.y, z: escalaVetorial.z }
          : null,
        normalizado: escalaVetorial.normalizado,
      });
    }
  }, [lendoDimensoes, dimensoesModelo, escalaVetorial, atualizar]);

  useEffect(() => {
    if (lendoDimensoes) return;
    const el = viewerRef.current;
    setHotspotAtivoId(null);
    setErroAr(null);
    setAbrindoAr(false);
    setFov(FOV_INICIAL);
    setEstado({
      ...ESTADO_VIEWER_3D_INICIAL,
      escalaNormalizada: escalaNormalizadaRef.current,
    });
    if (!el) return;

    let finalizado = false;
    const tempos: number[] = [];
    const tempoLimite = window.setTimeout(() => {
      if (finalizado) return;
      finalizado = true;
      atualizar({
        carregando: false,
        erro: "O carregamento do modelo demorou mais que o esperado. Verifique a conexão e tente novamente.",
      });
    }, LIMITE_CARREGAMENTO_MS);

    const verificarSuporteAr = () => {
      const atual = viewerRef.current;
      if (!atual) return;
      atualizar({ arSuportado: Boolean(atual.canActivateAR) });
    };

    const aoProgredir = (evento: Event) => {
      const detalhe = (evento as CustomEvent<{ totalProgress?: number }>).detail;
      const valor = Number(detalhe?.totalProgress);
      if (Number.isFinite(valor)) {
        atualizar({ progresso: Math.min(100, Math.max(0, Math.round(valor * 100))) });
      }
    };

    const aoCarregar = () => {
      if (finalizado) return;
      finalizado = true;
      window.clearTimeout(tempoLimite);
      atualizar({
        carregando: false,
        progresso: 100,
        carregado: true,
        erro: null,
      });
      verificarSuporteAr();
      tempos.push(window.setTimeout(verificarSuporteAr, 350));
      tempos.push(window.setTimeout(verificarSuporteAr, 1200));
      tempos.push(window.setTimeout(verificarSuporteAr, 2500));
    };

    const aoFalhar = () => {
      if (finalizado) return;
      finalizado = true;
      window.clearTimeout(tempoLimite);
      atualizar({
        carregando: false,
        carregado: false,
        erro: "Não foi possível carregar o modelo 3D. Verifique se o arquivo GLB é válido e tente novamente.",
      });
    };

    const aoMudarStatusAr = (evento: Event) => {
      const status = (evento as CustomEvent<{ status?: string }>).detail?.status ?? null;
      atualizar({ arStatus: status });
      if (status === "failed") {
        setErroAr(
          "Não foi possível iniciar a realidade aumentada. Verifique permissões, iluminação e tente novamente.",
        );
      } else if (status === "session-started" || status === "object-placing" || status === "object-placed") {
        setErroAr(null);
      }
    };

    el.addEventListener("progress", aoProgredir);
    el.addEventListener("load", aoCarregar);
    el.addEventListener("error", aoFalhar);
    el.addEventListener("ar-status", aoMudarStatusAr);
    if (el.loaded) aoCarregar();

    return () => {
      window.clearTimeout(tempoLimite);
      tempos.forEach((tempo) => window.clearTimeout(tempo));
      el.removeEventListener("progress", aoProgredir);
      el.removeEventListener("load", aoCarregar);
      el.removeEventListener("error", aoFalhar);
      el.removeEventListener("ar-status", aoMudarStatusAr);
    };
  }, [src, tentativa, lendoDimensoes, atualizar]);

  useEffect(() => {
    if (!habilitarAr || !estado.carregado) return;
    const tempo = window.setTimeout(() => {
      const atual = viewerRef.current;
      if (atual) atualizar({ arSuportado: Boolean(atual.canActivateAR) });
    }, 400);
    return () => window.clearTimeout(tempo);
  }, [habilitarAr, estado.carregado, atualizar]);

  const tentarNovamente = () => {
    setTentativa((atual) => atual + 1);
  };

  const alterarZoom = (delta: number) => {
    const el = viewerRef.current;
    if (!el) return;
    setFov((atual) => {
      const proximo = Math.min(65, Math.max(20, atual + delta));
      el.setAttribute("field-of-view", `${proximo}deg`);
      el.jumpCameraToGoal?.();
      return proximo;
    });
  };

  const centralizar = () => {
    const el = viewerRef.current;
    if (!el) return;
    setFov(FOV_INICIAL);
    el.setAttribute("field-of-view", `${FOV_INICIAL}deg`);
    el.setAttribute("camera-orbit", ORBIT_INICIAL);
    el.setAttribute("camera-target", "auto auto auto");
    el.jumpCameraToGoal?.();
  };

  const escalaArPronta = !dimensoesReaisEstaveis || estado.escalaNormalizada;
  const arPodeIniciar = habilitarAr && estado.carregado && !estado.erro && escalaArPronta;

  const ativarAr = async () => {
    const el = viewerRef.current;
    if (dimensoesReaisEstaveis && !estado.escalaNormalizada) {
      setErroAr(
        "Não foi possível validar a escala real do modelo carregado. O AR em tamanho real está bloqueado por segurança.",
      );
      return;
    }
    if (!el || !el.canActivateAR) {
      setErroAr(mensagemArIndisponivel(plataforma, { inApp: emApp }));
      return;
    }
    setErroAr(null);
    setAbrindoAr(true);
    try {
      await el.activateAR();
    } catch {
      const mensagem = "Não foi possível abrir a câmera. Verifique as permissões do navegador.";
      setErroAr(mensagem);
      toast.error("Não foi possível abrir a realidade aumentada.");
    } finally {
      setAbrindoAr(false);
    }
  };

  const statusAr = estado.arStatus;
  const mostrarBloqueioEscala =
    habilitarAr && estado.carregado && !estado.erro && !escalaArPronta;
  const mostrarIndisponivel =
    habilitarAr && estado.carregado && !estado.erro && escalaArPronta && !estado.arSuportado;

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-[#141210]", className)}>
      {!lendoDimensoes ? (
        <model-viewer
          key={chaveModelo}
          ref={viewerRef}
          src={src}
          ios-src={usdzUrl ?? undefined}
          alt={alt}
          camera-controls
          touch-action="pan-y"
          ar={habilitarAr || undefined}
          ar-modes="webxr scene-viewer quick-look"
          ar-scale={escalaVetorial.normalizado ? "fixed" : "auto"}
          ar-placement="floor"
          scale={escalaTexto}
          camera-orbit={ORBIT_INICIAL}
          camera-target="auto auto auto"
          field-of-view={`${fov}deg`}
          min-field-of-view="20deg"
          max-field-of-view="65deg"
          environment-image="neutral"
          shadow-intensity="1"
          shadow-softness="0.9"
          exposure="1.05"
          tone-mapping="commerce"
          interaction-prompt="none"
          loading="eager"
          reveal="auto"
          style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
        >
          <span slot="ar-button" style={{ display: "none" }} />
          {hotspots.map((hotspot) => (
            <button
              key={hotspot.id}
              type="button"
              slot={`hotspot-${hotspot.id}`}
              data-position={hotspot.posicao}
              data-normal={hotspot.normal ?? "0 0 1"}
              data-visibility-attribute="visible"
              className={cn(
                "grid h-7 w-7 place-items-center rounded-full border bg-black/70 text-gold shadow-[0_0_0_4px_rgba(177,138,74,0.18)] backdrop-blur transition hover:scale-110",
                hotspotAtivoId === hotspot.id ? "border-gold text-white" : "border-gold/70",
              )}
              onClick={(evento) => {
                evento.stopPropagation();
                setHotspotAtivoId((atual) => (atual === hotspot.id ? null : hotspot.id));
              }}
              aria-label={`Ver detalhes: ${hotspot.titulo}`}
              title={hotspot.titulo}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          ))}
        </model-viewer>
      ) : null}

      {mostrarControles && !estado.erro ? (
        <div className="absolute right-3 top-12 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => alterarZoom(-6)}
            aria-label="Aproximar o modelo"
            title="Aproximar"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/60 text-white/80 backdrop-blur transition hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => alterarZoom(6)}
            aria-label="Afastar o modelo"
            title="Afastar"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/60 text-white/80 backdrop-blur transition hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={centralizar}
            aria-label="Centralizar o modelo"
            title="Centralizar"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/60 text-white/80 backdrop-blur transition hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {(lendoDimensoes || estado.carregando) && !estado.erro ? (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-[#141210]/78 backdrop-blur-[2px]">
          <div className="w-56 max-w-[80%] text-center">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-gold" />
            <p className="mt-2 text-xs font-medium text-white/80">Carregando modelo 3D…</p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gold transition-all duration-200"
                style={{ width: `${Math.max(6, estado.progresso)}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/40">
              {estado.progresso}%
            </p>
          </div>
        </div>
      ) : null}

      {estado.erro ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#141210]/92 p-6 text-center">
          <div className="max-w-xs">
            <TriangleAlert className="mx-auto h-6 w-6 text-danger" />
            <p className="mt-2 text-sm font-medium text-white/90">Modelo indisponível</p>
            <p className="mt-1 text-xs leading-relaxed text-white/55">{estado.erro}</p>
            <button
              type="button"
              onClick={tentarNovamente}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-gold transition hover:bg-gold/20"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Tentar novamente
            </button>
          </div>
        </div>
      ) : null}

      {statusAr === "object-placing" && !estado.erro ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 rounded-xl border border-gold/35 bg-black/75 px-3 py-2 text-center text-[11px] leading-snug text-white/85 backdrop-blur">
          Aponte a câmera para uma superfície plana da mesa e toque para posicionar o prato.
        </div>
      ) : null}
      {statusAr === "object-placed" && !estado.erro ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 rounded-xl border border-success/35 bg-black/75 px-3 py-2 text-center text-[11px] leading-snug text-white/85 backdrop-blur">
          Prato posicionado em tamanho real. Mova o celular para explorar os detalhes.
        </div>
      ) : null}

      {hotspotAtivo ? (
        <div className="absolute bottom-3 left-3 z-20 max-w-[240px] rounded-xl border border-gold/35 bg-[#171612]/95 p-3 shadow-2xl backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-gold">{hotspotAtivo.titulo}</p>
            <button
              type="button"
              onClick={() => setHotspotAtivoId(null)}
              className="grid h-5 w-5 place-items-center rounded-full text-white/50 hover:text-white"
              aria-label="Fechar detalhe"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          {hotspotAtivo.descricao ? (
            <p className="mt-1 text-[11px] leading-relaxed text-white/70">
              {hotspotAtivo.descricao}
            </p>
          ) : null}
          <p className="mt-2 flex items-center gap-1 text-[9px] uppercase tracking-[0.12em] text-white/35">
            <Box className="h-3 w-3" /> Ponto interativo do prato
          </p>
        </div>
      ) : null}

      {habilitarAr ? (
        <div className="absolute bottom-3 right-3 z-20 flex max-w-[260px] flex-col items-end gap-1.5 text-right">
          {arPodeIniciar && estado.arSuportado && mostrarBotaoAr ? (
            <>
              <button
                type="button"
                onClick={() => void ativarAr()}
                disabled={abrindoAr}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-primary-foreground shadow-[0_16px_40px_-16px_rgba(177,138,74,0.95)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-70"
              >
                {abrindoAr ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Smartphone className="h-4 w-4" />
                )}
                {abrindoAr ? "Abrindo AR…" : "Ver na minha mesa"}
              </button>
              {mostrarDicaAr ? (
                <p className="rounded-lg bg-black/55 px-2 py-1 text-[10px] leading-snug text-white/65 backdrop-blur">
                  Aponte a câmera para uma superfície plana da sua mesa.
                </p>
              ) : null}
            </>
          ) : null}
          {mostrarBloqueioEscala ? (
            <p className="rounded-lg border border-gold/30 bg-black/70 px-2.5 py-1.5 text-[10px] leading-snug text-gold backdrop-blur">
              Não foi possível validar a escala real deste modelo. O AR em tamanho real está
              bloqueado.
            </p>
          ) : null}
          {mostrarIndisponivel ? (
            <p className="rounded-lg border border-white/10 bg-black/55 px-2.5 py-1.5 text-[10px] leading-snug text-white/65 backdrop-blur">
              {mensagemArIndisponivel(plataforma, { inApp: emApp })}
            </p>
          ) : null}
          {erroAr ? (
            <p className="rounded-lg border border-danger/30 bg-black/75 px-2.5 py-1.5 text-[10px] leading-snug text-danger backdrop-blur">
              {erroAr}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default ModelViewer3D;
