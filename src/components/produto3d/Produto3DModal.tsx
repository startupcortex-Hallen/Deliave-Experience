import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Info,
  Maximize2,
  Minimize2,
  Ruler,
  Scan,
  Smartphone,
} from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ImagemProduto } from "@/components/menu/midia";
import { detectaWebGL } from "@/lib/device";
import { detectarPlataformaAr, ehNavegadorInApp } from "@/lib/ar";
import {
  classificarModelo3d,
  dimensoesProduto,
  dimensoesVerificadas,
  produtoTemGlb,
  produtoTemModelo3d,
  rotuloDimensoes,
} from "@/lib/produto-3d";
import type { Produto } from "@/lib/types";
import {
  ESTADO_VIEWER_3D_INICIAL,
  ModelViewer3D,
  type EstadoViewer3D,
} from "./ModelViewer";

function marcasRegua(larguraCm: number): number[] {
  const passos = [1, 2, 5, 10, 20, 50, 100];
  const passo = passos.find((valor) => larguraCm / valor <= 6) ?? 100;
  const marcas: number[] = [];
  for (let valor = 0; valor <= larguraCm + 0.001; valor += passo) {
    marcas.push(Number(valor.toFixed(2)));
  }
  if (marcas[marcas.length - 1] !== larguraCm) marcas.push(larguraCm);
  return marcas;
}

