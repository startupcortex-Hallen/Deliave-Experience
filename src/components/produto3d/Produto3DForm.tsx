import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Box,
  Check,
  CircleAlert,
  Info,
  LoaderCircle,
  Lock,
  Plus,
  Ruler,
  Smartphone,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/form";
import { enviarModelo3d, type FormatoModelo3D } from "@/lib/model-upload";
import {
  LIMITE_MODELO_3D_MB,
  classificarModelo3d,
  parseHotspots,
  serializarHotspots,
  type EstadoModelo3D,
} from "@/lib/produto-3d";
import { novoId } from "@/lib/salao";
import type { Hotspot3D } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { DadosModelo3D } from "./ModelViewer";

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

function formatarNumero(valor: number, casas = 1): string {
  return valor.toFixed(casas).replace(".", ",");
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

function Painel3D({
  numero,
  titulo,
  descricao,
  children,
  className,
}: {
  numero: string;
  titulo: string;
  descricao?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-border bg-background/35 p-3.5", className)}>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/10 text-[10px] font-semibold text-primary">
          {numero}
        </span>
        <div>
          <p className="text-sm font-medium text-foreground">{titulo}</p>
          {descricao ? (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{descricao}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </section>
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
      ? "Usado no visualizador 3D em celulares, tablets e computadores e no AR Android."
      : "Usado pelo AR Quick Look em iPhones/iPads. Exporte em escala real (metros).";

  return (
    <div className="rounded-xl border border-border bg-card/60 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-foreground">{rotulo}</p>
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{descricao}</p>
        </div>
        {url ? (
          <button
            type="button"
            onClick={onRemover}
            disabled={enviando}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground transition hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-3 w-3" /> Remover
          </button>
        ) : null}
      </div>

      {url ? (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-2">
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
            className="shrink-0 text-[11px] font-medium text-primary hover:brightness-110 disabled:opacity-50"
          >
            Substituir
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={Boolean(enviando)}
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

const ETAPAS: { id: EstadoModelo3D; rotulo: string }[] = [
  { id: "sem_modelo", rotulo: "Sem modelo 3D" },
  { id: "modelo_enviado", rotulo: "Com modelo enviado" },
  { id: "dimensoes_incompletas", rotulo: "Com dimensões incompletas" },
  { id: "pronto_visualizacao", rotulo: "Pronto para visualização 3D" },
  { id: "pronto_ar", rotulo: "Pronto para realidade aumentada" },
];

function ItemCheck({
  ok,
  children,
  pendente,
}: {
  ok: boolean;
  children: ReactNode;
  pendente?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-2 text-[11px] leading-snug">
      <span
        className={cn(
          "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border",
          ok
            ? "border-success/40 bg-success/15 text-success"
            : "border-border bg-secondary/40 text-muted-foreground",
        )}
      >
        {ok ? <Check className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
      </span>
      <span className={cn(ok ? "text-foreground/80" : "text-muted-foreground")}>
        {children}
        {!ok && pendente ? <span className="block text-[10px] text-muted-foreground/80">{pendente}</span> : null}
      </span>
    </li>
  );
}

export function Produto3DForm({
  valores,
  onChange,
  onArquivoEnviado,
}: {
  valores: Produto3DFormValores;
  onChange: (patch: Partial<Produto3DFormValores>) => void;
  onArquivoEnviado?: (url: string) => void;
}) {
  const [enviando, setEnviando] = useState<FormatoModelo3D | null>(null);
  const [infoModelo, setInfoModelo] = useState<DadosModelo3D | null>(null);

  useEffect(() => {
    setInfoModelo(null);
  }, [valores.modelo_3d_glb_url]);

  const enviar = async (arquivo: File, formato: FormatoModelo3D) => {
    setEnviando(formato);
    try {
      const resultado = await enviarModelo3d(arquivo);
      if (resultado.formato !== formato) {
        throw new Error("A extensão do arquivo não corresponde ao formato selecionado.");
      }
      if (formato === "glb") onChange({ modelo_3d_glb_url: resultado.url });
      else onChange({ modelo_3d_usdz_url: resultado.url });
      onArquivoEnviado?.(resultado.url);
      toast.success(formato === "glb" ? "Modelo GLB enviado." : "Modelo USDZ enviado.");
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar o modelo 3D.");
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
  const escala = Number(valores.escala_3d.replace(",", "."));
  const escalaAjusteValida = Number.isFinite(escala) && escala >= 0.01 && escala <= 100;
  const escalaAjuste = escalaAjusteValida ? escala : 1;
  const status = classificarModelo3d({
    modelo_3d_glb_url: valores.modelo_3d_glb_url,
    modelo_3d_usdz_url: valores.modelo_3d_usdz_url,
    largura_real_cm: largura,
    altura_real_cm: altura,
    profundidade_real_cm: profundidade,
    modelo_3d_ativo: valores.modelo_3d_ativo,
  });
  const dimensoesCompletas = status.dimensoesCompletas;
  const podePrevisualizar = Boolean(valores.modelo_3d_glb_url);
  const arLiberado = status.prontoAr && status.ativo;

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

  const faltamDimensoes = status.dimensoesFaltantes
    .map((item) => (item === "largura" ? "largura" : item === "altura" ? "altura" : "profundidade"))
    .join(", ");

  return (
    <section
      data-testid="produto3d-form"
      data-estado={status.estado}
      className="space-y-4 rounded-2xl border border-border bg-background/30 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Diferencial</p>
          <h3 className="mt-1 text-2xl">Experiência 3D e Realidade Aumentada</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Cadastre o modelo, as dimensões reais e publique o prato. O consumidor pode girar em
            360°, aproximar, ver as medidas em centímetros e, em celulares compatíveis, colocar o
            prato na própria mesa em tamanho real. Produtos sem modelo continuam funcionando
            normalmente no cardápio convencional.
          </p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <span
            data-testid="status-3d-atual"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold",
              status.estado === "pronto_ar"
                ? "border-success/35 bg-success/10 text-success"
                : status.estado === "pronto_visualizacao"
                  ? "border-primary/35 bg-primary/10 text-primary"
                  : status.estado === "sem_modelo"
                    ? "border-border bg-secondary/50 text-muted-foreground"
                    : "border-gold/35 bg-gold/10 text-gold",
            )}
          >
            {status.estado === "pronto_ar" ? (
              <Smartphone className="h-3.5 w-3.5" />
            ) : status.estado === "sem_modelo" ? (
              <Box className="h-3.5 w-3.5" />
            ) : (
              <CircleAlert className="h-3.5 w-3.5" />
            )}
            {status.rotulo}
          </span>
          <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            Publicação: {status.ativo ? "visível no cardápio" : "não publicado"}
          </span>
        </div>
      </div>

      <p className="rounded-xl border border-border bg-card/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
        {status.descricao}
      </p>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" aria-label="Etapas do cadastro 3D">
        {ETAPAS.map((etapa) => {
          const atual = status.estado === etapa.id;
          return (
            <div
              key={etapa.id}
              aria-current={atual ? "step" : undefined}
              className={cn(
                "rounded-lg border px-2.5 py-2 text-[10px] leading-snug transition",
                atual
                  ? "border-primary/50 bg-primary/10 font-semibold text-foreground"
                  : "border-border/70 bg-background/25 text-muted-foreground/70",
              )}
            >
              {etapa.rotulo}
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-4">
          <Painel3D
            numero="1"
            titulo="Upload dos arquivos"
            descricao="Envie o GLB para visualização universal e o USDZ para o Quick Look no iPhone."
          >
            <div className="grid gap-3">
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
            <p className="mt-2.5 flex items-start gap-1.5 text-[10px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Formatos aceitos: .glb e .usdz (até {LIMITE_MODELO_3D_MB} MB). O arquivo precisa ter
              assinatura válida. Ao substituir ou remover, o arquivo antigo é apagado após salvar.
            </p>
          </Painel3D>

          <Painel3D
            numero="2"
            titulo="Informações das dimensões reais"
            descricao="Medidas reais do prato montado, em centímetros. Ex.: hambúrguer 12 cm, pizza 30 cm, prato 26 cm."
          >
            <div className="grid gap-3 sm:grid-cols-3">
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
            </div>
            <div
              className={cn(
                "mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-relaxed",
                dimensoesCompletas
                  ? "border-success/25 bg-success/[0.06] text-success"
                  : status.dimensoesParciais
                    ? "border-gold/30 bg-gold/[0.07] text-gold"
                    : "border-border bg-card/50 text-muted-foreground",
              )}
            >
              {dimensoesCompletas ? (
                <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {dimensoesCompletas
                  ? `Dimensões completas: ${formatarNumero(largura ?? 0)} × ${formatarNumero(profundidade ?? 0)} × ${formatarNumero(altura ?? 0)} cm (L × P × A). A escala do modelo é normalizada para essas medidas e o AR em tamanho real fica habilitado quando publicado.`
                  : status.dimensoesParciais
                    ? `Faltam: ${faltamDimensoes}. Com medidas parciais o modelo usa escala ilustrativa e o AR em tamanho real fica bloqueado.`
                    : "As dimensões são opcionais para a visualização 3D ilustrativa, mas obrigatórias para a escala 1:1 e para liberar o AR em tamanho real."}
              </span>
            </div>
          </Painel3D>

          <Painel3D
            numero="4"
            titulo="Configuração da escala"
            descricao="A escala final combina as dimensões reais com o tamanho do GLB. Use o ajuste apenas como correção fina."
          >
            <div className="grid gap-3 sm:grid-cols-[160px_1fr] sm:items-start">
              <label className="block space-y-1">
                <span className="block text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                  Ajuste de escala
                </span>
                <input
                  value={valores.escala_3d}
                  onChange={(event) =>
                    onChange({ escala_3d: event.target.value.replace(/[^0-9,.]/g, "") })
                  }
                  inputMode="decimal"
                  placeholder="1"
                  className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </label>
              <div className="space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
                <p>
                  Recomendado: <strong className="text-foreground/80">1</strong> (normalização
                  automática). Valores entre 0,01 e 100.
                </p>
                {infoModelo ? (
                  <p>
                    Modelo original:{" "}
                    {formatarNumero(infoModelo.dimensoes.x * 100)} ×{" "}
                    {formatarNumero(infoModelo.dimensoes.z * 100)} ×{" "}
                    {formatarNumero(infoModelo.dimensoes.y * 100)} cm (L × P × A).
                    {infoModelo.escala && infoModelo.normalizado
                      ? ` Escala aplicada: ${infoModelo.escala.x.toFixed(3)} / ${infoModelo.escala.y.toFixed(3)} / ${infoModelo.escala.z.toFixed(3)}.`
                      : " Escala ilustrativa (dimensões completas ainda não informadas)."}
                  </p>
                ) : (
                  <p>Envie um GLB para calcular e exibir a escala aplicada.</p>
                )}
              </div>
            </div>
          </Painel3D>

          <Painel3D
            numero="5"
            titulo="Configuração de AR"
            descricao="O AR é liberado automaticamente quando modelo, dimensões reais e publicação estão prontos. Não é possível ativá-lo com requisitos pendentes."
          >
            <div
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[11px] leading-relaxed",
                arLiberado
                  ? "border-success/30 bg-success/[0.07] text-success"
                  : "border-gold/30 bg-gold/[0.06] text-gold",
              )}
            >
              {arLiberado ? (
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                <strong className="font-semibold">
                  {arLiberado
                    ? "AR em tamanho real liberado"
                    : "AR em tamanho real bloqueado"}
                </strong>
                {" — "}
                {!status.temModelo
                  ? "envie um modelo GLB ou USDZ para começar."
                  : !status.dimensoesCompletas
                    ? `preencha as dimensões reais (${faltamDimensoes}) para liberar o AR em escala 1:1.`
                    : !status.ativo
                      ? "ative a publicação da experiência 3D para exibir o AR no cardápio."
                      : "Android via WebXR/Scene Viewer e iPhone via Quick Look."}
              </span>
            </div>
            <ul className="mt-2.5 space-y-1.5">
              <ItemCheck
                ok={status.temGlb}
                pendente="Envie um arquivo .glb para a visualização 3D universal e o AR no Android."
              >
                Modelo GLB enviado
              </ItemCheck>
              <ItemCheck
                ok={status.temUsdz}
                pendente="Opcional no Android; recomendado para o AR Quick Look no iPhone."
              >
                Modelo USDZ enviado (Quick Look)
              </ItemCheck>
              <ItemCheck
                ok={status.dimensoesCompletas}
                pendente={
                  status.dimensoesFaltantes.length
                    ? `Informe: ${faltamDimensoes}.`
                    : "Preencha largura, altura e profundidade reais."
                }
              >
                Dimensões reais completas (escala 1:1)
              </ItemCheck>
              <ItemCheck
                ok={escalaAjusteValida}
                pendente="Use um ajuste entre 0,01 e 100."
              >
                Escala válida para normalização
              </ItemCheck>
              <ItemCheck
                ok={status.ativo}
                pendente="Use o interruptor de publicação abaixo."
              >
                Experiência publicada no cardápio
              </ItemCheck>
            </ul>
            {status.temGlb && !status.temUsdz ? (
              <p className="mt-2.5 rounded-lg bg-secondary/40 px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
                Dica: envie também um USDZ exportado em escala real (metros) para garantir o Quick
                Look nos iPhones. O GLB continua atendendo Android e desktop.
              </p>
            ) : null}
            {status.temUsdz && dimensoesCompletas ? (
              <p className="mt-2.5 rounded-lg bg-secondary/40 px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
                O Quick Look usa a escala gravada no arquivo USDZ; o navegador não consegue
                redimensioná-lo. Exporte o USDZ em metros, já no tamanho real do prato.
              </p>
            ) : null}
          </Painel3D>
        </div>

        <div className="space-y-4">
          <Painel3D
            numero="3"
            titulo="Pré-visualização do alimento"
            descricao="Arraste para girar em 360° e use o scroll ou o gesto de pinça para aproximar e afastar."
          >
            {podePrevisualizar ? (
              <>
                <div className="h-[280px] overflow-hidden rounded-xl border border-border bg-[#141210]">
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
                      escalaAjuste={escalaAjuste}
                      hotspots={hotspotsPreview}
                      habilitarAr={false}
                      mostrarControles
                      onDadosModelo={setInfoModelo}
                    />
                  </Suspense>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Ruler className="h-3 w-3" /> Arraste para girar • pinça/scroll para ampliar
                  </span>
                  <span>
                    {dimensoesCompletas ? "Escala real normalizada" : "Escala ilustrativa"}
                  </span>
                </div>
              </>
            ) : valores.modelo_3d_usdz_url ? (
              <div className="grid min-h-[180px] place-items-center rounded-xl border border-dashed border-border bg-card/40 p-5 text-center">
                <div className="max-w-xs">
                  <Box className="mx-auto h-7 w-7 text-gold" />
                  <p className="mt-2 text-xs font-medium text-foreground">
                    Apenas USDZ enviado
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    O visualizador 3D precisa de um arquivo GLB. O USDZ fica disponível para o AR
                    Quick Look no iPhone.
                  </p>
                  <a
                    href={valores.modelo_3d_usdz_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex text-[11px] font-medium text-primary underline underline-offset-4"
                  >
                    Abrir arquivo USDZ
                  </a>
                </div>
              </div>
            ) : (
              <div className="grid min-h-[180px] place-items-center rounded-xl border border-dashed border-border bg-card/40 p-5 text-center">
                <div className="max-w-xs">
                  <Box className="mx-auto h-7 w-7 text-muted-foreground/70" />
                  <p className="mt-2 text-xs font-medium text-foreground">
                    Envie um modelo GLB para visualizar o prato
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    A pré-visualização interativa aparece aqui antes de salvar e permite girar,
                    ampliar e conferir a escala real.
                  </p>
                </div>
              </div>
            )}
          </Painel3D>

          <Painel3D
            numero="6"
            titulo="Estado de publicação"
            descricao="Controle se a experiência 3D aparece no cardápio para os clientes."
          >
            <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card/60 px-3.5 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">Exibir experiência 3D</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  {!status.temModelo
                    ? "Envie um modelo GLB ou USDZ para habilitar a publicação."
                    : status.ativo
                      ? "Publicado: clientes veem o selo 3D e podem abrir o visualizador."
                      : "Não publicado: o cadastro fica salvo como rascunho e o cardápio convencional continua funcionando."}
                </p>
              </div>
              <Switch
                checked={valores.modelo_3d_ativo}
                disabled={!status.temModelo}
                onChange={(valor) => onChange({ modelo_3d_ativo: valor })}
                label="Publicar experiência 3D no cardápio"
              />
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
              A visualização 3D nunca bloqueia a compra: preço, descrição, adicionais e pedido
              continuam disponíveis no cardápio e no detalhe do produto.
            </p>
          </Painel3D>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/35 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">Pontos interativos (hotspots)</p>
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
        polígonos reduzidos) e exporte os arquivos em escala coerente — de preferência em metros no
        tamanho real, pois o fallback Scene Viewer e o Quick Look usam a escala gravada no arquivo;
        o visualizador normaliza a escala usando as dimensões cadastradas. Ao substituir ou remover
        um modelo, o arquivo antigo é apagado do armazenamento após salvar. Hotspots válidos:{" "}
        <strong className="text-foreground/75">{serializarHotspots(hotspotsPreview).length}</strong>.
      </p>
    </section>
  );
}

export default Produto3DForm;
