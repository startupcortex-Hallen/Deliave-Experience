import "@google/model-viewer";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import { Box, LoaderCircle, Plus, Smartphone, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import {
  calcularEscalaModelo,
  escalaAjusteValida,
  type DimensoesProduto,
} from "@/lib/produto-3d";
import type { Hotspot3D } from "@/lib/types";
import { cn } from "@/lib/utils";

type ModelViewerComMetodos = ModelViewerElement & {
  updateFraming?: () => Promise<void>;
  jumpCameraToGoal?: () => void;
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
};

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
}: ModelViewer3DProps) {
  const viewerRef = useRef<ModelViewerComMetodos | null>(null);
  const dimensoesModeloRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [arDisponivel, setArDisponivel] = useState(false);
  const [hotspotAtivoId, setHotspotAtivoId] = useState<string | null>(null);
  const [erroAr, setErroAr] = useState<string | null>(null);

  const hotspotAtivo = useMemo(
    () => hotspots.find((hotspot) => hotspot.id === hotspotAtivoId) ?? null,
    [hotspots, hotspotAtivoId],
  );

  const aplicarEscala = () => {
    const el = viewerRef.current;
    if (!el) return;
    const dimensoesModelo = dimensoesModeloRef.current;
    const resultado = calcularEscalaModelo({
      dimensoesModelo,
      dimensoesReais: dimensoesReais ?? null,
      escalaAjuste: escalaAjusteValida(escalaAjuste),
    });
    const valor = resultado.escala.toFixed(6);
    el.setAttribute("scale", `${valor} ${valor} ${valor}`);
    window.setTimeout(() => {
      const atual = viewerRef.current;
      if (!atual) return;
      try {
        void atual.updateFraming?.().then(() => atual.jumpCameraToGoal?.());
      } catch {
        // Alguns navegadores não expõem updateFraming; a escala continua aplicada.
      }
    }, 30);
  };

  useEffect(() => {
    setCarregando(true);
    setProgresso(0);
    setErro(null);
    setArDisponivel(false);
    setErroAr(null);
    setHotspotAtivoId(null);
    dimensoesModeloRef.current = null;

    const el = viewerRef.current;
    if (!el) return;

    const aoProgredir = (evento: Event) => {
      const detalhe = (evento as CustomEvent<{ totalProgress?: number }>).detail;
      const valor = Number(detalhe?.totalProgress);
      if (Number.isFinite(valor)) {
        setProgresso(Math.min(100, Math.max(0, Math.round(valor * 100))));
      }
    };
    const aoCarregar = () => {
      const atual = viewerRef.current;
      if (!atual) return;
      try {
        const dims = atual.getDimensions();
        if (dims && Number.isFinite(dims.x) && Number.isFinite(dims.y) && Number.isFinite(dims.z)) {
          dimensoesModeloRef.current = { x: dims.x, y: dims.y, z: dims.z };
        }
      } catch {
        dimensoesModeloRef.current = null;
      }
      setCarregando(false);
      setProgresso(100);
      setErro(null);
      setArDisponivel(Boolean(atual.canActivateAR));
      aplicarEscala();
    };
    const aoFalhar = () => {
      setCarregando(false);
      setErro(
        "Não foi possível carregar o modelo 3D. Verifique se o arquivo GLB é válido e tente novamente.",
      );
    };

    el.addEventListener("progress", aoProgredir);
    el.addEventListener("load", aoCarregar);
    el.addEventListener("error", aoFalhar);
    if (el.loaded) aoCarregar();

    return () => {
      el.removeEventListener("progress", aoProgredir);
      el.removeEventListener("load", aoCarregar);
      el.removeEventListener("error", aoFalhar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (!dimensoesModeloRef.current) return;
    aplicarEscala();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dimensoesReais?.largura, dimensoesReais?.altura, dimensoesReais?.profundidade, escalaAjuste]);

  const ativarAr = async () => {
    const el = viewerRef.current;
    if (!el || !el.canActivateAR) {
      setErroAr("Realidade aumentada indisponível neste dispositivo. Use a visualização 3D.");
      return;
    }
    setErroAr(null);
    try {
      await el.activateAR();
    } catch {
      setErroAr("Não foi possível abrir a câmera. Verifique as permissões do navegador.");
      toast.error("Não foi possível abrir a realidade aumentada.");
    }
  };

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-[#141210]", className)}>
      <model-viewer
        key={src}
        ref={viewerRef}
        src={src}
        ios-src={usdzUrl ?? undefined}
        alt={alt}
        camera-controls
        touch-action="pan-y"
        ar={habilitarAr || undefined}
        ar-modes="webxr scene-viewer quick-look"
        ar-scale={dimensoesReais ? "fixed" : "auto"}
        ar-placement="floor"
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

      {carregando && !erro ? (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-[#141210]/78 backdrop-blur-[2px]">
          <div className="w-56 max-w-[80%] text-center">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-gold" />
            <p className="mt-2 text-xs font-medium text-white/80">Carregando modelo 3D…</p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gold transition-all duration-200"
                style={{ width: `${Math.max(6, progresso)}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/40">
              {progresso}%
            </p>
          </div>
        </div>
      ) : null}

      {erro ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#141210]/92 p-6 text-center">
          <div className="max-w-xs">
            <TriangleAlert className="mx-auto h-6 w-6 text-danger" />
            <p className="mt-2 text-sm font-medium text-white/90">Modelo indisponível</p>
            <p className="mt-1 text-xs leading-relaxed text-white/55">{erro}</p>
          </div>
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
        <div className="absolute bottom-3 right-3 z-20 flex max-w-[220px] flex-col items-end gap-1.5 text-right">
          {arDisponivel ? (
            <>
              <button
                type="button"
                onClick={() => void ativarAr()}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-primary-foreground shadow-[0_16px_40px_-16px_rgba(177,138,74,0.95)] transition hover:brightness-110 active:scale-[0.98]"
              >
                <Smartphone className="h-4 w-4" /> Ver na minha mesa
              </button>
              {mostrarDicaAr ? (
                <p className="rounded-lg bg-black/55 px-2 py-1 text-[10px] leading-snug text-white/65 backdrop-blur">
                  Aponte a câmera para uma superfície plana da sua mesa.
                </p>
              ) : null}
            </>
          ) : (
            <p className="rounded-lg border border-white/10 bg-black/55 px-2.5 py-1.5 text-[10px] leading-snug text-white/55 backdrop-blur">
              Realidade aumentada indisponível neste aparelho. A visualização 3D continua ativa.
            </p>
          )}
          {erroAr ? (
            <p className="rounded-lg border border-danger/30 bg-black/70 px-2.5 py-1.5 text-[10px] leading-snug text-danger backdrop-blur">
              {erroAr}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default ModelViewer3D;
