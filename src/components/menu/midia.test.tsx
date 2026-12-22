import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ImagemProduto } from "./midia";

vi.mock("./Representacao3D", () => ({
  default: ({ src, nome }: { src: string; nome: string }) => (
    <div data-testid="representacao-3d" data-src={src}>
      Representação 3D de {nome}
    </div>
  ),
}));

describe("ImagemProduto", () => {
  it("exibe a fotografia quando a URL carrega", () => {
    render(<ImagemProduto url="https://exemplo.com/prato.webp" nome="Picanha" />);
    const imagem = screen.getByRole("img", { name: "Picanha" });
    expect(imagem).toHaveAttribute("src", "https://exemplo.com/prato.webp");
  });

  it("troca para fallback elegante quando a URL está ausente ou quebrada", () => {
    const { rerender } = render(<ImagemProduto url={null} nome="Picanha" />);
    expect(screen.getByLabelText("Sem fotografia disponível de Picanha")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Picanha" })).not.toBeInTheDocument();

    rerender(<ImagemProduto url="https://exemplo.com/quebrada.webp" nome="Picanha" />);
    fireEvent.error(screen.getByRole("img", { name: "Picanha" }));
    expect(screen.getByLabelText("Sem fotografia disponível de Picanha")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Picanha" })).not.toBeInTheDocument();
  });

  it("usa a representação 3D quando não há fotografia e o produto tem modelo", async () => {
    render(
      <ImagemProduto
        url={null}
        nome="Coca-Cola"
        modelo3d="https://exemplo.com/coca.glb"
      />,
    );
    const representacao = await screen.findByTestId("representacao-3d");
    expect(representacao).toHaveAttribute("data-src", "https://exemplo.com/coca.glb");
    expect(screen.getByText(/Representação 3D de Coca-Cola/)).toBeInTheDocument();
  });

  it("usa a representação 3D quando a fotografia falha", async () => {
    render(
      <ImagemProduto
        url="https://exemplo.com/quebrada.webp"
        nome="Coca-Cola"
        modelo3d="https://exemplo.com/coca.glb"
      />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Coca-Cola" }));
    expect(await screen.findByTestId("representacao-3d")).toBeInTheDocument();
  });
});
