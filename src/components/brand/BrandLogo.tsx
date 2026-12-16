import { cn } from "@/lib/utils";

export function BrandLogo({
  nome = "DELIAVE EXPERIENCE",
  logoUrl,
  className,
  compacto = false,
  subtitulo,
}: {
  nome?: string;
  logoUrl?: string | null;
  className?: string;
  compacto?: boolean;
  subtitulo?: string | null;
}) {
  const src = logoUrl || `${import.meta.env.BASE_URL}logo-deliave.png`;
  if (src) {
    return (
      <img
        src={src}
        alt={nome}
        className={cn(
          "h-11 w-auto max-w-[200px] object-contain object-left",
          compacto && "h-8 max-w-[160px]",
          className,
        )}
      />
    );
  }
  return (
    <span className={cn("inline-flex flex-col leading-none", className)} aria-label={nome}>
      <span
        className={cn(
          "font-display font-normal uppercase tracking-[0.06em] text-foreground",
          compacto ? "text-2xl" : "text-3xl sm:text-[2.1rem]",
        )}
      >
        DELIAVE
      </span>
      <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.3em] text-gold">
        {subtitulo || "Experience"}
      </span>
    </span>
  );
}
