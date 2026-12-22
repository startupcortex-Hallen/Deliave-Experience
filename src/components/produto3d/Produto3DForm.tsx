import { lazy, Suspense, useRef, useState } from "react";
import {
  Box,
  Info,
  LoaderCircle,
  Plus,
  Ruler,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/form";
import {
  enviarModelo3d,
  type FormatoModelo3D,
} from "@/lib/model-upload";
import {
  LIMITE_MODELO_3D_MB,
  parseHotspots,
  serializarHotspots,
} from "@/lib/produto-3d";
import { novoId } from "@/lib/salao";
import type { Hotspot3D } from "@/lib/types";
import { cn } from "@/lib/utils";

const ModelViewer3D = lazy(() => import("./ModelViewer"));

export type Produto3DFormValores = {
  modelo_3d_glb_url: string | null;
  modelo_3d_usdz_url: string | null;
  largura_real_cm: string;
  altura_real_cm: string;
  profundidade_real_cm: string;
  escala_3d: string;
  hotspots_json: Hotspot3D[];
  modelo_3d_ativo: boolean;
};

function numeroOuNulo(valor: string): number | null {
  const limpo = valor.replace(",", ".").trim();
  if (!limpo) return null;
  const numero = Number(limpo);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

function CampoDimensao({
  label,
  valor,
  onChange,
}: {
  label: string;
  valor: string;
  onChange: (valor: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="block text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
        {label} (cm)
      </span>
      <input
        value={valor}
        onChange={(event) => onChange(event.target.value.replace(/[^0-9,.]/g, ""))}
        inputMode="decimal"
        placeholder="Ex.: 30"
        className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
      />
    </label>
  );
}

function UploadModelo({
  formato,
  url,
  enviando,
  onEnviar,
  onRemover,
}: {
  formato: FormatoModelo3D;
  url: string | null;
  enviando: boolean;
  onEnviar: (arquivo: File) => void;
  onRemover: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const rotulo = formato === "glb" ? "Modelo GLB (universal)" : "Modelo USDZ (iPhone / Quick Look)";
  const aceite =
    formato === "glb"
      ? ".glb,model/gltf-binary,application/octet-stream"
      : ".usdz,model/vnd.usdz+zip,application/octet-stream,application/zip";
  const descricao =
    formato === "glb"
      ? "Exibido no visualizador 3D em celulares, tablets e computadores."
      : "Usado pelo Quick Look em iPhones compatíveis.";

  return (
    <div className="rounded-xl border border-border bg-background/35 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{rotulo}</p>
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{descricao}</p>
        </div>
        {url ? (
          <button
            type="button"
            onClick={onRemover}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground transition hover:text-danger"
          >
            <Trash2 className="h-3 w-3" /> Remover
          </button>
        ) : null}
      </div>

      {url ? (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-border bg-card/70 px-3 py-2">
          <Box className="h-4 w-4 shrink-0 text-gold" />
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-xs text-foreground/80 underline decoration-current/25 underline-offset-4 hover:text-foreground"
          >
            {decodeURIComponent(url.split("/").pop() ?? url)}
          </a>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={enviando}
            className="shrink-0 text-[11px] font-medium text-gold hover:brightness-110 disabled:opacity-50"
          >
            Substituir
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={enviando}
          className="mt-2.5 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-5 text-xs text-muted-foreground transition hover:border-primary/45 hover:bg-secondary/45 disabled:opacity-60"
        >
          {enviando ? (
            <LoaderCircle className="h-5 w-5 animate-spin text-gold" />
          ) : (
            <Upload className="h-5 w-5 text-gold" />
          )}
          {enviando ? "Enviando modelo…" : `Enviar arquivo .${formato}`}
          <span className="text-[10px] text-muted-foreground/75">
            Até {LIMITE_MODELO_3D_MB} MB
          </span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={aceite}
        className="hidden"
        onChange={(event) => {
          const arquivo = event.target.files?.[0];
          if (arquivo) onEnviar(arquivo);
          if (inputRef.current) inputRef.current.value = "";
        }}
      />
    </div>
  );
}

export function Produto3DForm({
  valores,
  onChange,
}: {
  valores: Produto3DFormValores;
  onChange: (patch: Partial<Produto3DFormValores>) => void;
}) {
  const [enviando, setEnviando] = useState<FormatoModelo3D | null>(null);

  const enviar = async (arquivo: File, formato: FormatoModelo3D) => {
    setEnviando(formato);
    try {
      const resultado = await enviarModelo3d(arquivo);
      if (resultado.formato !== formato) {
        throw new Error("A extensão do arquivo não corresponde ao formato selecionado.");
      }
      if (formato === "glb") onChange({ modelo_3d_glb_url: resultado.url });
      else onChange({ modelo_3d_usdz_url: resultado.url });
      toast.success(
        formato === "glb" ? "Modelo GLB enviado." : "Modelo USDZ enviado.",
      );
    } catch (erro) {
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível enviar o modelo 3D.",
      );
    } finally {
      setEnviando(null);
    }
  };

  const remover = (formato: FormatoModelo3D) => {
    if (formato === "glb") {
      const restante = valores.modelo_3d_usdz_url;
      onChange({
        modelo_3d_glb_url: null,
        modelo_3d_ativo: restante ? valores.modelo_3d_ativo : false,
      });
    } else {
      const restante = valores.modelo_3d_glb_url;
      onChange({
        modelo_3d_usdz_url: null,
        modelo_3d_ativo: restante ? valores.modelo_3d_ativo : false,
      });
    }
  };

  const hotspotsPreview = parseHotspots(valores.hotspots_json);
  const largura = numeroOuNulo(valores.largura_real_cm);
  const altura = numeroOuNulo(valores.altura_real_cm);
  const profundidade = numeroOuNulo(valores.profundidade_real_cm);
  const dimensoesCompletas = Boolean(largura && altura && profundidade);
  const dimensoesParciais =
    Boolean(largura || altura || profundidade) && !dimensoesCompletas;
  const escala = Number(valores.escala_3d.replace(",", "."));
  const escalaValida = Number.isFinite(escala) && escala > 0 ? escala : 1;
  const temModelo = Boolean(valores.modelo_3d_glb_url || valores.modelo_3d_usdz_url);
  const podePrevisualizar = Boolean(valores.modelo_3d_glb_url);

  const editarHotspot = (id: string, patch: Partial<Hotspot3D>) => {
    onChange({
      hotspots_json: valores.hotspots_json.map((hotspot) =>
        hotspot.id === id ? { ...hotspot, ...patch } : hotspot,
      ),
    });
  };

  const adicionarHotspot = () => {
    if (valores.hotspots_json.length >= 50) {
      toast.info("Limite de 50 pontos interativos atingido.");
      return;
    }
    onChange({
      hotspots_json: [
        ...valores.hotspots_json,
        {
          id: novoId(),
          titulo: "",
          descricao: "",
          posicao: "0 0.1 0",
          normal: null,
        },
      ],
    });
  };

  const removerHotspot = (id: string) => {
    onChange({
      hotspots_json: valores.hotspots_json.filter((hotspot) => hotspot.id !== id),
    });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-background/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Diferencial</p>
          <h3 className="mt-1 text-2xl">Experiência 3D e Realidade Aumentada</h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
            Adicione um modelo tridimensional para o cliente explorar o prato e, em dispositivos
            compatíveis, visualizá-lo em tamanho real sobre a mesa. Produtos sem modelo continuam
            funcionando normalmente no cardápio convencional.
          </p>
        </div>
        <label className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs">
          Exibir no cardápio
          <Switch
            checked={valores.modelo_3d_ativo}
            disabled={!temModelo}
            onChange={(valor) => onChange({ modelo_3d_ativo: valor })}
            label="Ativar experiência 3D no cardápio"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <UploadModelo
          formato="glb"
          url={valores.modelo_3d_glb_url}
          enviando={enviando === "glb"}
          onEnviar={(arquivo) => void enviar(arquivo, "glb")}
          onRemover={() => remover("glb")}
        />
        <UploadModelo
          formato="usdz"
          url={valores.modelo_3d_usdz_url}
          enviando={enviando === "usdz"}
          onEnviar={(arquivo) => void enviar(arquivo, "usdz")}
          onRemover={() => remover("usdz")}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <CampoDimensao
          label="Largura"
          valor={valores.largura_real_cm}
          onChange={(valor) => onChange({ largura_real_cm: valor })}
        />
        <CampoDimensao
          label="Altura"
          valor={valores.altura_real_cm}
          onChange={(valor) => onChange({ altura_real_cm: valor })}
        />
        <CampoDimensao
          label="Profundidade"
          valor={valores.profundidade_real_cm}
          onChange={(valor) => onChange({ profundidade_real_cm: valor })}
        />
        <label className="block space-y-1">
          <span className="block text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            Ajuste de escala
          </span>
          <input
            value={valores.escala_3d}
            onChange={(event) => onChange({ escala_3d: event.target.value.replace(/[^0-9,.]/g, "") })}
            inputMode="decimal"
            placeholder="1"
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </label>
      </div>

      <div
        className={cn(
          "flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs leading-relaxed",
          dimensoesCompletas
            ? "border-success/25 bg-success/[0.06] text-success"
            : dimensoesParciais
              ? "border-gold/30 bg-gold/[0.07] text-gold"
              : "border-border bg-card/50 text-muted-foreground",
        )}
      >
        {dimensoesCompletas ? <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
        <span>
          {dimensoesCompletas
            ? `Dimensões completas: ${largura} × ${profundidade} × ${altura} cm (L × P × A). O visualizador normaliza a escala do modelo e libera o AR em tamanho real (1:1).`
            : dimensoesParciais
              ? "Preencha largura, altura e profundidade para liberar o tamanho real (1:1) e a realidade aumentada. Com medidas parciais, o modelo usa escala ilustrativa."
              : "As dimensões reais são opcionais para a visualização 3D, mas são obrigatórias para exibir o produto em tamanho real (1:1) na realidade aumentada. Informe medidas verificadas pela equipe."}
        </span>
      </div>

      {podePrevisualizar ? (
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Pré-visualização do modelo</p>
            <span className="text-[10px] text-muted-foreground">
              {dimensoesCompletas ? "Escala normalizada pelas dimensões" : "Escala ilustrativa"}
            </span>
          </div>
          <div className="h-[240px] overflow-hidden rounded-xl border border-border bg-[#141210]">
            <Suspense
              fallback={
                <div className="grid h-full place-items-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle className="h-4 w-4 animate-spin" /> Carregando visualizador...
                  </span>
                </div>
              }
            >
              <ModelViewer3D
                src={valores.modelo_3d_glb_url!}
                usdzUrl={valores.modelo_3d_usdz_url}
                alt="Pré-visualização do modelo 3D do produto"
                dimensoesReais={
                  dimensoesCompletas && largura && altura && profundidade
                    ? { largura, altura, profundidade }
                    : null
                }
                escalaAjuste={escalaValida}
                hotspots={hotspotsPreview}
                habilitarAr={false}
              />
            </Suspense>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-border bg-background/35 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">Pontos interativos (hotspots)</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Cadastre ingredientes ou detalhes para o cliente tocar no modelo. Posição em
              coordenadas x y z do GLB.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={adicionarHotspot}>
            <Plus className="h-3.5 w-3.5" /> Adicionar ponto
          </Button>
        </div>

        <div className="mt-3 space-y-2.5">
          {valores.hotspots_json.map((hotspot, indice) => (
            <div
              key={hotspot.id}
              className="grid gap-2 rounded-xl border border-border bg-card/60 p-3 sm:grid-cols-[1fr_1fr_150px_auto] sm:items-end"
            >
              <Input
                label={`Título do ponto ${indice + 1}`}
                value={hotspot.titulo}
                onChange={(event) => editarHotspot(hotspot.id, { titulo: event.target.value })}
                placeholder="Ex.: Queijo artesanal"
              />
              <Input
                label="Descrição"
                value={hotspot.descricao ?? ""}
                onChange={(event) => editarHotspot(hotspot.id, { descricao: event.target.value })}
                placeholder="Ex.: Maturado por 12 meses"
              />
              <Input
                label="Posição (x y z)"
                value={hotspot.posicao}
                onChange={(event) => editarHotspot(hotspot.id, { posicao: event.target.value })}
                placeholder="0 0.1 0"
              />
              <button
                type="button"
                onClick={() => removerHotspot(hotspot.id)}
                className="grid h-11 w-11 place-items-center rounded-lg border border-border text-muted-foreground transition hover:border-danger/40 hover:text-danger"
                aria-label={`Remover ponto ${indice + 1}`}
                title="Remover ponto"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {!valores.hotspots_json.length ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-[11px] text-muted-foreground">
              Nenhum ponto interativo cadastrado. O modelo funciona normalmente sem hotspots.
            </p>
          ) : null}
        </div>
      </div>

      <p className="rounded-lg bg-secondary/35 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        Use modelos otimizados (GLB com até {LIMITE_MODELO_3D_MB} MB, texturas comprimidas e
        polígonos reduzidos). Ao substituir ou remover um modelo, o arquivo antigo é apagado do
        armazenamento após salvar. Hotspots válidos:{" "}
        <strong className="text-foreground/75">{serializarHotspots(hotspotsPreview).length}</strong>.
      </p>
    </section>
  );
}

export default Produto3DForm;
