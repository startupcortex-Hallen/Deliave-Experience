import "@google/model-viewer";
import { useEffect, useRef, useState } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import { Box } from "lucide-react";
import { cn } from "@/lib/utils";
import { FallbackProduto } from "./FallbackProduto";

export function Representacao3D({
  src,
  nome,
  className,
}: {
  src: string;
  nome: string;
  className?: string;
}) {
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setErro(false);
    const el = viewerRef.current;
    if (!el) return;
    const aoFalhar = () => setErro(true);
    el.addEventListener("error", aoFalhar);
    return () => el.removeEventListener("error", aoFalhar);
  }, [src]);

  if (erro) {
    return <FallbackProduto nome={nome} rotulo="Representação 3D indisponível" className={className} />;
  }

  return (
    <div
      className={cn(
        "pointer-events-none relative h-full w-full overflow-hidden bg-gradient-to-b from-[#26221C] to-[#141210]",
        className,
      )}
      aria-label={`Representação digital em 3D de ${nome}`}
    >
      <model-viewer
        ref={viewerRef}
        src={src}
        alt={`Representação 3D de ${nome}`}
        camera-controls={false}
        interaction-prompt="none"
        camera-orbit="0deg 70deg 115%"
        field-of-view="30deg"
        environment-image="neutral"
        shadow-intensity="0.9"
        shadow-softness="0.9"
        exposure="1.05"
        tone-mapping="commerce"
        loading="lazy"
        reveal="auto"
        style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
      />
      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full border border-gold/35 bg-black/55 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-gold backdrop-blur">
        <Box className="h-2.5 w-2.5" /> Representação 3D
      </span>
    </div>
  );
}

export default Representacao3D;
