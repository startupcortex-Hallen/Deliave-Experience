import { describe, expect, it } from "vitest";
import { extensaoModelo, validarArquivoModelo } from "./model-upload";

function arquivoFake(nome: string, tipo = ""): File {
  return new File([new Uint8Array([0x67, 0x6c, 0x54, 0x46])], nome, { type: tipo });
}

describe("model-upload", () => {
  it("reconhece extensões GLB e USDZ", () => {
    expect(extensaoModelo("prato.GLB")).toBe("glb");
    expect(extensaoModelo("prato.usdz")).toBe("usdz");
    expect(extensaoModelo("prato.obj")).toBeNull();
  });

  it("rejeita extensões não permitidas antes de ler o arquivo", async () => {
    await expect(validarArquivoModelo(arquivoFake("modelo.obj"))).rejects.toThrow(
      /\.glb ou \.usdz/,
    );
  });

  it("rejeita GLB com assinatura inválida", async () => {
    const invalido = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "falso.glb");
    await expect(validarArquivoModelo(invalido)).rejects.toThrow(/GLB inválido/i);
  });

  it("aceita GLB com assinatura glTF", async () => {
    const valido = new File([new Uint8Array([0x67, 0x6c, 0x54, 0x46, 0x02, 0, 0, 0])], "prato.glb");
    const resultado = await validarArquivoModelo(valido);
    expect(resultado).toEqual({ formato: "glb", contentType: "model/gltf-binary" });
  });

  it("aceita USDZ com assinatura ZIP e contentType correto", async () => {
    const valido = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "prato.usdz", {
      type: "model/vnd.usdz+zip",
    });
    const resultado = await validarArquivoModelo(valido);
    expect(resultado).toEqual({ formato: "usdz", contentType: "model/vnd.usdz+zip" });
  });

  it("rejeita arquivo maior que o limite", async () => {
    const grande = new File([new Uint8Array(4)], "grande.glb");
    Object.defineProperty(grande, "size", { value: 26 * 1024 * 1024 });
    await expect(validarArquivoModelo(grande)).rejects.toThrow(/25 MB/);
  });
});
