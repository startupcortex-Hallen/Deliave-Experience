import { supabase } from "@/integrations/supabase/client";
import { LIMITE_MODELO_3D_MB } from "./produto-3d";

export const BUCKET_MODELOS_3D = "deliave-modelos-3d";
export type FormatoModelo3D = "glb" | "usdz";

export type ArquivoModeloValidado = {
  formato: FormatoModelo3D;
  contentType: "model/gltf-binary" | "model/vnd.usdz+zip";
};

function idUnico(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function extensaoModelo(nome: string): FormatoModelo3D | null {
  const minusculo = nome.trim().toLowerCase();
  if (minusculo.endsWith(".glb")) return "glb";
  if (minusculo.endsWith(".usdz")) return "usdz";
  return null;
}

async function lerBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(new Uint8Array(leitor.result as ArrayBuffer));
    leitor.onerror = () => reject(leitor.error ?? new Error("Não foi possível ler o arquivo."));
    leitor.readAsArrayBuffer(blob);
  });
}

function assinaturaValida(formato: FormatoModelo3D, bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (formato === "glb") {
    return bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46;
  }
  return bytes[0] === 0x50 && bytes[1] === 0x4b;
}

export async function validarArquivoModelo(arquivo: File): Promise<ArquivoModeloValidado> {
  const formato = extensaoModelo(arquivo.name);
  if (!formato) throw new Error("Selecione um arquivo .glb ou .usdz.");
  if (arquivo.size <= 0) throw new Error("O arquivo do modelo está vazio.");
  if (arquivo.size > LIMITE_MODELO_3D_MB * 1024 * 1024) {
    throw new Error(`O modelo deve ter no máximo ${LIMITE_MODELO_3D_MB} MB.`);
  }
  const mime = (arquivo.type || "").toLowerCase();
  const mimesPermitidos =
    formato === "glb"
      ? ["", "model/gltf-binary", "application/octet-stream"]
      : ["", "model/vnd.usdz+zip", "application/octet-stream", "application/zip"];
  if (!mimesPermitidos.includes(mime)) {
    throw new Error(
      formato === "glb"
        ? "O arquivo selecionado não parece ser um GLB válido."
        : "O arquivo selecionado não parece ser um USDZ válido.",
    );
  }
  const inicio = await lerBytes(arquivo.slice(0, 12));
  if (!assinaturaValida(formato, inicio)) {
    throw new Error(
      formato === "glb"
        ? "Arquivo GLB inválido. Gere o modelo em formato glTF Binary (.glb)."
        : "Arquivo USDZ inválido. Gere o modelo no formato USDZ (.usdz).",
    );
  }
  return {
    formato,
    contentType: formato === "glb" ? "model/gltf-binary" : "model/vnd.usdz+zip",
  };
}

export async function enviarModelo3d(
  arquivo: File,
): Promise<{ url: string; formato: FormatoModelo3D }> {
  const { formato, contentType } = await validarArquivoModelo(arquivo);
  const caminho = `produtos/${idUnico()}.${formato}`;
  const corpo =
    typeof File !== "undefined"
      ? new File([arquivo], arquivo.name, { type: contentType })
      : arquivo.slice(0, arquivo.size, contentType);
  const { error } = await supabase.storage.from(BUCKET_MODELOS_3D).upload(caminho, corpo, {
    contentType,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET_MODELOS_3D).getPublicUrl(caminho);
  return { url: data.publicUrl, formato };
}

export async function removerModelo3d(url: string | null | undefined): Promise<void> {
  if (!url) return;
  const marcador = `/storage/v1/object/public/${BUCKET_MODELOS_3D}/`;
  const posicao = url.indexOf(marcador);
  if (posicao < 0) return;
  const caminho = decodeURIComponent(url.slice(posicao + marcador.length).split("?")[0] ?? "");
  if (!caminho) return;
  const { error } = await supabase.storage.from(BUCKET_MODELOS_3D).remove([caminho]);
  if (error) throw error;
}

export async function removerModelos3d(urls: (string | null | undefined)[]): Promise<void> {
  const unicas = [...new Set(urls.filter((url): url is string => Boolean(url)))];
  await Promise.all(unicas.map((url) => removerModelo3d(url).catch(() => undefined)));
}
