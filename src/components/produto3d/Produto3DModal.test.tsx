import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { produtoFixture } from "@/test/fixtures";
import { Produto3DModal } from "./Produto3DModal";

const simulacao = vi.hoisted(() => ({
  estado: {
    carregando: false,
    progresso: 100,
    carregado: true,
    erro: null as string | null,
    arSuportado: true,
    escalaNormalizada: true,
    arStatus: null as string | null,
  },
  props: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/device", async (original) => ({
  ...(await original<typeof import("@/lib/device")>()),
  detectaWebGL: () => true,
}));

vi.mock("./ModelViewer", async () => {
  const { useEffect } = await import("react");
  return {
    ESTADO_VIEWER_3D_INICIAL: {
      carregando: true,
      progresso: 0,
      carregado: false,
      erro: null,
      arSuportado: false,
      escalaNormalizada: false,
      arStatus: null,
    },
    ModelViewer3D: (props: Record<string, unknown> & { onEstado?: (e: typeof simulacao.estado) => void }) => {
      simulacao.props = props;
      useEffect(() => {
        props.onEstado?.(simulacao.estado);
      }, [props]);
      return (
        <div
          data-testid="viewer-mock"
          data-habilitar-ar={String(Boolean(props.habilitarAr))}
          data-dimensoes={JSON.stringify(props.dimensoesReais ?? null)}
        />
      );
    },
  };
});

const produto3d = produtoFixture({
  id: "p3d",
  nome: "Hambúrguer 12 cm",
  preco: 39.9,
  imagem_url: "https://exemplo.com/burger.webp",
  modelo_3d_glb_url: "https://exemplo.com/burger.glb",
  modelo_3d_ativo: true,
  largura_real_cm: 12,
  altura_real_cm: 8,
  profundidade_real_cm: 12,
  escala_3d: 1,
});

describe("Produto3DModal", () => {
  beforeEach(() => {
    simulacao.estado = {
      carregando: false,
      progresso: 100,
      carregado: true,
      erro: null,
      arSuportado: true,
      escalaNormalizada: true,
      arStatus: null,
    };
    simulacao.props = null;
  });

  it("exibe o selo 1:1 somente após a escala ser normalizada com as dimensões reais", async () => {
    const { unmount } = render(
      <Produto3DModal produto={produto3d} aberto aoFechar={() => undefined} />,
    );
    const viewer = await screen.findByTestId("viewer-mock");
    expect(viewer).toHaveAttribute("data-habilitar-ar", "true");
    expect(viewer).toHaveAttribute("data-dimensoes", JSON.stringify({ largura: 12, altura: 8, profundidade: 12 }));
    await waitFor(() =>
      expect(screen.getByText(/Escala 1:1 · medidas reais/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Escala do modelo é normalizada|A escala do modelo é normalizada/)).toBeInTheDocument();
    unmount();
  });

  it("não exibe selo 1:1 quando o modelo ainda não validou a escala", async () => {
    simulacao.estado = { ...simulacao.estado, escalaNormalizada: false };
    render(<Produto3DModal produto={produto3d} aberto aoFechar={() => undefined} />);
    await screen.findByTestId("viewer-mock");
    await waitFor(() => expect(screen.getByText("Escala não validada")).toBeInTheDocument());
    expect(screen.queryByText(/Escala 1:1/)).not.toBeInTheDocument();
  });

  it("bloqueia o AR quando as dimensões reais estão incompletas", async () => {
    render(
      <Produto3DModal
        produto={{ ...produto3d, altura_real_cm: null }}
        aberto
        aoFechar={() => undefined}
      />,
    );
    const viewer = await screen.findByTestId("viewer-mock");
    expect(viewer).toHaveAttribute("data-habilitar-ar", "false");
    expect(screen.getByText(/Dimensões não cadastradas · escala ilustrativa/)).toBeInTheDocument();
    expect(screen.getByText(/AR em tamanho real está bloqueado/)).toBeInTheDocument();
    expect(screen.queryByText(/Escala 1:1/)).not.toBeInTheDocument();
  });

  it("mostra o caminho USDZ/Quick Look quando só existe USDZ", async () => {
    render(
      <Produto3DModal
        produto={{ ...produto3d, modelo_3d_glb_url: null, modelo_3d_usdz_url: "https://exemplo.com/burger.usdz" }}
        aberto
        aoFechar={() => undefined}
      />,
    );
    expect(screen.getByText("Modelo disponível em USDZ")).toBeInTheDocument();
    expect(screen.getAllByText(/Quick Look/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Escala 1:1/)).not.toBeInTheDocument();
  });

  it("usa link rel=ar com imagem filha no Quick Look do iPhone", async () => {
    const ua = vi
      .spyOn(window.navigator, "userAgent", "get")
      .mockReturnValue(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      );
    try {
      render(
        <Produto3DModal
          produto={{ ...produto3d, modelo_3d_glb_url: null, modelo_3d_usdz_url: "https://exemplo.com/burger.usdz" }}
          aberto
          aoFechar={() => undefined}
        />,
      );
      const link = screen.getByRole("link", { name: /Ver na minha mesa/i });
      expect(link).toHaveAttribute("rel", "ar");
      expect(link).toHaveAttribute(
        "href",
        "https://exemplo.com/burger.usdz#allowsContentScaling=0",
      );
      expect(link.querySelector("img")).not.toBeNull();
    } finally {
      ua.mockRestore();
    }
  });
});
