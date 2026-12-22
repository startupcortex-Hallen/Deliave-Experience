import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { produtoFixture } from "@/test/fixtures";
import { ProdutoCard } from "./ProductCard";

vi.mock("./Representacao3D", () => ({
  default: ({ src }: { src: string }) => <div data-testid="representacao-3d" data-src={src} />,
}));

describe("ProdutoCard", () => {
  it("abre os detalhes ao clicar na imagem ou no nome", () => {
    const aoAbrir = vi.fn();
    const produto = produtoFixture();
    render(<ProdutoCard produto={produto} aoAbrir={aoAbrir} />);

    fireEvent.click(screen.getByRole("button", { name: "Ver Picanha Angus" }));
    fireEvent.click(screen.getByRole("button", { name: "Picanha Angus" }));
    expect(aoAbrir).toHaveBeenCalledTimes(2);
    expect(aoAbrir).toHaveBeenCalledWith(produto);
  });

  it("adiciona sem abrir o modal e exibe o preço", () => {
    const aoAbrir = vi.fn();
    const aoAdicionar = vi.fn();
    const produto = produtoFixture();
    render(
      <ProdutoCard produto={produto} aoAbrir={aoAbrir} aoAdicionar={aoAdicionar} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Adicionar Picanha Angus à sacola" }));
    expect(aoAdicionar).toHaveBeenCalledWith(produto);
    expect(aoAbrir).not.toHaveBeenCalled();
    expect(screen.getByText(/129,00/)).toBeInTheDocument();
  });

  it("mostra a indicação 3D e o botão para explorar", () => {
    const aoExplorar3d = vi.fn();
    const produto = produtoFixture({
      modelo_3d_glb_url: "https://exemplo.com/prato.glb",
      modelo_3d_ativo: true,
      largura_real_cm: 26,
      altura_real_cm: 6,
      profundidade_real_cm: 26,
    });
    render(
      <ProdutoCard produto={produto} aoAbrir={vi.fn()} aoExplorar3d={aoExplorar3d} />,
    );

    expect(screen.getByText("3D")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Explorar em 3D/i }));
    expect(aoExplorar3d).toHaveBeenCalledWith(produto);
  });

  it("usa fallback visual ou representação 3D quando falta fotografia", async () => {
    const { rerender } = render(
      <ProdutoCard produto={produtoFixture({ imagem_url: null })} aoAbrir={vi.fn()} />,
    );
    expect(screen.getByLabelText("Sem fotografia disponível de Picanha Angus")).toBeInTheDocument();

    rerender(
      <ProdutoCard
        produto={produtoFixture({
          imagem_url: null,
          modelo_3d_glb_url: "https://exemplo.com/prato.glb",
          modelo_3d_ativo: true,
        })}
        aoAbrir={vi.fn()}
      />,
    );
    expect(await screen.findByTestId("representacao-3d")).toHaveAttribute(
      "data-src",
      "https://exemplo.com/prato.glb",
    );
  });

  it("desabilita a adição quando o produto está esgotado", () => {
    render(
      <ProdutoCard
        produto={produtoFixture({ disponivel: false })}
        aoAbrir={vi.fn()}
        aoAdicionar={vi.fn()}
      />,
    );
    expect(screen.getByText("Esgotado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar Picanha Angus à sacola" })).toBeDisabled();
  });
});