function ComparacaoEscala({
  largura,
  altura,
  profundidade,
}: {
  largura: number;
  altura: number;
  profundidade: number;
}) {
  const marcas = useMemo(() => marcasRegua(largura), [largura]);
  const maiorDimensao = Math.max(largura, profundidade, 1);
  const larguraVisual = Math.max(30, (largura / maiorDimensao) * 180);
  const profundidadeVisual = Math.max(18, (profundidade / maiorDimensao) * 110);
  const maiorAltura = Math.max(largura, profundidade, altura, 1);
  const alturaVisual = Math.max(18, (altura / maiorAltura) * 90);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-gold">
          <Ruler className="h-3.5 w-3.5" /> Comparação de escala
        </p>
        <span className="text-[10px] uppercase tracking-[0.12em] text-white/40">
          Medidas informadas pela equipe
        </span>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_190px]">
        <div>
          <div className="flex h-[124px] items-end justify-center rounded-xl border border-white/10 bg-black/25 px-4 pb-4">
            <div className="flex items-end gap-4">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className="rounded-[10px] border border-gold/60 bg-gold/15"
                  style={{ width: `${larguraVisual}px`, height: `${profundidadeVisual}px` }}
                />
                <span className="text-[9px] uppercase tracking-[0.1em] text-white/40">
                  área na mesa (L × P)
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className="w-[18px] rounded-full border border-white/35 bg-white/10"
                  style={{ height: `${alturaVisual}px` }}
                />
                <span className="text-[9px] uppercase tracking-[0.1em] text-white/40">altura</span>
              </div>
            </div>
          </div>
          <div className="mt-3">
            <div className="relative h-7">
              <div className="absolute inset-x-0 top-3 h-px bg-white/25" />
              {marcas.map((marca) => {
                const posicao = Math.min(100, (marca / largura) * 100);
                return (
                  <div
                    key={marca}
                    className="absolute top-1 -translate-x-1/2 text-center"
                    style={{ left: `${posicao}%` }}
                  >
                    <span className="mx-auto block h-2.5 w-px bg-white/35" />
                    <span className="mt-0.5 block whitespace-nowrap text-[9px] tabular-nums text-white/45">
                      {Number.isInteger(marca) ? marca : marca.toFixed(1).replace(".", ",")}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-center text-[9px] uppercase tracking-[0.14em] text-white/35">
              Régua métrica em centímetros
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 content-start gap-2 text-xs sm:grid-cols-1">
          <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
            <dt className="text-[10px] uppercase tracking-[0.1em] text-white/40">Largura</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{largura} cm</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
            <dt className="text-[10px] uppercase tracking-[0.1em] text-white/40">Profundidade</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{profundidade} cm</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
            <dt className="text-[10px] uppercase tracking-[0.1em] text-white/40">Altura</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{altura} cm</dd>
          </div>
        </dl>
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-white/40">
        Referência métrica abstrata baseada apenas nas dimensões cadastradas. Nenhum objeto externo
        é usado como comparação.
      </p>
    </div>
  );
}

export function Produto3DModal({
  produto,
  aberto,
  aoFechar,
}: {
  produto: Produto | null;
  aberto: boolean;
  aoFechar: () => void;
}) {
  const [suportaWebgl] = useState(() => detectaWebGL());
  const [telaCheia, setTelaCheia] = useState(false);
  const [compararEscala, setCompararEscala] = useState(false);
  const [estadoViewer, setEstadoViewer] = useState<EstadoViewer3D>({
    ...ESTADO_VIEWER_3D_INICIAL,
  });
  const palcoRef = useRef<HTMLDivElement>(null);
  const plataforma = useMemo(() => detectarPlataformaAr(), []);
  const emApp = useMemo(() => ehNavegadorInApp(), []);

  useEffect(() => {
    if (!aberto) {
      setCompararEscala(false);
      setTelaCheia(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    }
  }, [aberto]);

  useEffect(() => {
    setEstadoViewer({ ...ESTADO_VIEWER_3D_INICIAL });
    setCompararEscala(false);
    setTelaCheia(false);
  }, [produto?.id, aberto]);

  useEffect(() => {
    const aoMudar = () => setTelaCheia(document.fullscreenElement === palcoRef.current);
    document.addEventListener("fullscreenchange", aoMudar);
    return () => document.removeEventListener("fullscreenchange", aoMudar);
  }, []);

  if (!produto) return null;

  const dimensoes = dimensoesProduto(produto);
  const dimensoesOk = dimensoesVerificadas(produto);
  const temGlb = produtoTemGlb(produto);
  const temModelo = produtoTemModelo3d(produto);
  const status3d = classificarModelo3d(produto);
  const apple = plataforma === "ios";
  const habilitarAr = Boolean(temGlb && dimensoesOk && suportaWebgl);
  const escalaValidada = Boolean(
    dimensoesOk && estadoViewer.carregado && estadoViewer.escalaNormalizada,
  );
  const apenasUsdz = temModelo && !temGlb && Boolean(produto.modelo_3d_usdz_url);

  const alternarTelaCheia = () => {
    const palco = palcoRef.current;
    if (!palco) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    void palco.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={`${produto.nome} em 3D`}
      descricao="Gire em 360°, aproxime, veja as medidas reais e experimente na sua mesa."
      largura="max-w-5xl"
      className="theme-cinema"
    >
      <div className="space-y-4">
        <div
          ref={palcoRef}
          className="produto3d-palco relative h-[360px] overflow-hidden rounded-2xl border border-white/10 bg-[#141210] sm:h-[460px] lg:h-[500px]"
        >
          {!suportaWebgl ? (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <div className="mx-auto h-40 w-40 overflow-hidden rounded-xl border border-white/10 opacity-85">
                  <ImagemProduto url={produto.imagem_url} nome={produto.nome} />
                </div>
                <div className="mx-auto mt-3 max-w-sm">
                  <p className="text-sm font-medium text-white/85">
                    Visualização 3D indisponível neste dispositivo
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-white/50">
                    O WebGL não está disponível. Exibindo o fallback com a fotografia do produto.
                  </p>
                </div>
              </div>
            </div>
          ) : apenasUsdz ? (
            <div className="grid h-full place-items-center bg-gradient-to-b from-[#1d1a15] to-[#12110f] p-6 text-center">
              <div className="max-w-sm">
                <Box className="mx-auto h-9 w-9 text-gold" />
                <p className="mt-3 text-sm font-medium text-white/90">
                  Modelo disponível em USDZ
                </p>
                <p className="mt-1 text-xs leading-relaxed text-white/55">
                  Este produto ainda não possui um arquivo GLB para o visualizador 3D universal. No
                  iPhone/iPad, o AR Quick Look usa o USDZ enviado em escala real.
                </p>
                {apple && dimensoesOk && produto.modelo_3d_usdz_url ? (
                  <>
                    <a
                      rel="ar"
                      href={`${produto.modelo_3d_usdz_url}#allowsContentScaling=0`}
                      className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                    >
                      <img
                        src={
                          produto.imagem_url ??
                          "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                        }
                        alt=""
                        aria-hidden="true"
                        className="hidden"
                      />
                      <Smartphone className="h-4 w-4" /> Ver na minha mesa
                    </a>
                    <p className="mt-2 text-[10px] leading-relaxed text-white/40">
                      O Quick Look exibe o USDZ na escala gravada no arquivo (metros).
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-[11px] leading-relaxed text-white/45">
                    {dimensoesOk
                      ? "Abra em um iPhone ou iPad compatível para usar o Quick Look. Para visualização 3D em Android e computador, envie um modelo GLB."
                      : "Cadastre largura, altura e profundidade reais para liberar o AR em tamanho real."}
                  </p>
                )}
              </div>
            </div>
          ) : produto.modelo_3d_glb_url ? (
            <ModelViewer3D
              src={produto.modelo_3d_glb_url}
              usdzUrl={produto.modelo_3d_usdz_url}
              alt={produto.nome}
              dimensoesReais={dimensoes}
              escalaAjuste={produto.escala_3d}
              hotspots={produto.hotspots_json}
              habilitarAr={habilitarAr}
              mostrarControles
              onEstado={setEstadoViewer}
            />
          ) : null}

          {suportaWebgl && temGlb && !estadoViewer.erro ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap gap-1.5">
              {escalaValidada ? (
                <Badge cor="accent">
                  <Ruler className="h-3 w-3" /> Escala 1:1 · medidas reais
                </Badge>
              ) : dimensoesOk ? (
                <span className="rounded-full border border-white/15 bg-black/60 px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-white/65 backdrop-blur">
                  {estadoViewer.carregado ? "Escala não validada" : "Validando escala real…"}
                </span>
              ) : (
                <span className="rounded-full border border-white/15 bg-black/60 px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-white/65 backdrop-blur">
                  Dimensões não cadastradas · escala ilustrativa
                </span>
              )}
            </div>
          ) : null}

          {suportaWebgl && temGlb && !estadoViewer.erro ? (
            <button
              type="button"
              onClick={alternarTelaCheia}
              className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/60 text-white/80 backdrop-blur transition hover:text-white"
              aria-label={telaCheia ? "Sair da tela cheia" : "Tela cheia"}
              title={telaCheia ? "Sair da tela cheia" : "Tela cheia"}
            >
              {telaCheia ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <div className="space-y-2 text-xs leading-relaxed text-white/55">
            {dimensoesOk && dimensoes ? (
              <p className="flex items-start gap-2">
                <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                <span>
                  <span className="font-medium text-white/80">Medidas reais cadastradas:</span>{" "}
                  {rotuloDimensoes(produto)}. A escala do modelo é normalizada para essas medidas;
                  o selo 1:1 só aparece após a validação do modelo carregado.
                </span>
              </p>
            ) : (
              <p className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                <span>
                  As dimensões reais deste modelo ainda não foram cadastradas. A visualização 3D está
                  disponível em escala ilustrativa; o AR em tamanho real (1:1) fica desativado até
                  que a equipe informe largura, altura e profundidade.
                </span>
              </p>
            )}
            {produto.hotspots_json.length ? (
              <p className="flex items-start gap-2">
                <Scan className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                Toque nos pontos dourados do modelo para descobrir detalhes do prato.
              </p>
            ) : null}
            {habilitarAr ? (
              <p className="flex items-start gap-2">
                <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                <span>
                  <span className="font-medium text-white/80">Ver na minha mesa:</span>{" "}
                  {estadoViewer.carregado && !estadoViewer.escalaNormalizada
                    ? "não foi possível validar a escala real do modelo carregado; o AR em tamanho real fica bloqueado até a validação."
                    : estadoViewer.arSuportado
                      ? "em aparelhos compatíveis, a câmera abre em realidade aumentada. Aponte para uma superfície plana da mesa e posicione o prato em tamanho real."
                      : "disponível em celulares compatíveis (Android com WebXR/Scene Viewer e iPhone com Quick Look). No computador permanece a visualização 3D interativa."}
                  {emApp ? " Abra a página no navegador do aparelho para usar o AR." : ""}
                </span>
              </p>
            ) : temModelo && !dimensoesOk ? (
              <p className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                <span>
                  O AR em tamanho real está bloqueado enquanto as três dimensões reais não forem
                  cadastradas. Status atual: {status3d.rotulo.toLowerCase()}.
                </span>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {dimensoesOk && dimensoes ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCompararEscala((atual) => !atual)}
              >
                <Ruler className="h-3.5 w-3.5" /> Comparar escala
              </Button>
            ) : null}
          </div>
        </div>

        {compararEscala && dimensoes ? (
          <ComparacaoEscala
            largura={dimensoes.largura}
            altura={dimensoes.altura}
            profundidade={dimensoes.profundidade}
          />
        ) : null}
      </div>
    </Modal>
  );
}

export default Produto3DModal;
