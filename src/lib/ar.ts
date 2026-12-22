export type PlataformaAr = "ios" | "android" | "desktop";

export function detectarPlataformaAr(entrada?: {
  userAgent?: string;
  maxTouchPoints?: number;
}): PlataformaAr {
  const userAgent =
    entrada?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent ?? "" : "");
  const toques =
    entrada?.maxTouchPoints ??
    (typeof navigator !== "undefined" ? navigator.maxTouchPoints ?? 0 : 0);
  if (/iPad|iPhone|iPod/i.test(userAgent)) return "ios";
  if (/Macintosh/i.test(userAgent) && toques > 1) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "desktop";
}

export function ehNavegadorInApp(userAgent?: string): boolean {
  const ua =
    userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent ?? "" : "");
  return /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|MicroMessenger|TikTok|Twitter|LinkedInApp/i.test(
    ua,
  );
}

export function ehAppleTouch(entrada?: {
  userAgent?: string;
  maxTouchPoints?: number;
}): boolean {
  return detectarPlataformaAr(entrada) === "ios";
}

export function mensagemArIndisponivel(
  plataforma: PlataformaAr,
  opcoes?: { inApp?: boolean },
): string {
  if (opcoes?.inApp) {
    return plataforma === "ios"
      ? "Abra esta página no Safari para ver o prato na sua mesa."
      : "Abra esta página no Chrome para usar a realidade aumentada.";
  }
  if (plataforma === "ios") {
    return "A realidade aumentada no iPhone usa o Quick Look (Safari) com o arquivo USDZ. A visualização 3D continua disponível.";
  }
  if (plataforma === "android") {
    return "Este aparelho não oferece AR (ARCore/WebXR) neste navegador. A visualização 3D continua disponível.";
  }
  return "A realidade aumentada está disponível em celulares compatíveis (Android com ARCore ou iPhone com Quick Look). No computador, use a visualização 3D interativa.";
}
