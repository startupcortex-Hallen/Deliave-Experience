import { describe, expect, it } from "vitest";
import { detectarPlataformaAr, ehNavegadorInApp, mensagemArIndisponivel } from "./ar";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

describe("ar", () => {
  it("classifica iPhone, iPad em modo desktop, Android e computador", () => {
    expect(detectarPlataformaAr({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe("ios");
    expect(
      detectarPlataformaAr({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        maxTouchPoints: 5,
      }),
    ).toBe("ios");
    expect(detectarPlataformaAr({ userAgent: ANDROID, maxTouchPoints: 5 })).toBe("android");
    expect(detectarPlataformaAr({ userAgent: DESKTOP, maxTouchPoints: 0 })).toBe("desktop");
  });

  it("detecta navegadores internos de Instagram e WhatsApp", () => {
    expect(ehNavegadorInApp(`${IPHONE} Instagram 320.0`)).toBe(true);
    expect(ehNavegadorInApp(`${ANDROID} WhatsApp/2.24`)).toBe(true);
    expect(ehNavegadorInApp(IPHONE)).toBe(false);
  });

  it("explica a indisponibilidade conforme plataforma sem simular AR", () => {
    expect(mensagemArIndisponivel("desktop")).toMatch(/computador.*visualização 3D/i);
    expect(mensagemArIndisponivel("ios", { inApp: true })).toMatch(/Safari/);
    expect(mensagemArIndisponivel("android")).toMatch(/ARCore|WebXR/);
  });
});
