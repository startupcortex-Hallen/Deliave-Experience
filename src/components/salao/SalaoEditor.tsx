import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Armchair,
  Box,
  CheckCircle2,
  Circle,
  CloudCheck,
  CloudOff,
  Copy,
  DoorOpen,
  Eye,
  Frame,
  Grid3X3,
  Info,
  LayoutGrid,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Music2,
  PanelsTopLeft,
  Plus,
  RectangleHorizontal,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sofa,
  Sparkles,
  Square,
  Store,
  TreePine,
  TriangleAlert,
  Trash2,
  Undo2,
  Wine,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EstadoErro, Skeleton } from "@/components/ui/feedback";
import { adminSalaoQuery } from "@/lib/queries";
import { detectaWebGL } from "@/lib/device";
import {
  ErroConflitoSalao,
  gerarLayoutInicialSalao,
  salvarSalaoAdmin,
} from "@/lib/operacao";
import {
  boundsDeItens,
  CORES_SALAO,
  detectarColisoes,
  distanciaEnquadramento,
  FORMATOS_MESA,
  idsComAlerta,
  limitar,
  MARGEM_CIRCULACAO_MAX,
  MARGEM_CIRCULACAO_MIN,
  MARGEM_CIRCULACAO_PADRAO,
  nomeUnicoMesa,
  normalizarRotacao,
  novoId,
  rotuloTipoElemento,
  slugify,
  snapGrade,
  TIPOS_ELEMENTO,
} from "@/lib/salao";
import { gerarLayoutDemonstrativoEspacado } from "@/lib/layout-demo";
import type {
  ConfigSalao,
  ElementoSalao,
  FormatoMesa,
  Mesa,
  SalaoAdminSnapshot,
  SetorSalao,
  TipoElementoSalao,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { SalaoPlanta2D } from "./SalaoPlanta2D";
import type { CameraSalao, MesaCena, SelecaoSalao } from "./SalaoCanvas";

const SalaoCanvas = lazy(() => import("./SalaoCanvas"));

type DocEditor = SalaoAdminSnapshot & {
  remocoes: { mesas: string[]; elementos: string[]; setores: string[] };
};

type StatusSalvamento = "idle" | "salvando" | "salvo" | "erro" | "conflito";

type AlvoExclusao = { tipo: "mesa" | "elemento" | "setor"; id: string };

type Props = {
  podeEditar: boolean;
  onAlterou?: () => void | Promise<void>;
};

const ICONE_ELEMENTO: Record<TipoElementoSalao, ComponentType<{ className?: string }>> = {
  sofa: Sofa,
  lounge: Armchair,
  cadeira: Armchair,
  banco: PanelsTopLeft,
  balcao: Store,
  bar: Wine,
  palco: Music2,
  planta: TreePine,
  parede: PanelsTopLeft,
  porta: DoorOpen,
  janela: Frame,
  divisoria: LayoutGrid,
};

const ICONE_FORMATO: Record<FormatoMesa, ComponentType<{ className?: string }>> = {
  redonda: Circle,
  quadrada: Square,
  retangular: RectangleHorizontal,
  bistro: Minus,
  vip: Sparkles,
};

function docDeSnapshot(snapshot: SalaoAdminSnapshot): DocEditor {
  return {
    ...snapshot,
    remocoes: { mesas: [], elementos: [], setores: [] },
  };
}

function boundsDoDocumento(mesas: Mesa[], elementos: ElementoSalao[]) {
  return boundsDeItens([
    ...mesas.map((mesa) => ({
      posicao_x: mesa.posicao_x,
      posicao_y: mesa.posicao_y,
      rotacao: mesa.rotacao,
      largura: mesa.largura,
      profundidade: mesa.profundidade,
    })),
    ...elementos.map((elemento) => ({
      posicao_x: elemento.posicao_x,
      posicao_y: elemento.posicao_y,
      rotacao: elemento.rotacao,
      largura: elemento.largura,
      profundidade: elemento.profundidade,
    })),
  ]);
}

function cameraEditor(
  mesas: Mesa[],
  elementos: ElementoSalao[],
  sequencia: number,
  aspect = 1.6,
): CameraSalao {
  const bounds = boundsDoDocumento(mesas, elementos);
  const distancia = distanciaEnquadramento(bounds.largura, bounds.profundidade, aspect, 42);
  return {
    chave: `editor-${sequencia}`,
    posicao: [distancia * 0.5, distancia * 0.62, distancia * 0.64],
    alvo: [0, 0.5, 0],
  };
}

function cameraSuperior(
  mesas: Mesa[],
  elementos: ElementoSalao[],
  sequencia: number,
  aspect = 1.6,
): CameraSalao {
  const bounds = boundsDoDocumento(mesas, elementos);
  const distancia = distanciaEnquadramento(bounds.largura, bounds.profundidade, aspect, 42);
  return {
    chave: `editor-topo-${sequencia}`,
    posicao: [0, distancia * 0.86, 0.05],
    alvo: [0, 0, 0],
  };
}

function aspectoJanela(): number {
  if (typeof window === "undefined" || window.innerWidth <= 0 || window.innerHeight <= 0) {
    return 1.6;
  }
  return window.innerWidth / window.innerHeight;
}

type LayoutEspacadoGerado = ReturnType<typeof gerarLayoutDemonstrativoEspacado>;

function validarDocumento(doc: DocEditor): string | null {
  const slugs = new Set<string>();
  for (const setor of doc.setores) {
    if (!setor.nome.trim()) return "Informe o nome de todos os setores.";
    if (!/^#[0-9A-Fa-f]{6}$/.test(setor.cor)) return `Cor inválida no setor ${setor.nome}.`;
    if (!setor.slug.trim()) return `Identificador inválido no setor ${setor.nome}.`;
    if (slugs.has(setor.slug)) return `Existem setores com o mesmo identificador (${setor.slug}).`;
    slugs.add(setor.slug);
  }
  for (const mesa of doc.mesas) {
    if (!mesa.nome.trim()) return "Informe o nome de todas as mesas.";
    if (mesa.nome.trim().length > 40) return `O nome da mesa "${mesa.nome}" é longo demais.`;
    if (!Number.isFinite(mesa.capacidade) || mesa.capacidade < 1 || mesa.capacidade > 50) {
      return `Capacidade inválida na mesa ${mesa.nome}.`;
    }
    if (
      !Number.isFinite(mesa.capacidade_min) ||
      mesa.capacidade_min < 1 ||
      mesa.capacidade_min > mesa.capacidade
    ) {
      return `Capacidade mínima inválida na mesa ${mesa.nome}.`;
    }
    if (
      !Number.isFinite(mesa.largura) ||
      !Number.isFinite(mesa.profundidade) ||
      !Number.isFinite(mesa.altura) ||
      mesa.largura < 0.1 ||
      mesa.profundidade < 0.1 ||
      mesa.altura < 0.1
    ) {
      return `Dimensões inválidas na mesa ${mesa.nome}.`;
    }
    if (Math.abs(mesa.posicao_x) > 100 || Math.abs(mesa.posicao_y) > 100) {
      return `Posição fora dos limites na mesa ${mesa.nome}.`;
    }
  }
  for (const elemento of doc.elementos) {
    if (
      !Number.isFinite(elemento.largura) ||
      !Number.isFinite(elemento.profundidade) ||
      !Number.isFinite(elemento.altura) ||
      elemento.largura < 0.05 ||
      elemento.profundidade < 0.05 ||
      elemento.altura < 0.05
    ) {
      return "Há um elemento com dimensões inválidas.";
    }
  }
  return null;
}

function statusMesaEditor(mesa: Mesa): MesaCena["status"] {
  if (!mesa.ativa) return "inativa";
  if (mesa.bloqueada) return "bloqueada";
  return "disponivel";
}

export function SalaoEditor({ podeEditar, onAlterou }: Props) {
  const consulta = useQuery({
    ...adminSalaoQuery,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  const [doc, setDoc] = useState<DocEditor | null>(null);
  const docRef = useRef<DocEditor | null>(null);
  const [passado, setPassado] = useState<DocEditor[]>([]);
  const [futuro, setFuturo] = useState<DocEditor[]>([]);
  const [sujo, setSujo] = useState(false);
  const [statusSalvamento, setStatusSalvamento] = useState<StatusSalvamento>("idle");
  const [erroSalvamento, setErroSalvamento] = useState<string | null>(null);
  const [selecao, setSelecao] = useState<SelecaoSalao | null>(null);
  const [setorAtivoId, setSetorAtivoId] = useState("");
  const [suportaWebgl] = useState(() => detectaWebGL());
  const [modoVisualizacao, setModoVisualizacao] = useState<"3d" | "2d">(
    suportaWebgl ? "3d" : "2d",
  );
  const [camera, setCamera] = useState<CameraSalao>({
    chave: "editor-inicial",
    posicao: [10, 13, 12],
    alvo: [0, 0.5, 0],
  });
  const [alvoExclusao, setAlvoExclusao] = useState<AlvoExclusao | null>(null);
  const [modalLayout, setModalLayout] = useState(false);
  const [gerandoLayout, setGerandoLayout] = useState(false);
  const [recarregando, setRecarregando] = useState(false);
  const [modoAmpliado, setModoAmpliado] = useState(false);
  const [margemCirculacao, setMargemCirculacao] = useState(() => {
    try {
      const salvo = Number(window.localStorage.getItem("deliave.margem.salao"));
      if (Number.isFinite(salvo) && salvo > 0) {
        return limitar(salvo, MARGEM_CIRCULACAO_MIN, MARGEM_CIRCULACAO_MAX);
      }
    } catch {
      // localStorage indisponível neste contexto.
    }
    return MARGEM_CIRCULACAO_PADRAO;
  });
  const [previewEspacado, setPreviewEspacado] = useState<LayoutEspacadoGerado | null>(null);
  const [confirmarPublicacaoAlertas, setConfirmarPublicacaoAlertas] = useState(false);
  const cameraSeq = useRef(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewportAspectRef = useRef(1.6);
  const docPronto = doc !== null;
  const revisaoRef = useRef(0);
  const salvarEmVooRef = useRef(false);
  const pendenteRef = useRef(false);
  const arrastandoHistRef = useRef<string | null>(null);
  const salvarRef = useRef<(() => Promise<void>) | null>(null);
  const sujoRef = useRef(false);
  const podeEditarRef = useRef(podeEditar);
  sujoRef.current = sujo;
  podeEditarRef.current = podeEditar;

  useEffect(() => {
    if (!consulta.data || docRef.current) return;
    const inicial = docDeSnapshot(consulta.data);
    docRef.current = inicial;
    setDoc(inicial);
    setSetorAtivoId(inicial.setores.find((setor) => setor.ativo)?.id ?? inicial.setores[0]?.id ?? "");
    cameraSeq.current += 1;
    setCamera(cameraEditor(inicial.mesas, inicial.elementos, cameraSeq.current, aspectoJanela()));
  }, [consulta.data]);

  useEffect(() => {
    if (!doc) return;
    if (setorAtivoId && doc.setores.some((setor) => setor.id === setorAtivoId)) return;
    setSetorAtivoId(doc.setores.find((setor) => setor.ativo)?.id ?? doc.setores[0]?.id ?? "");
  }, [doc, setorAtivoId]);

  const colisoes = useMemo(
    () => (doc ? detectarColisoes(doc, margemCirculacao) : []),
    [doc, margemCirculacao],
  );
  const alertaIds = useMemo(() => idsComAlerta(colisoes), [colisoes]);

  useEffect(() => {
    try {
      window.localStorage.setItem("deliave.margem.salao", String(margemCirculacao));
    } catch {
      // localStorage indisponível neste contexto.
    }
  }, [margemCirculacao]);

  useEffect(() => {
    const elemento = viewportRef.current;
    if (!elemento) return;
    const medir = () => {
      const rect = elemento.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        viewportAspectRef.current = rect.width / rect.height;
      }
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(elemento);
    return () => observer.disconnect();
  }, [docPronto, modoVisualizacao, modoAmpliado]);

  useEffect(() => {
    if (!modoAmpliado) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setModoAmpliado(false);
    };
    window.addEventListener("keydown", aoTeclar);
    const timer = window.setTimeout(() => {
      const atual = docRef.current;
      if (!atual) return;
      cameraSeq.current += 1;
      setCamera(
        cameraEditor(atual.mesas, atual.elementos, cameraSeq.current, viewportAspectRef.current || aspectoJanela()),
      );
    }, 240);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", aoTeclar);
      window.clearTimeout(timer);
    };
  }, [modoAmpliado]);

  const aplicar = (
    mutador: (atual: DocEditor) => DocEditor,
    opcoes?: { historico?: boolean },
  ) => {
    const atual = docRef.current;
    if (!atual) return;
    const proximo = mutador(atual);
    if (proximo === atual) return;
    if (opcoes?.historico !== false) {
      setPassado((anterior) => [...anterior.slice(-49), atual]);
      setFuturo([]);
    }
    revisaoRef.current += 1;
    docRef.current = proximo;
    setDoc(proximo);
    setSujo(true);
    setStatusSalvamento((anterior) =>
      anterior === "erro" || anterior === "salvo" ? "idle" : anterior,
    );
  };

  const mesclarVersoes = (resposta: SalaoAdminSnapshot) => {
    const atual = docRef.current;
    if (!atual) return;
    const setoresServidor = new Map(resposta.setores.map((setor) => [setor.id, setor]));
    const mesasServidor = new Map(resposta.mesas.map((mesa) => [mesa.id, mesa]));
    const elementosServidor = new Map(resposta.elementos.map((elemento) => [elemento.id, elemento]));
    const proximo: DocEditor = {
      ...atual,
      setores: atual.setores.map((setor) => {
        const servidor = setoresServidor.get(setor.id);
        return servidor
          ? { ...setor, created_at: servidor.created_at, updated_at: servidor.updated_at }
          : setor;
      }),
      mesas: atual.mesas.map((mesa) => {
        const servidor = mesasServidor.get(mesa.id);
        return servidor ? { ...mesa, versao: servidor.versao } : mesa;
      }),
      elementos: atual.elementos.map((elemento) => {
        const servidor = elementosServidor.get(elemento.id);
        return servidor ? { ...elemento, versao: servidor.versao } : elemento;
      }),
    };
    docRef.current = proximo;
    setDoc(proximo);
  };

  const salvar = async () => {
    if (!podeEditar) return;
    if (salvarEmVooRef.current) {
      pendenteRef.current = true;
      return;
    }
    const atual = docRef.current;
    if (!atual) return;
    const erroValidacao = validarDocumento(atual);
    if (erroValidacao) {
      setStatusSalvamento("erro");
      setErroSalvamento(erroValidacao);
      return;
    }
    salvarEmVooRef.current = true;
    const revisao = revisaoRef.current;
    setStatusSalvamento("salvando");
    setErroSalvamento(null);
    try {
      const resposta = await salvarSalaoAdmin({
        config: atual.config,
        setores: atual.setores,
        mesas: atual.mesas,
        elementos: atual.elementos,
        remover_mesas: atual.remocoes.mesas,
        remover_elementos: atual.remocoes.elementos,
        remover_setores: atual.remocoes.setores,
      });
      if (revisaoRef.current === revisao) {
        const novoDoc = docDeSnapshot(resposta);
        docRef.current = novoDoc;
        setDoc(novoDoc);
        setSujo(false);
        setStatusSalvamento("salvo");
      } else {
        mesclarVersoes(resposta);
        pendenteRef.current = true;
        setStatusSalvamento("idle");
      }
      await onAlterou?.();
    } catch (erro) {
      if (erro instanceof ErroConflitoSalao) {
        setStatusSalvamento("conflito");
        setErroSalvamento(erro.message);
      } else {
        setStatusSalvamento("erro");
        setErroSalvamento(
          erro instanceof Error ? erro.message : "Não foi possível salvar o salão.",
        );
      }
    } finally {
      salvarEmVooRef.current = false;
      if (pendenteRef.current) {
        pendenteRef.current = false;
        if (revisaoRef.current !== revisao && docRef.current) {
          window.setTimeout(() => {
            void salvarRef.current?.();
          }, 0);
        }
      }
    }
  };
  salvarRef.current = salvar;

  useEffect(() => {
    if (!doc || !sujo || !podeEditar) return;
    if (statusSalvamento === "erro" || statusSalvamento === "conflito") return;
    const timer = window.setTimeout(() => {
      void salvarRef.current?.();
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [doc, sujo, podeEditar, statusSalvamento]);

  useEffect(() => {
    return () => {
      if (!sujoRef.current || !podeEditarRef.current) return;
      if (salvarEmVooRef.current) {
        pendenteRef.current = true;
        return;
      }
      void salvarRef.current?.();
    };
  }, []);

  const comVersoesAtuais = (destino: DocEditor): DocEditor => {
    const atual = docRef.current;
    if (!atual) return destino;
    const versoesMesas = new Map(atual.mesas.map((mesa) => [mesa.id, mesa.versao]));
    const versoesElementos = new Map(
      atual.elementos.map((elemento) => [elemento.id, elemento.versao]),
    );
    const versoesSetores = new Map(atual.setores.map((setor) => [setor.id, setor]));

    const destinoMesaIds = new Set(destino.mesas.map((mesa) => mesa.id));
    const destinoElementoIds = new Set(destino.elementos.map((elemento) => elemento.id));
    const destinoSetorIds = new Set(destino.setores.map((setor) => setor.id));
    const removerMesas = atual.mesas
      .filter((mesa) => !destinoMesaIds.has(mesa.id))
      .map((mesa) => mesa.id);
    const removerElementos = atual.elementos
      .filter((elemento) => !destinoElementoIds.has(elemento.id))
      .map((elemento) => elemento.id);
    const removerSetores = atual.setores
      .filter((setor) => !destinoSetorIds.has(setor.id))
      .map((setor) => setor.id);

    return {
      ...destino,
      remocoes: {
        mesas: [
          ...new Set([
            ...destino.remocoes.mesas.filter((id) => !destinoMesaIds.has(id)),
            ...removerMesas,
          ]),
        ],
        elementos: [
          ...new Set([
            ...destino.remocoes.elementos.filter((id) => !destinoElementoIds.has(id)),
            ...removerElementos,
          ]),
        ],
        setores: [
          ...new Set([
            ...destino.remocoes.setores.filter((id) => !destinoSetorIds.has(id)),
            ...removerSetores,
          ]),
        ],
      },
      setores: destino.setores.map((setor) => {
        const servidor = versoesSetores.get(setor.id);
        return servidor
          ? { ...setor, created_at: servidor.created_at, updated_at: servidor.updated_at }
          : setor;
      }),
      mesas: destino.mesas.map((mesa) => {
        const versao = versoesMesas.get(mesa.id);
        return versao ? { ...mesa, versao } : mesa;
      }),
      elementos: destino.elementos.map((elemento) => {
        const versao = versoesElementos.get(elemento.id);
        return versao ? { ...elemento, versao } : elemento;
      }),
    };
  };

  const desfazer = () => {
    const atual = docRef.current;
    if (!atual || !passado.length) return;
    const anterior = passado[passado.length - 1];
    if (!anterior) return;
    const restaurado = comVersoesAtuais(anterior);
    setPassado((lista) => lista.slice(0, -1));
    setFuturo((lista) => [atual, ...lista].slice(0, 50));
    revisaoRef.current += 1;
    docRef.current = restaurado;
    setDoc(restaurado);
    setSujo(true);
    setStatusSalvamento((status) => (status === "erro" ? "idle" : status));
  };

  const refazer = () => {
    const atual = docRef.current;
    if (!atual || !futuro.length) return;
    const proximo = futuro[0];
    if (!proximo) return;
    const restaurado = comVersoesAtuais(proximo);
    setFuturo((lista) => lista.slice(1));
    setPassado((lista) => [...lista.slice(-49), atual]);
    revisaoRef.current += 1;
    docRef.current = restaurado;
    setDoc(restaurado);
    setSujo(true);
    setStatusSalvamento((status) => (status === "erro" ? "idle" : status));
  };

  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      const alvo = evento.target as HTMLElement | null;
      const editandoCampo =
        Boolean(alvo) &&
        (alvo?.tagName === "INPUT" ||
          alvo?.tagName === "TEXTAREA" ||
          alvo?.tagName === "SELECT" ||
          alvo?.isContentEditable);
      if (editandoCampo) return;
      const modificador = evento.ctrlKey || evento.metaKey;
      if (modificador && evento.key.toLowerCase() === "z") {
        evento.preventDefault();
        if (evento.shiftKey) refazer();
        else desfazer();
      } else if (modificador && evento.key.toLowerCase() === "y") {
        evento.preventDefault();
        refazer();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  const recarregarLayout = async () => {
    setRecarregando(true);
    try {
      const resposta = await consulta.refetch();
      if (resposta.data) {
        const novoDoc = docDeSnapshot(resposta.data);
        docRef.current = novoDoc;
        setDoc(novoDoc);
        setPassado([]);
        setFuturo([]);
        setSujo(false);
        setStatusSalvamento("idle");
        setErroSalvamento(null);
        setSelecao(null);
        setSetorAtivoId(
          novoDoc.setores.find((setor) => setor.ativo)?.id ?? novoDoc.setores[0]?.id ?? "",
        );
        cameraSeq.current += 1;
        setCamera(
          cameraEditor(
            novoDoc.mesas,
            novoDoc.elementos,
            cameraSeq.current,
            viewportAspectRef.current || aspectoJanela(),
          ),
        );
        toast.success("Layout recarregado do servidor.");
      }
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível recarregar o layout.");
    } finally {
      setRecarregando(false);
    }
  };

  const gerarLayoutInicial = async () => {
    setGerandoLayout(true);
    try {
      const resposta = await gerarLayoutInicialSalao();
      const novoDoc = docDeSnapshot(resposta);
      docRef.current = novoDoc;
      setDoc(novoDoc);
      setPassado([]);
      setFuturo([]);
      setSujo(false);
      setStatusSalvamento("salvo");
      setErroSalvamento(null);
      setSelecao(null);
      setSetorAtivoId(
        novoDoc.setores.find((setor) => setor.ativo)?.id ?? novoDoc.setores[0]?.id ?? "",
      );
      cameraSeq.current += 1;
      setCamera(
        cameraEditor(
          novoDoc.mesas,
          novoDoc.elementos,
          cameraSeq.current,
          viewportAspectRef.current || aspectoJanela(),
        ),
      );
      setModalLayout(false);
      toast.success("Layout demonstrativo gerado. Edite e publique quando estiver pronto.");
      await onAlterou?.();
    } catch (erro) {
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível gerar o layout inicial.",
      );
    } finally {
      setGerandoLayout(false);
    }
  };

  const selecionarMesa = (id: string) => setSelecao({ tipo: "mesa", id });
  const selecionarElemento = (id: string) => setSelecao({ tipo: "elemento", id });
  const limparSelecao = () => setSelecao(null);

  const moverItem = (
    tipo: "mesa" | "elemento",
    id: string,
    posicaoX: number,
    posicaoY: number,
  ) => {
    const chave = `${tipo}:${id}`;
    const novoHistorico = arrastandoHistRef.current !== chave;
    arrastandoHistRef.current = chave;
    aplicar(
      (atual) => {
        if (tipo === "mesa") {
          const existente = atual.mesas.find((mesa) => mesa.id === id);
          if (!existente) return atual;
          if (existente.posicao_x === posicaoX && existente.posicao_y === posicaoY) return atual;
          return {
            ...atual,
            mesas: atual.mesas.map((mesa) =>
              mesa.id === id ? { ...mesa, posicao_x: posicaoX, posicao_y: posicaoY } : mesa,
            ),
          };
        }
        const existente = atual.elementos.find((elemento) => elemento.id === id);
        if (!existente) return atual;
        if (existente.posicao_x === posicaoX && existente.posicao_y === posicaoY) return atual;
        return {
          ...atual,
          elementos: atual.elementos.map((elemento) =>
            elemento.id === id
              ? { ...elemento, posicao_x: posicaoX, posicao_y: posicaoY }
              : elemento,
          ),
        };
      },
      { historico: novoHistorico },
    );
  };

  const fimArrasto = () => {
    arrastandoHistRef.current = null;
  };

  const editarMesa = (id: string, patch: Partial<Mesa>) => {
    aplicar((atual) => {
      const mesas = atual.mesas.map((mesa) => {
        if (mesa.id !== id) return mesa;
        const proximo: Mesa = { ...mesa, ...patch };
        proximo.capacidade = limitar(Math.round(proximo.capacidade || 1), 1, 50);
        proximo.capacidade_min = limitar(
          Math.round(proximo.capacidade_min || 1),
          1,
          proximo.capacidade,
        );
        proximo.largura = limitar(proximo.largura || 0.1, 0.1, 50);
        proximo.profundidade = limitar(proximo.profundidade || 0.1, 0.1, 50);
        proximo.altura = limitar(proximo.altura || 0.1, 0.1, 20);
        proximo.rotacao = normalizarRotacao(proximo.rotacao);
        proximo.posicao_x = limitar(proximo.posicao_x, -100, 100);
        proximo.posicao_y = limitar(proximo.posicao_y, -100, 100);
        if (patch.setor_id !== undefined) {
          const setor = atual.setores.find((item) => item.id === patch.setor_id);
          proximo.area = setor?.nome ?? null;
        }
        return proximo;
      });
      return { ...atual, mesas };
    });
  };

  const editarElemento = (id: string, patch: Partial<ElementoSalao>) => {
    aplicar((atual) => {
      const elementos = atual.elementos.map((elemento) => {
        if (elemento.id !== id) return elemento;
        const proximo: ElementoSalao = { ...elemento, ...patch };
        proximo.largura = limitar(proximo.largura || 0.05, 0.05, 100);
        proximo.profundidade = limitar(proximo.profundidade || 0.05, 0.05, 100);
        proximo.altura = limitar(proximo.altura || 0.05, 0.05, 100);
        proximo.rotacao = normalizarRotacao(proximo.rotacao);
        proximo.posicao_x = limitar(proximo.posicao_x, -100, 100);
        proximo.posicao_y = limitar(proximo.posicao_y, -100, 100);
        return proximo;
      });
      return { ...atual, elementos };
    });
  };

  const adicionarMesa = (formato: FormatoMesa) => {
    const atual = docRef.current;
    if (!atual) return;
    const definicao = FORMATOS_MESA.find((item) => item.valor === formato) ?? FORMATOS_MESA[1]!;
    const bounds = boundsDeItens([
      ...atual.mesas.map((mesa) => ({
        posicao_x: mesa.posicao_x,
        posicao_y: mesa.posicao_y,
        rotacao: mesa.rotacao,
        largura: mesa.largura,
        profundidade: mesa.profundidade,
      })),
      ...atual.elementos.map((elemento) => ({
        posicao_x: elemento.posicao_x,
        posicao_y: elemento.posicao_y,
        rotacao: elemento.rotacao,
        largura: elemento.largura,
        profundidade: elemento.profundidade,
      })),
    ]);
    const setor =
      atual.setores.find((item) => item.id === setorAtivoId) ??
      atual.setores.find((item) => item.ativo) ??
      atual.setores[0] ??
      null;
    const deslocamento = ((atual.mesas.length % 5) - 2) * 0.55;
    const nova: Mesa = {
      id: novoId(),
      nome: nomeUnicoMesa(
        `Mesa ${String(atual.mesas.length + 1).padStart(2, "0")}`,
        atual.mesas,
      ),
      capacidade: definicao.capacidade,
      capacidade_min: definicao.capacidadeMin,
      area: setor?.nome ?? null,
      setor_id: setor?.id ?? null,
      formato,
      posicao_x: snapGrade(bounds.centroX + deslocamento),
      posicao_y: snapGrade(bounds.centroY + deslocamento),
      rotacao: 0,
      largura: definicao.largura,
      profundidade: definicao.profundidade,
      altura: definicao.altura,
      observacoes: null,
      bloqueada: false,
      motivo_bloqueio: null,
      ativa: true,
      versao: 0,
      created_at: "",
      updated_at: "",
    };
    aplicar((docAtual) => ({ ...docAtual, mesas: [...docAtual.mesas, nova] }));
    setSelecao({ tipo: "mesa", id: nova.id });
    toast.success("Mesa adicionada. Arraste para posicionar.");
  };

  const adicionarElemento = (tipo: TipoElementoSalao) => {
    const atual = docRef.current;
    if (!atual) return;
    const definicao = TIPOS_ELEMENTO.find((item) => item.valor === tipo) ?? TIPOS_ELEMENTO[0]!;
    const bounds = boundsDeItens([
      ...atual.mesas.map((mesa) => ({
        posicao_x: mesa.posicao_x,
        posicao_y: mesa.posicao_y,
        rotacao: mesa.rotacao,
        largura: mesa.largura,
        profundidade: mesa.profundidade,
      })),
      ...atual.elementos.map((elemento) => ({
        posicao_x: elemento.posicao_x,
        posicao_y: elemento.posicao_y,
        rotacao: elemento.rotacao,
        largura: elemento.largura,
        profundidade: elemento.profundidade,
      })),
    ]);
    const setor =
      atual.setores.find((item) => item.id === setorAtivoId) ??
      atual.setores.find((item) => item.ativo) ??
      null;
    const existentes = atual.elementos.filter((elemento) => elemento.tipo === tipo).length;
    const baseNome = rotuloTipoElemento(tipo);
    let nome = existentes ? `${baseNome} ${existentes + 1}` : baseNome;
    const nomes = new Set(atual.elementos.map((elemento) => (elemento.nome ?? "").toLowerCase()));
    let sufixo = existentes + 1;
    while (nomes.has(nome.toLowerCase())) {
      sufixo += 1;
      nome = `${baseNome} ${sufixo}`;
    }
    const deslocamento = ((atual.elementos.length % 5) - 2) * 0.5;
    const novo: ElementoSalao = {
      id: novoId(),
      tipo,
      nome,
      setor_id: setor?.id ?? null,
      posicao_x: snapGrade(bounds.centroX + deslocamento),
      posicao_y: snapGrade(bounds.centroY + deslocamento),
      rotacao: 0,
      largura: definicao.largura,
      profundidade: definicao.profundidade,
      altura: definicao.altura,
      cor: null,
      ativo: true,
      ordem: Math.max(0, ...atual.elementos.map((elemento) => elemento.ordem)) + 1,
      versao: 0,
    };
    aplicar((docAtual) => ({ ...docAtual, elementos: [...docAtual.elementos, novo] }));
    setSelecao({ tipo: "elemento", id: novo.id });
    toast.success(`${definicao.rotulo} adicionado. Arraste para posicionar.`);
  };

  const duplicarSelecionado = () => {
    if (!selecao) return;
    if (selecao.tipo === "mesa") {
      const atual = docRef.current;
      const original = atual?.mesas.find((mesa) => mesa.id === selecao.id);
      if (!original) return;
      const copia: Mesa = {
        ...original,
        id: novoId(),
        nome: nomeUnicoMesa(`${original.nome} (cópia)`, atual?.mesas ?? []),
        posicao_x: snapGrade(original.posicao_x + 0.7),
        posicao_y: snapGrade(original.posicao_y + 0.7),
        versao: 0,
        created_at: "",
        updated_at: "",
      };
      aplicar((docAtual) => ({ ...docAtual, mesas: [...docAtual.mesas, copia] }));
      setSelecao({ tipo: "mesa", id: copia.id });
      toast.success("Mesa duplicada.");
      return;
    }
    const atual = docRef.current;
    const original = atual?.elementos.find((elemento) => elemento.id === selecao.id);
    if (!original) return;
    const copia: ElementoSalao = {
      ...original,
      id: novoId(),
      nome: `${original.nome || rotuloTipoElemento(original.tipo)} (cópia)`,
      posicao_x: snapGrade(original.posicao_x + 0.6),
      posicao_y: snapGrade(original.posicao_y + 0.6),
      ordem: Math.max(0, ...(atual?.elementos.map((elemento) => elemento.ordem) ?? [0])) + 1,
      versao: 0,
      created_at: undefined,
      updated_at: undefined,
    };
    aplicar((docAtual) => ({ ...docAtual, elementos: [...docAtual.elementos, copia] }));
    setSelecao({ tipo: "elemento", id: copia.id });
    toast.success("Elemento duplicado.");
  };

  const confirmarExclusao = () => {
    const alvo = alvoExclusao;
    if (!alvo) return;
    const atual = docRef.current;
    if (!atual) return;
    if (alvo.tipo === "mesa") {
      aplicar((docAtual) => ({
        ...docAtual,
        mesas: docAtual.mesas.filter((mesa) => mesa.id !== alvo.id),
        remocoes: {
          ...docAtual.remocoes,
          mesas: [...new Set([...docAtual.remocoes.mesas, alvo.id])],
        },
      }));
      if (selecao?.tipo === "mesa" && selecao.id === alvo.id) setSelecao(null);
      toast.success("Mesa removida do layout.");
    } else if (alvo.tipo === "elemento") {
      aplicar((docAtual) => ({
        ...docAtual,
        elementos: docAtual.elementos.filter((elemento) => elemento.id !== alvo.id),
        remocoes: {
          ...docAtual.remocoes,
          elementos: [...new Set([...docAtual.remocoes.elementos, alvo.id])],
        },
      }));
      if (selecao?.tipo === "elemento" && selecao.id === alvo.id) setSelecao(null);
      toast.success("Elemento removido do layout.");
    } else {
      const setor = atual.setores.find((item) => item.id === alvo.id);
      aplicar((docAtual) => ({
        ...docAtual,
        setores: docAtual.setores.filter((item) => item.id !== alvo.id),
        mesas: docAtual.mesas.map((mesa) =>
          mesa.setor_id === alvo.id ? { ...mesa, setor_id: null, area: null } : mesa,
        ),
        elementos: docAtual.elementos.map((elemento) =>
          elemento.setor_id === alvo.id ? { ...elemento, setor_id: null } : elemento,
        ),
        remocoes: {
          ...docAtual.remocoes,
          setores: [...new Set([...docAtual.remocoes.setores, alvo.id])],
        },
      }));
      setSetorAtivoId((anterior) => (anterior === alvo.id ? "" : anterior));
      toast.success(`Setor ${setor?.nome ?? ""} removido.`);
    }
    setAlvoExclusao(null);
  };

  const adicionarSetor = () => {
    const atual = docRef.current;
    if (!atual) return;
    const base = "Novo setor";
    let numero = atual.setores.length + 1;
    let nome = `${base} ${numero}`;
    const nomes = new Set(atual.setores.map((setor) => setor.nome.toLowerCase()));
    while (nomes.has(nome.toLowerCase())) {
      numero += 1;
      nome = `${base} ${numero}`;
    }
    let slug = slugify(nome) || `setor-${numero}`;
    const slugs = new Set(atual.setores.map((setor) => setor.slug));
    while (slugs.has(slug)) {
      numero += 1;
      slug = `${slugify(base)}-${numero}`;
    }
    const novo: SetorSalao = {
      id: novoId(),
      nome,
      slug,
      cor: CORES_SALAO[atual.setores.length % CORES_SALAO.length] ?? "#B18A4A",
      descricao: null,
      ordem: Math.max(-1, ...atual.setores.map((setor) => setor.ordem)) + 1,
      ativo: true,
    };
    aplicar((docAtual) => ({ ...docAtual, setores: [...docAtual.setores, novo] }));
    setSetorAtivoId(novo.id);
    toast.success("Setor adicionado.");
  };

  const editarSetor = (id: string, patch: Partial<SetorSalao>) => {
    aplicar((atual) => {
      const setores = atual.setores.map((setor) =>
        setor.id === id ? { ...setor, ...patch } : setor,
      );
      const nomeNovo =
        patch.nome !== undefined ? setores.find((setor) => setor.id === id)?.nome ?? null : null;
      const mesas =
        nomeNovo !== null
          ? atual.mesas.map((mesa) =>
              mesa.setor_id === id ? { ...mesa, area: nomeNovo.trim() || null } : mesa,
            )
          : atual.mesas;
      return { ...atual, setores, mesas };
    });
  };

  const aplicarPublicacao = (patch: Partial<ConfigSalao>) => {
    aplicar((docAtual) => ({
      ...docAtual,
      config: { ...docAtual.config, ...patch },
    }));
  };

  const definirPublicacao = (patch: Partial<ConfigSalao>) => {
    const atual = docRef.current;
    if (!atual) return;
    if (patch.mapa_3d_ativo === true && atual.mesas.length === 0) {
      toast.error("Adicione mesas ou gere o layout inicial antes de publicar o mapa.");
      return;
    }
    if (patch.mapa_3d_ativo === true && colisoes.length > 0) {
      setConfirmarPublicacaoAlertas(true);
      return;
    }
    aplicarPublicacao(patch);
  };

  const confirmarPublicacaoComAlertas = () => {
    setConfirmarPublicacaoAlertas(false);
    aplicarPublicacao({ mapa_3d_ativo: true });
  };

  const centralizarCamera = () => {
    const atual = docRef.current;
    if (!atual) return;
    cameraSeq.current += 1;
    setCamera(
      cameraEditor(
        atual.mesas,
        atual.elementos,
        cameraSeq.current,
        viewportAspectRef.current || aspectoJanela(),
      ),
    );
  };

  const irParaVistaSuperior = () => {
    const atual = docRef.current;
    if (!atual) return;
    cameraSeq.current += 1;
    setCamera(
      cameraSuperior(
        atual.mesas,
        atual.elementos,
        cameraSeq.current,
        viewportAspectRef.current || aspectoJanela(),
      ),
    );
  };

  const alinharSelecionado = (eixo: "x" | "y" | "ambos") => {
    const atual = docRef.current;
    if (!atual || !selecao) return;
    const bounds = boundsDoDocumento(atual.mesas, atual.elementos);
    const novoX = eixo === "x" || eixo === "ambos" ? snapGrade(bounds.centroX) : undefined;
    const novoY = eixo === "y" || eixo === "ambos" ? snapGrade(bounds.centroY) : undefined;
    aplicar((docAtual) => {
      if (selecao.tipo === "mesa") {
        return {
          ...docAtual,
          mesas: docAtual.mesas.map((mesa) =>
            mesa.id === selecao.id
              ? {
                  ...mesa,
                  ...(novoX !== undefined ? { posicao_x: novoX } : {}),
                  ...(novoY !== undefined ? { posicao_y: novoY } : {}),
                }
              : mesa,
          ),
        };
      }
      return {
        ...docAtual,
        elementos: docAtual.elementos.map((elemento) =>
          elemento.id === selecao.id
            ? {
                ...elemento,
                ...(novoX !== undefined ? { posicao_x: novoX } : {}),
                ...(novoY !== undefined ? { posicao_y: novoY } : {}),
              }
            : elemento,
        ),
      };
    });
  };

  const abrirPreviewEspacado = () => {
    const atual = docRef.current;
    if (!atual || !podeEditar) return;
    const gerado = gerarLayoutDemonstrativoEspacado(atual);
    setPreviewEspacado(gerado);
  };

  const aplicarLayoutEspacado = () => {
    const atual = docRef.current;
    if (!atual || !podeEditar) return;
    const gerado = gerarLayoutDemonstrativoEspacado(atual);
    aplicar((docAtual) => ({
      ...docAtual,
      setores: gerado.setores,
      elementos: gerado.elementos,
      mesas: gerado.mesas,
      remocoes: {
        ...docAtual.remocoes,
        elementos: [
          ...new Set([...docAtual.remocoes.elementos, ...gerado.idsElementosRemovidos]),
        ],
      },
    }));
    setPreviewEspacado(null);
    setSelecao(null);
    setSetorAtivoId(
      gerado.setores.find((setor) => setor.ativo)?.id ?? gerado.setores[0]?.id ?? "",
    );
    cameraSeq.current += 1;
    setCamera(
      cameraEditor(
        gerado.mesas,
        gerado.elementos,
        cameraSeq.current,
        viewportAspectRef.current || aspectoJanela(),
      ),
    );
    window.setTimeout(() => {
      const atualRef = docRef.current;
      if (!atualRef) return;
      cameraSeq.current += 1;
      setCamera(
        cameraEditor(
          atualRef.mesas,
          atualRef.elementos,
          cameraSeq.current,
          viewportAspectRef.current || aspectoJanela(),
        ),
      );
    }, 420);
    toast.success(
      "Layout demonstrativo espaçado aplicado. Revise, desfaça se necessário e salve quando estiver pronto.",
    );
  };

  const mesasCena = useMemo<MesaCena[]>(
    () =>
      (doc?.mesas ?? []).map((mesa) => ({
        ...mesa,
        status: statusMesaEditor(mesa),
        ativo: mesa.ativa,
      })),
    [doc?.mesas],
  );

  const mesaSelecionada = useMemo(
    () =>
      selecao?.tipo === "mesa"
        ? (doc?.mesas.find((mesa) => mesa.id === selecao.id) ?? null)
        : null,
    [selecao, doc?.mesas],
  );
  const elementoSelecionado = useMemo(
    () =>
      selecao?.tipo === "elemento"
        ? (doc?.elementos.find((elemento) => elemento.id === selecao.id) ?? null)
        : null,
    [selecao, doc?.elementos],
  );

  const previewAlertas = useMemo(
    () =>
      previewEspacado
        ? detectarColisoes(
            { mesas: previewEspacado.mesas, elementos: previewEspacado.elementos },
            margemCirculacao,
          )
        : [],
    [previewEspacado, margemCirculacao],
  );
  const previewMesasCena = useMemo<MesaCena[]>(
    () =>
      (previewEspacado?.mesas ?? []).map((mesa) => ({
        ...mesa,
        status: statusMesaEditor(mesa),
        ativo: mesa.ativa,
      })),
    [previewEspacado],
  );

  const alvoExclusaoInfo = useMemo(() => {
    if (!alvoExclusao || !doc) return null;
    if (alvoExclusao.tipo === "mesa") {
      const mesa = doc.mesas.find((item) => item.id === alvoExclusao.id);
      return mesa ? { rotulo: `a mesa "${mesa.nome}"`, aviso: "Reservas e comandas existentes impedem a exclusão." } : null;
    }
    if (alvoExclusao.tipo === "elemento") {
      const elemento = doc.elementos.find((item) => item.id === alvoExclusao.id);
      return elemento
        ? { rotulo: `o elemento "${elemento.nome || rotuloTipoElemento(elemento.tipo)}"`, aviso: "O elemento será removido do salão." }
        : null;
    }
    const setor = doc.setores.find((item) => item.id === alvoExclusao.id);
    return setor
      ? { rotulo: `o setor "${setor.nome}"`, aviso: "Mesas e elementos deste setor ficarão sem setor." }
      : null;
  }, [alvoExclusao, doc]);

  if (consulta.isError && !doc) {
    return (
      <EstadoErro
        mensagem={
          consulta.error instanceof Error
            ? consulta.error.message
            : "Não foi possível carregar o salão."
        }
        aoTentarNovamente={() => void consulta.refetch()}
      />
    );
  }

  if (!doc) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)_300px]">
          <Skeleton className="h-[520px] rounded-2xl" />
          <Skeleton className="h-[520px] rounded-2xl" />
          <Skeleton className="h-[520px] rounded-2xl" />
        </div>
      </div>
    );
  }

  const statusInfo =
    statusSalvamento === "salvando"
      ? { texto: "Salvando…", classe: "text-gold", icone: <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> }
      : statusSalvamento === "salvo"
        ? { texto: "Alterações salvas", classe: "text-success", icone: <CloudCheck className="h-3.5 w-3.5" /> }
        : statusSalvamento === "erro"
          ? { texto: "Erro ao salvar", classe: "text-danger", icone: <CloudOff className="h-3.5 w-3.5" /> }
          : statusSalvamento === "conflito"
            ? { texto: "Conflito de versão", classe: "text-danger", icone: <TriangleAlert className="h-3.5 w-3.5" /> }
            : sujo
              ? { texto: "Alterações pendentes", classe: "text-muted-foreground", icone: <CloudOff className="h-3.5 w-3.5" /> }
              : { texto: "Tudo salvo", classe: "text-muted-foreground", icone: <CloudCheck className="h-3.5 w-3.5" /> };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Mapa de mesas</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Editor do salão 3D</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Monte o salão arrastando mesas e elementos. As alterações são salvas automaticamente e
            só aparecem para os clientes depois de publicadas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px]", statusInfo.classe)}>
            {statusInfo.icone} {statusInfo.texto}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={desfazer}
            disabled={!podeEditar || !passado.length}
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" /> Desfazer
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refazer}
            disabled={!podeEditar || !futuro.length}
            title="Refazer (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" /> Refazer
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void recarregarLayout()}
            carregando={recarregando}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Recarregar
          </Button>
          <div className="flex rounded-full border border-border bg-card p-0.5 text-[11px]">
            <button
              type="button"
              disabled={!suportaWebgl}
              onClick={() => setModoVisualizacao("3d")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition disabled:opacity-40",
                modoVisualizacao === "3d"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Box className="h-3 w-3" /> 3D
            </button>
            <button
              type="button"
              onClick={() => setModoVisualizacao("2d")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition",
                modoVisualizacao === "2d"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Grid3X3 className="h-3 w-3" /> Planta 2D
            </button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setModoAmpliado(true)}
            title="Ampliar área de edição"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ampliar editor</span>
          </Button>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px]",
              colisoes.length
                ? "border-danger/40 bg-danger/10 text-danger"
                : "border-success/30 bg-success/10 text-success",
            )}
          >
            <TriangleAlert className="h-3.5 w-3.5" />
            {colisoes.length
              ? `${colisoes.length} alerta${colisoes.length === 1 ? "" : "s"} de proximidade`
              : "Sem alertas de proximidade"}
          </span>
        </div>
      </div>

      {!podeEditar ? (
        <div className="flex items-start gap-2 rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-3 text-sm text-foreground/80">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
          Você está visualizando o salão em modo somente leitura. Apenas administradores e gerentes
          podem alterar a planta.
        </div>
      ) : null}

      {statusSalvamento === "conflito" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/35 bg-danger/[0.08] px-4 py-3 text-sm text-danger">
          <span className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {erroSalvamento ?? "O salão foi alterado por outro usuário."}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void recarregarLayout()}>
            <RefreshCw className="h-3.5 w-3.5" /> Recarregar layout
          </Button>
        </div>
      ) : null}

      {statusSalvamento === "erro" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/35 bg-danger/[0.08] px-4 py-3 text-sm text-danger">
          <span className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {erroSalvamento ?? "Não foi possível salvar as alterações."}
          </span>
          <div className="flex flex-wrap gap-2">
            {passado.length ? (
              <Button type="button" variant="outline" size="sm" onClick={desfazer}>
                <Undo2 className="h-3.5 w-3.5" /> Desfazer
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={() => void salvar()}>
              <RefreshCw className="h-3.5 w-3.5" /> Tentar novamente
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)_310px]">
        <aside className="space-y-4 rounded-2xl border border-border bg-card p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Adicionar mesa
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {FORMATOS_MESA.map((formato) => {
                const Icone = ICONE_FORMATO[formato.valor];
                return (
                  <button
                    key={formato.valor}
                    type="button"
                    disabled={!podeEditar}
                    onClick={() => adicionarMesa(formato.valor)}
                    className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background/40 px-2 py-2 text-center text-[11px] leading-tight text-foreground/85 transition hover:border-primary/50 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icone className="h-4 w-4 text-gold" />
                    {formato.rotulo.replace("Mesa ", "")}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Adicionar elemento
            </p>
            <div className="mt-2 space-y-3">
              {(["Mobiliário", "Estrutura", "Decoração"] as const).map((grupo) => (
                <div key={grupo}>
                  <p className="mb-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground/70">
                    {grupo}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TIPOS_ELEMENTO.filter((tipo) => tipo.grupo === grupo).map((tipo) => {
                      const Icone = ICONE_ELEMENTO[tipo.valor];
                      return (
                        <button
                          key={tipo.valor}
                          type="button"
                          disabled={!podeEditar}
                          onClick={() => adicionarElemento(tipo.valor)}
                          className="flex items-center gap-1.5 rounded-lg border border-border bg-background/40 px-2 py-2 text-left text-[11px] leading-tight text-foreground/85 transition hover:border-primary/50 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Icone className="h-3.5 w-3.5 shrink-0 text-gold" />
                          <span className="truncate">{tipo.rotulo}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Setor de destino
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {doc.setores.map((setor) => (
                <button
                  key={setor.id}
                  type="button"
                  onClick={() => setSetorAtivoId(setor.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition",
                    setorAtivoId === setor.id
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: setor.cor }} />
                  {setor.nome}
                </button>
              ))}
              {!doc.setores.length ? (
                <span className="text-[11px] text-muted-foreground">
                  Crie um setor no painel ao lado.
                </span>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background/35 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Margem de circulação
              </p>
              <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold tabular-nums text-gold">
                {margemCirculacao.toFixed(2)} m
              </span>
            </div>
            <input
              type="range"
              min={MARGEM_CIRCULACAO_MIN}
              max={MARGEM_CIRCULACAO_MAX}
              step={0.05}
              value={margemCirculacao}
              onChange={(evento) =>
                setMargemCirculacao(
                  limitar(Number(evento.target.value), MARGEM_CIRCULACAO_MIN, MARGEM_CIRCULACAO_MAX),
                )
              }
              className="mt-2 h-2 w-full accent-[#B18A4A]"
              aria-label="Margem de circulação para alertas"
            />
            <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
              Referência de alerta para proximidade entre mesas e mobiliário. Não é uma norma
              arquitetônica oficial; ajuste conforme a planta real do restaurante.
            </p>
          </div>
        </aside>

        <section
          className={cn(
            "min-w-0",
            modoAmpliado && "fixed inset-0 z-[100] flex flex-col bg-background p-3",
          )}
        >
          {modoAmpliado ? (
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModoAmpliado(false)}
              >
                <Minimize2 className="h-3.5 w-3.5" /> Sair do modo ampliado
              </Button>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px]",
                  statusInfo.classe,
                )}
              >
                {statusInfo.icone} {statusInfo.texto}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={desfazer}
                disabled={!podeEditar || !passado.length}
              >
                <Undo2 className="h-3.5 w-3.5" /> Desfazer
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={refazer}
                disabled={!podeEditar || !futuro.length}
              >
                <Redo2 className="h-3.5 w-3.5" /> Refazer
              </Button>
              <div className="flex rounded-full border border-border bg-card p-0.5 text-[11px]">
                <button
                  type="button"
                  disabled={!suportaWebgl}
                  onClick={() => setModoVisualizacao("3d")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition disabled:opacity-40",
                    modoVisualizacao === "3d"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Box className="h-3 w-3" /> 3D
                </button>
                <button
                  type="button"
                  onClick={() => setModoVisualizacao("2d")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition",
                    modoVisualizacao === "2d"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Grid3X3 className="h-3 w-3" /> 2D
                </button>
              </div>
              {modoVisualizacao === "3d" && suportaWebgl ? (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={irParaVistaSuperior}>
                    <Eye className="h-3.5 w-3.5" /> Vista superior
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={centralizarCamera}>
                    <Maximize2 className="h-3.5 w-3.5" /> Centralizar
                  </Button>
                </>
              ) : null}
              {selecao && podeEditar ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => alinharSelecionado("x")}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background/40 px-2.5 py-1.5 text-[10px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
                  >
                    <Move className="h-3 w-3" /> Alinhar X
                  </button>
                  <button
                    type="button"
                    onClick={() => alinharSelecionado("y")}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background/40 px-2.5 py-1.5 text-[10px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
                  >
                    <Move className="h-3 w-3" /> Alinhar Y
                  </button>
                  <button
                    type="button"
                    onClick={() => alinharSelecionado("ambos")}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background/40 px-2.5 py-1.5 text-[10px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
                  >
                    <Move className="h-3 w-3" /> Centro
                  </button>
                </div>
              ) : null}
              <span
                className={cn(
                  "ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px]",
                  colisoes.length
                    ? "border-danger/40 bg-danger/10 text-danger"
                    : "border-success/30 bg-success/10 text-success",
                )}
              >
                <TriangleAlert className="h-3.5 w-3.5" />
                {colisoes.length
                  ? `${colisoes.length} alerta${colisoes.length === 1 ? "" : "s"}`
                  : "Sem alertas"}
              </span>
            </div>
          ) : null}
          <div
            key="painel-editor"
            className={cn(
              "relative flex flex-col overflow-hidden rounded-2xl border border-border bg-[#131210]",
              modoAmpliado && "min-h-0 flex-1",
            )}
          >
            <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-white/10 bg-black/55 px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] text-white/70 backdrop-blur">
              {modoVisualizacao === "3d"
                ? "Arraste para posicionar · clique para selecionar · arraste o fundo para girar"
                : "Arraste mesas e elementos na planta · clique para selecionar"}
            </div>
            {!modoAmpliado && modoVisualizacao === "3d" && suportaWebgl ? (
              <div className="absolute right-3 top-3 z-10 flex gap-1.5">
                <button
                  type="button"
                  onClick={irParaVistaSuperior}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/55 text-white/75 backdrop-blur transition hover:text-white"
                  title="Vista superior"
                  aria-label="Vista superior"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={centralizarCamera}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/55 text-white/75 backdrop-blur transition hover:text-white"
                  title="Centralizar câmera"
                  aria-label="Centralizar câmera"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
            <div
              ref={viewportRef}
              key="viewport"
              className={cn(
                "w-full",
                modoAmpliado ? "min-h-0 flex-1" : "h-[420px] sm:h-[540px] xl:h-[660px]",
              )}
            >
              {modoVisualizacao === "3d" && suportaWebgl ? (
                <Suspense
                  fallback={
                    <div className="grid h-full place-items-center text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <LoaderCircle className="h-4 w-4 animate-spin" /> Carregando editor 3D...
                      </span>
                    </div>
                  }
                >
                  <SalaoCanvas
                    modo="editor"
                    setores={doc.setores}
                    mesas={mesasCena}
                    elementos={doc.elementos}
                    camera={camera}
                    selecionado={selecao}
                    idsAlerta={alertaIds}
                    onSelecionarMesa={podeEditar ? selecionarMesa : undefined}
                    onSelecionarElemento={podeEditar ? selecionarElemento : undefined}
                    onLimparSelecao={limparSelecao}
                    onMoverItem={podeEditar ? moverItem : undefined}
                    onFimArrasto={fimArrasto}
                  />
                </Suspense>
              ) : (
                <div className="h-full w-full bg-[#17150f] p-2">
                  <SalaoPlanta2D
                    modo="editor"
                    setores={doc.setores}
                    mesas={mesasCena}
                    elementos={doc.elementos}
                    selecionado={selecao}
                    idsAlerta={alertaIds}
                    setorDestaque={setorAtivoId}
                    onSelecionarMesa={podeEditar ? selecionarMesa : undefined}
                    onSelecionarElemento={podeEditar ? selecionarElemento : undefined}
                    onSelecionarSetor={(id) => {
                      setSetorAtivoId(id);
                      setSelecao(null);
                    }}
                    onMoverItem={podeEditar ? moverItem : undefined}
                    onFimArrasto={fimArrasto}
                    onLimparSelecao={limparSelecao}
                  />
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/80 bg-card/60 px-4 py-2.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success" /> {doc.mesas.filter((mesa) => mesa.ativa).length} mesas ativas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary" /> {doc.elementos.length} elementos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-gold" /> {doc.setores.length} setores
              </span>
              {!suportaWebgl ? (
                <span className="ml-auto text-[10px] text-gold/80">
                  WebGL indisponível: usando planta 2D
                </span>
              ) : null}
            </div>
          </div>
          {!modoAmpliado && colisoes.length > 0 ? (
            <div className="mt-2 rounded-xl border border-danger/30 bg-danger/[0.06] p-3 text-xs text-danger">
              <p className="flex items-center gap-1.5 font-medium">
                <TriangleAlert className="h-3.5 w-3.5" />
                Alertas de proximidade (margem de referência {margemCirculacao.toFixed(2)} m)
              </p>
              <ul className="mt-1.5 space-y-1 pl-5 leading-relaxed">
                {colisoes.slice(0, 6).map((alerta) => (
                  <li key={alerta.chave} className="list-disc">
                    {alerta.mensagem}
                  </li>
                ))}
              </ul>
              {colisoes.length > 6 ? (
                <p className="mt-1 pl-5 text-[10px] opacity-80">
                  + {colisoes.length - 6} outro(s) alerta(s).
                </p>
              ) : null}
            </div>
          ) : null}
          {!modoAmpliado && colisoes.length === 0 ? (
            <p className="mt-2 flex items-center gap-2 text-[11px] text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Sem alertas de proximidade com a margem de referência de{" "}
              {margemCirculacao.toFixed(2)} m.
            </p>
          ) : null}
          <p className="mt-2 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
            Atalhos: Ctrl+Z desfaz, Ctrl+Shift+Z refaz. As cadeiras são posicionadas automaticamente
            ao redor das mesas conforme o formato e a capacidade.
          </p>
        </section>

        <aside className="min-w-0">
          {mesaSelecionada ? (
            <PainelMesa
              mesa={mesaSelecionada}
              setores={doc.setores}
              podeEditar={podeEditar}
              onEditar={(patch) => editarMesa(mesaSelecionada.id, patch)}
              onAlinhar={alinharSelecionado}
              onDuplicar={duplicarSelecionado}
              onExcluir={() => setAlvoExclusao({ tipo: "mesa", id: mesaSelecionada.id })}
            />
          ) : elementoSelecionado ? (
            <PainelElemento
              elemento={elementoSelecionado}
              setores={doc.setores}
              podeEditar={podeEditar}
              onEditar={(patch) => editarElemento(elementoSelecionado.id, patch)}
              onAlinhar={alinharSelecionado}
              onDuplicar={duplicarSelecionado}
              onExcluir={() =>
                setAlvoExclusao({ tipo: "elemento", id: elementoSelecionado.id })
              }
            />
          ) : (
            <PainelSalao
              doc={doc}
              podeEditar={podeEditar}
              onPublicacao={definirPublicacao}
              onAdicionarSetor={adicionarSetor}
              onEditarSetor={editarSetor}
              onExcluirSetor={(id) => setAlvoExclusao({ tipo: "setor", id })}
              onAbrirLayoutInicial={() => setModalLayout(true)}
              onAbrirPreviewEspacado={abrirPreviewEspacado}
            />
          )}
        </aside>
      </div>

      <Modal
        aberto={Boolean(alvoExclusao)}
        aoFechar={() => setAlvoExclusao(null)}
        titulo="Excluir do salão"
        largura="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-foreground/80">
            Tem certeza que deseja excluir {alvoExclusaoInfo?.rotulo ?? "este item"}?
          </p>
          <p className="rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2 text-xs text-muted-foreground">
            {alvoExclusaoInfo?.aviso} A alteração é salva automaticamente e pode ser desfeita com
            Ctrl+Z antes de salvar.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAlvoExclusao(null)}>
              Cancelar
            </Button>
            <Button type="button" variant="danger" onClick={confirmarExclusao}>
              <Trash2 className="h-4 w-4" /> Excluir
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        aberto={modalLayout}
        aoFechar={() => {
          if (!gerandoLayout) setModalLayout(false);
        }}
        titulo="Gerar layout inicial"
        largura="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-sm text-foreground/80">
            Será criada uma planta demonstrativa e editável com setores, mesas, cadeiras, paredes,
            bar, palco, sofás e plantas decorativas.
          </p>
          <ul className="space-y-2 rounded-xl border border-border bg-background/40 p-3 text-xs text-muted-foreground">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
              Nenhuma reserva fictícia será criada.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
              Os turnos e bloqueios existentes não serão alterados.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
              O mapa ficará marcado como demonstrativo e não será publicado automaticamente.
            </li>
          </ul>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setModalLayout(false)}
              disabled={gerandoLayout}
            >
              Cancelar
            </Button>
            <Button type="button" carregando={gerandoLayout} onClick={() => void gerarLayoutInicial()}>
              <Sparkles className="h-4 w-4" /> Gerar layout editável
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        aberto={Boolean(previewEspacado)}
        aoFechar={() => setPreviewEspacado(null)}
        titulo="Aplicar layout demonstrativo espaçado"
        largura="max-w-2xl"
      >
        {previewEspacado ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-foreground/80">
              Nova planta demonstrativa de <strong>24 m × 14 m</strong> com corredores mais amplos,
              cadeiras com espaço livre e melhor separação entre setores. Nomes, formatos e
              capacidades das 11 mesas demonstrativas são preservados.
            </p>
            <div className="h-[280px] overflow-hidden rounded-xl border border-border bg-[#17150f] p-2">
              <SalaoPlanta2D
                modo="cliente"
                setores={previewEspacado.setores}
                mesas={previewMesasCena}
                elementos={previewEspacado.elementos}
                selecionado={null}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl border border-border bg-background/40 px-3 py-2">
                <p className="text-xl font-semibold tabular-nums">
                  {previewEspacado.mesas.length}
                </p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  Mesas
                </p>
              </div>
              <div className="rounded-xl border border-border bg-background/40 px-3 py-2">
                <p className="text-xl font-semibold tabular-nums">
                  {previewEspacado.elementos.length}
                </p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  Elementos
                </p>
              </div>
              <div
                className={cn(
                  "rounded-xl border px-3 py-2",
                  previewAlertas.length
                    ? "border-danger/35 bg-danger/[0.07] text-danger"
                    : "border-success/30 bg-success/[0.07] text-success",
                )}
              >
                <p className="text-xl font-semibold tabular-nums">{previewAlertas.length}</p>
                <p className="text-[10px] uppercase tracking-[0.1em]">Alertas</p>
              </div>
            </div>
            <p className="rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Os elementos atuais serão substituídos pela nova planta demonstrativa e as mesas serão
              reposicionadas preservando seus identificadores. Nenhuma reserva é alterada. A ação
              pode ser desfeita com Ctrl+Z antes ou depois de salvar.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setPreviewEspacado(null)}>
                Cancelar
              </Button>
              <Button type="button" onClick={aplicarLayoutEspacado}>
                <Sparkles className="h-4 w-4" /> Aplicar layout espaçado
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        aberto={confirmarPublicacaoAlertas}
        aoFechar={() => setConfirmarPublicacaoAlertas(false)}
        titulo="Publicar com alertas de proximidade"
        largura="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-foreground/80">
            Existem <strong>{colisoes.length}</strong> alerta(s) de proximidade com a margem de
            referência de {margemCirculacao.toFixed(2)} m. Os clientes verão o salão como está.
          </p>
          <ul className="space-y-1.5 rounded-xl border border-danger/25 bg-danger/[0.06] p-3 text-xs text-danger">
            {colisoes.slice(0, 5).map((alerta) => (
              <li key={alerta.chave}>• {alerta.mensagem}</li>
            ))}
            {colisoes.length > 5 ? <li>• + {colisoes.length - 5} outro(s) alerta(s).</li> : null}
          </ul>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmarPublicacaoAlertas(false)}
            >
              Cancelar
            </Button>
            <Button type="button" variant="danger" onClick={confirmarPublicacaoComAlertas}>
              Publicar mesmo assim
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function PainelSalao({
  doc,
  podeEditar,
  onPublicacao,
  onAdicionarSetor,
  onEditarSetor,
  onExcluirSetor,
  onAbrirLayoutInicial,
  onAbrirPreviewEspacado,
}: {
  doc: DocEditor;
  podeEditar: boolean;
  onPublicacao: (patch: Partial<ConfigSalao>) => void;
  onAdicionarSetor: () => void;
  onEditarSetor: (id: string, patch: Partial<SetorSalao>) => void;
  onExcluirSetor: (id: string) => void;
  onAbrirLayoutInicial: () => void;
  onAbrirPreviewEspacado: () => void;
}) {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <p className="eyebrow">Publicação</p>
        <h2 className="mt-1 text-2xl">Mapa no site</h2>
        <div className="mt-3 space-y-3">
          <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/35 p-3">
            <div>
              <p className="text-sm font-medium">Disponibilizar mapa 3D</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Exibe o salão na página de reservas com a disponibilidade real das mesas.
              </p>
            </div>
            <Switch
              checked={doc.config.mapa_3d_ativo}
              disabled={!podeEditar}
              onChange={(valor) => onPublicacao({ mapa_3d_ativo: valor })}
              label="Disponibilizar mapa 3D no site"
            />
          </div>
          <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/35 p-3">
            <div>
              <p className="text-sm font-medium">Layout demonstrativo</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Mantenha marcado enquanto o layout não representar fielmente o salão físico. O
                cliente verá o aviso de layout demonstrativo.
              </p>
            </div>
            <Switch
              checked={doc.config.mapa_3d_layout_demonstrativo}
              disabled={!podeEditar}
              onChange={(valor) => onPublicacao({ mapa_3d_layout_demonstrativo: valor })}
              label="Layout demonstrativo"
            />
          </div>
        </div>
        {doc.mesas.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-primary/40 bg-primary/[0.05] p-3">
            <p className="text-sm font-medium">Nenhuma mesa cadastrada</p>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              Gere uma planta demonstrativa editável para começar. Você poderá ajustar tudo antes de
              publicar.
            </p>
            {podeEditar ? (
              <Button type="button" size="sm" className="mt-3" onClick={onAbrirLayoutInicial}>
                <Sparkles className="h-3.5 w-3.5" /> Gerar layout inicial
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-border bg-background/30 px-2 py-2">
            <p className="text-xl font-semibold tabular-nums">{doc.mesas.length}</p>
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Mesas</p>
          </div>
          <div className="rounded-lg border border-border bg-background/30 px-2 py-2">
            <p className="text-xl font-semibold tabular-nums">{doc.elementos.length}</p>
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Elementos</p>
          </div>
          <div className="rounded-lg border border-border bg-background/30 px-2 py-2">
            <p className="text-xl font-semibold tabular-nums">{doc.setores.length}</p>
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Setores</p>
          </div>
        </div>
      </section>

      {doc.config.mapa_3d_layout_demonstrativo && doc.mesas.length > 0 ? (
        <section className="rounded-2xl border border-border bg-card p-4">
          <p className="eyebrow">Distribuição</p>
          <h2 className="mt-1 text-2xl">Layout mais espaçado</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Gere uma prévia de uma planta demonstrativa com corredores amplos e mesas melhor
            distribuídas. Você verá a prévia antes de aplicar, poderá desfazer e nada é publicado
            automaticamente.
          </p>
          {podeEditar ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={onAbrirPreviewEspacado}
            >
              <Move className="h-3.5 w-3.5" /> Prévia do layout espaçado
            </Button>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Organização</p>
            <h2 className="mt-1 text-2xl">Setores</h2>
          </div>
          {podeEditar ? (
            <Button type="button" variant="outline" size="sm" onClick={onAdicionarSetor}>
              <Plus className="h-3.5 w-3.5" /> Novo
            </Button>
          ) : null}
        </div>
        <div className="mt-3 space-y-3">
          {doc.setores
            .slice()
            .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"))
            .map((setor) => (
              <div key={setor.id} className="rounded-xl border border-border bg-background/35 p-3">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                    style={{ backgroundColor: setor.cor }}
                  />
                  <input
                    value={setor.nome}
                    disabled={!podeEditar}
                    onChange={(event) => onEditarSetor(setor.id, { nome: event.target.value })}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-card px-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60"
                    aria-label={`Nome do setor ${setor.nome}`}
                  />
                  {podeEditar ? (
                    <button
                      type="button"
                      onClick={() => onExcluirSetor(setor.id)}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-danger/10 hover:text-danger"
                      title="Excluir setor"
                      aria-label={`Excluir setor ${setor.nome}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {CORES_SALAO.map((cor) => (
                      <button
                        key={cor}
                        type="button"
                        disabled={!podeEditar}
                        onClick={() => onEditarSetor(setor.id, { cor })}
                        className={cn(
                          "h-5 w-5 rounded-full border transition disabled:opacity-50",
                          setor.cor.toLowerCase() === cor.toLowerCase()
                            ? "border-white ring-2 ring-primary/50"
                            : "border-white/20 hover:scale-110",
                        )}
                        style={{ backgroundColor: cor }}
                        aria-label={`Usar cor ${cor} no setor ${setor.nome}`}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    Ativo
                    <Switch
                      checked={setor.ativo}
                      disabled={!podeEditar}
                      onChange={(valor) => onEditarSetor(setor.id, { ativo: valor })}
                      label={`Setor ${setor.nome} ativo`}
                    />
                  </label>
                </div>
              </div>
            ))}
          {!doc.setores.length ? (
            <p className="text-xs text-muted-foreground">
              Nenhum setor cadastrado. Crie setores como Salão Principal, Varanda e VIP.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function BotoesRotacao({
  rotacao,
  disabled,
  onChange,
}: {
  rotacao: number;
  disabled: boolean;
  onChange: (valor: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={360}
          step={5}
          value={Math.round(rotacao)}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-2 flex-1 accent-[#B18A4A] disabled:opacity-50"
          aria-label="Rotação em graus"
        />
        <input
          type="number"
          min={0}
          max={360}
          step={1}
          value={Math.round(rotacao)}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value) || 0)}
          className="h-8 w-16 rounded-lg border border-border bg-card px-2 text-xs focus:border-primary focus:outline-none disabled:opacity-60"
          aria-label="Rotação em graus"
        />
        <span className="text-xs text-muted-foreground">°</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[-90, -15, 15, 90].map((delta) => (
          <button
            key={delta}
            type="button"
            disabled={disabled}
            onClick={() => onChange(normalizarRotacao(rotacao + delta))}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background/40 px-2 py-1 text-[10px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> {delta > 0 ? `+${delta}°` : `${delta}°`}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(90)}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background/40 px-2 py-1 text-[10px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-50"
          title="Girar 90°"
        >
          <RotateCw className="h-3 w-3" /> 90°
        </button>
      </div>
    </div>
  );
}

function BotoesAlinhamento({
  disabled,
  onAlinhar,
}: {
  disabled: boolean;
  onAlinhar: (eixo: "x" | "y" | "ambos") => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {([
        ["x", "Centralizar X"],
        ["y", "Centralizar Y"],
        ["ambos", "Centralizar no salão"],
      ] as const).map(([eixo, rotulo]) => (
        <button
          key={eixo}
          type="button"
          disabled={disabled}
          onClick={() => onAlinhar(eixo)}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background/40 px-2 py-1 text-[10px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-50"
        >
          <Move className="h-3 w-3" /> {rotulo}
        </button>
      ))}
    </div>
  );
}

function CampoNumerico({
  label,
  valor,
  onChange,
  disabled,
  min,
  max,
  step = 0.25,
  sufixo,
}: {
  label: string;
  valor: number;
  onChange: (valor: number) => void;
  disabled: boolean;
  min: number;
  max: number;
  step?: number;
  sufixo?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="block text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
        {label}
        {sufixo ? ` (${sufixo})` : ""}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(valor) ? Number(valor.toFixed(2)) : 0}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60"
      />
    </label>
  );
}

function PainelMesa({
  mesa,
  setores,
  podeEditar,
  onEditar,
  onAlinhar,
  onDuplicar,
  onExcluir,
}: {
  mesa: Mesa;
  setores: SetorSalao[];
  podeEditar: boolean;
  onEditar: (patch: Partial<Mesa>) => void;
  onAlinhar: (eixo: "x" | "y" | "ambos") => void;
  onDuplicar: () => void;
  onExcluir: () => void;
}) {
  const Icone = ICONE_FORMATO[mesa.formato];
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow">Mesa selecionada</p>
          <h2 className="mt-1 flex items-center gap-2 truncate text-2xl">
            <Icone className="h-5 w-5 shrink-0 text-gold" /> {mesa.nome || "Sem nome"}
          </h2>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.1em]",
            mesa.ativa
              ? "border-success/30 bg-success/10 text-success"
              : "border-border bg-background/50 text-muted-foreground",
          )}
        >
          {mesa.ativa ? (mesa.bloqueada ? "Bloqueada" : "Ativa") : "Inativa"}
        </span>
      </div>

      <div className="space-y-2.5">
        <Input
          label="Identificação"
          value={mesa.nome}
          disabled={!podeEditar}
          onChange={(event) => onEditar({ nome: event.target.value })}
        />
        <div className="grid grid-cols-2 gap-2">
          <Select
            label="Formato"
            value={mesa.formato}
            disabled={!podeEditar}
            onChange={(event) => onEditar({ formato: event.target.value as FormatoMesa })}
          >
            {FORMATOS_MESA.map((formato) => (
              <option key={formato.valor} value={formato.valor}>
                {formato.rotulo}
              </option>
            ))}
          </Select>
          <Select
            label="Setor"
            value={mesa.setor_id ?? ""}
            disabled={!podeEditar}
            onChange={(event) => onEditar({ setor_id: event.target.value || null })}
          >
            <option value="">Sem setor</option>
            {setores.map((setor) => (
              <option key={setor.id} value={setor.id}>
                {setor.nome}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <CampoNumerico
            label="Capacidade máx."
            valor={mesa.capacidade}
            min={1}
            max={50}
            step={1}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ capacidade: valor })}
          />
          <CampoNumerico
            label="Capacidade mín."
            valor={mesa.capacidade_min}
            min={1}
            max={mesa.capacidade}
            step={1}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ capacidade_min: valor })}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <CampoNumerico
            label="Posição X"
            valor={mesa.posicao_x}
            min={-100}
            max={100}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ posicao_x: valor })}
            sufixo="m"
          />
          <CampoNumerico
            label="Posição Y"
            valor={mesa.posicao_y}
            min={-100}
            max={100}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ posicao_y: valor })}
            sufixo="m"
          />
        </div>
        <BotoesAlinhamento disabled={!podeEditar} onAlinhar={onAlinhar} />
        <div>
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            Rotação
          </p>
          <BotoesRotacao
            rotacao={mesa.rotacao}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ rotacao: valor })}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <CampoNumerico
            label="Largura"
            valor={mesa.largura}
            min={0.1}
            max={50}
            step={0.05}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ largura: valor })}
            sufixo="m"
          />
          <CampoNumerico
            label="Profund."
            valor={mesa.profundidade}
            min={0.1}
            max={50}
            step={0.05}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ profundidade: valor })}
            sufixo="m"
          />
          <CampoNumerico
            label="Altura"
            valor={mesa.altura}
            min={0.1}
            max={20}
            step={0.01}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ altura: valor })}
            sufixo="m"
          />
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/35 px-3 py-2 text-xs">
          Mesa ativa no salão
          <Switch
            checked={mesa.ativa}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ ativa: valor })}
            label={`Mesa ${mesa.nome} ativa`}
          />
        </label>
        <Textarea
          label="Observações (opcional)"
          value={mesa.observacoes ?? ""}
          disabled={!podeEditar}
          onChange={(event) => onEditar({ observacoes: event.target.value || null })}
          rows={2}
          maxLength={500}
          placeholder="Ex.: próxima à janela, preferida para casais..."
        />
        <p className="rounded-lg bg-secondary/35 px-2.5 py-2 text-[10px] leading-snug text-muted-foreground">
          As cadeiras acompanham automaticamente o formato e a capacidade da mesa.
        </p>
      </div>

      {podeEditar ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onDuplicar}>
            <Copy className="h-3.5 w-3.5" /> Duplicar
          </Button>
          <Button type="button" variant="ghost" size="sm" className="text-danger hover:bg-danger/10" onClick={onExcluir}>
            <Trash2 className="h-3.5 w-3.5" /> Excluir
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function PainelElemento({
  elemento,
  setores,
  podeEditar,
  onEditar,
  onAlinhar,
  onDuplicar,
  onExcluir,
}: {
  elemento: ElementoSalao;
  setores: SetorSalao[];
  podeEditar: boolean;
  onEditar: (patch: Partial<ElementoSalao>) => void;
  onAlinhar: (eixo: "x" | "y" | "ambos") => void;
  onDuplicar: () => void;
  onExcluir: () => void;
}) {
  const Icone = ICONE_ELEMENTO[elemento.tipo];
  const rotulo = rotuloTipoElemento(elemento.tipo);
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow">Elemento selecionado</p>
          <h2 className="mt-1 flex items-center gap-2 truncate text-2xl">
            <Icone className="h-5 w-5 shrink-0 text-gold" /> {elemento.nome || rotulo}
          </h2>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-background/50 px-2 py-1 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
          {rotulo}
        </span>
      </div>
      <div className="space-y-2.5">
        <Select
          label="Tipo de elemento"
          value={elemento.tipo}
          disabled={!podeEditar}
          onChange={(event) => onEditar({ tipo: event.target.value as TipoElementoSalao })}
        >
          {TIPOS_ELEMENTO.map((tipo) => (
            <option key={tipo.valor} value={tipo.valor}>
              {tipo.rotulo}
            </option>
          ))}
        </Select>
        <Input
          label="Nome"
          value={elemento.nome ?? ""}
          disabled={!podeEditar}
          onChange={(event) => onEditar({ nome: event.target.value || null })}
          placeholder={rotulo}
        />
        <Select
          label="Setor"
          value={elemento.setor_id ?? ""}
          disabled={!podeEditar}
          onChange={(event) => onEditar({ setor_id: event.target.value || null })}
        >
          <option value="">Sem setor</option>
          {setores.map((setor) => (
            <option key={setor.id} value={setor.id}>
              {setor.nome}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <CampoNumerico
            label="Posição X"
            valor={elemento.posicao_x}
            min={-100}
            max={100}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ posicao_x: valor })}
            sufixo="m"
          />
          <CampoNumerico
            label="Posição Y"
            valor={elemento.posicao_y}
            min={-100}
            max={100}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ posicao_y: valor })}
            sufixo="m"
          />
        </div>
        <BotoesAlinhamento disabled={!podeEditar} onAlinhar={onAlinhar} />
        <div>
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            Rotação
          </p>
          <BotoesRotacao
            rotacao={elemento.rotacao}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ rotacao: valor })}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <CampoNumerico
            label="Largura"
            valor={elemento.largura}
            min={0.05}
            max={100}
            step={0.05}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ largura: valor })}
            sufixo="m"
          />
          <CampoNumerico
            label="Profund."
            valor={elemento.profundidade}
            min={0.05}
            max={100}
            step={0.05}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ profundidade: valor })}
            sufixo="m"
          />
          <CampoNumerico
            label="Altura"
            valor={elemento.altura}
            min={0.05}
            max={100}
            step={0.05}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ altura: valor })}
            sufixo="m"
          />
        </div>
        <div>
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            Cor personalizada (opcional)
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!podeEditar}
              onClick={() => onEditar({ cor: null })}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[10px] transition disabled:opacity-50",
                !elemento.cor
                  ? "border-primary bg-primary/15 text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              Padrão
            </button>
            {CORES_SALAO.map((cor) => (
              <button
                key={cor}
                type="button"
                disabled={!podeEditar}
                onClick={() => onEditar({ cor })}
                className={cn(
                  "h-5 w-5 rounded-full border transition disabled:opacity-50",
                  elemento.cor?.toLowerCase() === cor.toLowerCase()
                    ? "border-white ring-2 ring-primary/50"
                    : "border-white/20 hover:scale-110",
                )}
                style={{ backgroundColor: cor }}
                aria-label={`Usar cor ${cor}`}
              />
            ))}
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/35 px-3 py-2 text-xs">
          Elemento visível
          <Switch
            checked={elemento.ativo}
            disabled={!podeEditar}
            onChange={(valor) => onEditar({ ativo: valor })}
            label={`Elemento ${elemento.nome ?? rotulo} ativo`}
          />
        </label>
      </div>
      {podeEditar ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onDuplicar}>
            <Copy className="h-3.5 w-3.5" /> Duplicar
          </Button>
          <Button type="button" variant="ghost" size="sm" className="text-danger hover:bg-danger/10" onClick={onExcluir}>
            <Trash2 className="h-3.5 w-3.5" /> Excluir
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export default SalaoEditor;
