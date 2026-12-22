import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Produto3DForm, type Produto3DFormValores } from "./Produto3DForm";

const enviarModelo3dMock = vi.fn();

vi.mock("@/lib/model-upload", () => ({
  enviarModelo3d: (...args: unknown[]) => enviarModelo3dMock(...args),
}));

vi.mock("./ModelViewer", () => ({
  default: () => <div data-testid="preview-3d" />,
  ModelViewer3D: () => <div data-testid="preview-3d" />,
}));

const VAZIO: Produto3DFormValores = {
  modelo_3d_glb_url: null,
  modelo_3d_usdz_url: null,
  largura_real_cm: "",
  altura_real_cm: "",
  profundidade_real_cm: "",
  escala_3d: "1",
  hotspots_json: [],
  modelo_3d_ativo: false,
};

function Harness({ inicial = {} }: { inicial?: Partial<Produto3DFormValores> }) {
  const [valores, setValores] = useState<Produto3DFormValores>({ ...VAZIO, ...inicial });
  return (
    <Produto3DForm
      valores={valores}
      onChange={(patch) => setValores((atual) => ({ ...atual, ...patch }))}
    />
  );
}

function estadoAtual() {
  return screen.getByTestId("produto3d-form").getAttribute("data-estado");
}

describe("Produto3DForm", () => {
  beforeEach(() => {
    enviarModelo3dMock.mockReset();
  });

  it("mostra o estado sem modelo e bloqueia a publicação", () => {
    render(<Harness />);
    expect(estadoAtual()).toBe("sem_modelo");
    expect(screen.getByTestId("status-3d-atual")).toHaveTextContent("Sem modelo 3D");
    expect(screen.getByText(/AR em tamanho real bloqueado/)).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Publicar experiência 3D no cardápio" }),
    ).toBeDisabled();
    expect(screen.getByText("Envie um modelo GLB para visualizar o prato")).toBeInTheDocument();
  });

  it("diferencia modelo enviado, dimensões incompletas, pronto para 3D e pronto para AR", async () => {
    const { rerender } = render(
      <Harness key="modelo" inicial={{ modelo_3d_glb_url: "https://exemplo.com/prato.glb" }} />,
    );
    expect(estadoAtual()).toBe("modelo_enviado");
    expect(await screen.findByTestId("preview-3d")).toBeInTheDocument();

    rerender(
      <Harness
        key="parcial"
        inicial={{
          modelo_3d_glb_url: "https://exemplo.com/prato.glb",
          largura_real_cm: "30",
        }}
      />,
    );
    expect(estadoAtual()).toBe("dimensoes_incompletas");
    expect(screen.getByText(/Faltam: altura, profundidade/)).toBeInTheDocument();
    expect(await screen.findByTestId("preview-3d")).toBeInTheDocument();

    rerender(
      <Harness
        key="pronto3d"
        inicial={{
          modelo_3d_glb_url: "https://exemplo.com/prato.glb",
          largura_real_cm: "30",
          altura_real_cm: "8",
          profundidade_real_cm: "26",
        }}
      />,
    );
    expect(estadoAtual()).toBe("pronto_visualizacao");
    expect(screen.getByTestId("status-3d-atual")).toHaveTextContent(
      "Pronto para visualização 3D",
    );
    expect(screen.getByText(/ative a publicação da experiência 3D/)).toBeInTheDocument();
    expect(await screen.findByTestId("preview-3d")).toBeInTheDocument();

    rerender(
      <Harness
        key="prontoar"
        inicial={{
          modelo_3d_glb_url: "https://exemplo.com/prato.glb",
          largura_real_cm: "30",
          altura_real_cm: "8",
          profundidade_real_cm: "26",
          modelo_3d_ativo: true,
        }}
      />,
    );
    expect(estadoAtual()).toBe("pronto_ar");
    expect(screen.getByTestId("status-3d-atual")).toHaveTextContent(
      "Pronto para realidade aumentada",
    );
    expect(screen.getByText(/AR em tamanho real liberado/)).toBeInTheDocument();
  });

  it("publica e despublica a experiência 3D quando existe modelo", () => {
    render(
      <Harness
        inicial={{
          modelo_3d_glb_url: "https://exemplo.com/prato.glb",
          largura_real_cm: "30",
          altura_real_cm: "8",
          profundidade_real_cm: "26",
        }}
      />,
    );
    const interruptor = screen.getByRole("switch", {
      name: "Publicar experiência 3D no cardápio",
    });
    expect(interruptor).not.toBeDisabled();
    expect(interruptor).toHaveAttribute("aria-checked", "false");
    fireEvent.click(interruptor);
    expect(interruptor).toHaveAttribute("aria-checked", "true");
    expect(estadoAtual()).toBe("pronto_ar");
  });

  it("remove modelos com segurança e desliga a publicação ao remover o último", () => {
    render(
      <Harness
        inicial={{
          modelo_3d_glb_url: "https://exemplo.com/prato.glb",
          modelo_3d_usdz_url: "https://exemplo.com/prato.usdz",
          modelo_3d_ativo: true,
        }}
      />,
    );
    const remover = screen.getAllByRole("button", { name: /Remover/ });
    expect(remover).toHaveLength(2);
    fireEvent.click(remover[0]!);
    expect(
      screen.getByRole("switch", { name: "Publicar experiência 3D no cardápio" }),
    ).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getAllByRole("button", { name: /Remover/ })[0]!);
    expect(estadoAtual()).toBe("sem_modelo");
    expect(
      screen.getByRole("switch", { name: "Publicar experiência 3D no cardápio" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("switch", { name: "Publicar experiência 3D no cardápio" }),
    ).toBeDisabled();
  });

  it("envia GLB e USDZ e atualiza a pré-visualização", async () => {
    enviarModelo3dMock
      .mockResolvedValueOnce({ url: "https://exemplo.com/novo.glb", formato: "glb" })
      .mockResolvedValueOnce({ url: "https://exemplo.com/novo.usdz", formato: "usdz" });
    const { container } = render(<Harness />);
    const inputs = container.querySelectorAll('input[type="file"]');
    expect(inputs).toHaveLength(2);

    fireEvent.change(inputs[0]!, {
      target: { files: [new File(["glTF"], "novo.glb", { type: "model/gltf-binary" })] },
    });
    await waitFor(() => expect(estadoAtual()).toBe("modelo_enviado"));
    expect(await screen.findByTestId("preview-3d")).toBeInTheDocument();
    expect(screen.getByText("novo.glb")).toBeInTheDocument();

    fireEvent.change(inputs[1]!, {
      target: { files: [new File(["PK"], "novo.usdz", { type: "model/vnd.usdz+zip" })] },
    });
    await waitFor(() => expect(screen.getByText("novo.usdz")).toBeInTheDocument());
    expect(enviarModelo3dMock).toHaveBeenCalledTimes(2);
  });
});
