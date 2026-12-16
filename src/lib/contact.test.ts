import { describe, expect, it } from "vitest";
import { linkInstagram, linkWhatsApp, urlExterna } from "./contact";

describe("contato", () => {
  it("adiciona o código do Brasil em números locais", () => {
    expect(linkWhatsApp("(37) 99999-9999")).toBe("https://wa.me/5537999999999");
    expect(linkWhatsApp("5537999999999")).toBe("https://wa.me/5537999999999");
  });

  it("recusa números curtos", () => {
    expect(linkWhatsApp("123")).toBeNull();
    expect(linkWhatsApp(null)).toBeNull();
  });

  it("normaliza links externos e Instagram", () => {
    expect(urlExterna("https://exemplo.com")).toBe("https://exemplo.com/");
    expect(urlExterna("javascript:alert(1)")).toBeNull();
    expect(linkInstagram("@deliave-experience")).toBe("https://instagram.com/Deliave-Experience");
  });
});
