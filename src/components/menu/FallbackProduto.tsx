import { cn } from "@/lib/utils";

export function FallbackProduto({
  nome,
  className,
  rotulo = "Foto em breve",
}: {
  nome: string;
  className?: string;
  rotulo?: string;
}) {
  const inicial = nome.trim().slice(0, 1).toUpperCase() || "D";
  return (
    <div
      className={cn(
        "relative grid h-full w-full place-items-center overflow-hidden bg-[#231F1A]",
        className,
      )}
      role="img"
      aria-label={`Sem fotografia disponível de ${nome}`}
    >
      <div className="absolute inset-0 pattern-hero opacity-80" />
      <div className="absolute inset-0 bg-gradient-to-br from-black/20 via-transparent to-black/50" />
      <div className="relative flex flex-col items-center gap-1.5 px-4 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full border border-gold/35 bg-black/25 font-display text-3xl uppercase leading-none text-gold shadow-[0_12px_30px_-18px_rgba(0,0,0,0.9)] backdrop-blur-sm">
          {inicial}
        </span>
        <span className="max-w-[86%] truncate text-[9px] font-semibold uppercase tracking-[0.22em] text-white/45">
          DELIAVE EXPERIENCE
        </span>
        <span className="text-[10px] uppercase tracking-[0.14em] text-white/35">{rotulo}</span>
      </div>
    </div>
  );
}

export default FallbackProduto;
