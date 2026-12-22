export type NivelDispositivo = "alta" | "media" | "baixa";

type NavigatorComMemoria = Navigator & { deviceMemory?: number };

export function detectaWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const contexto =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    if (!contexto) return false;
    const perda = (contexto as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    perda?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function nivelDispositivo(): NivelDispositivo {
  if (typeof navigator === "undefined") return "media";
  const nav = navigator as NavigatorComMemoria;
  const nucleos = nav.hardwareConcurrency ?? 4;
  const memoria = nav.deviceMemory ?? 4;
  const movel = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent ?? "");
  const economico =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  if (nucleos <= 2 || memoria <= 2) return "baixa";
  if (economico || (movel && (nucleos <= 4 || memoria <= 4))) return "baixa";
  if (movel || nucleos <= 4 || memoria <= 4) return "media";
  return "alta";
}

export function ehAppleTouch(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent ?? "";
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
