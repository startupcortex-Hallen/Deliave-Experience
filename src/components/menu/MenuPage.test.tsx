import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chaves } from "@/lib/queries";
import { adicionalFixture, bannerFixture, cardapioFixture, produtoFixture } from "@/test/fixtures";
import { MenuPage } from "./MenuPage";

const mocks = vi.hoisted(() => ({ navigate: vi.fn() }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    hash,
    children,
    ...props
  }: {
    to: string;
    hash?: string;
    children?: ReactNode;
  }) => (
    <a href={hash ? `${to}#${hash}` : to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => mocks.navigate,
}));

vi.mock("sonner", () => ({ toast: toastMock }));

function renderirMenuPage(detalhe?: { tipo: "produto"; id: string }) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const dados = cardapioFixture({
    banners: [
      bannerFixture({
        id: "banner-sem-midia",
        titulo: "Card antigo sem m?dia",
        imagem_url: null,
        link_url: null,
      }),
    ],
    produtos: [
      produtoFixture({
        id: "p1",
        nome: "Picanha Angus",
        ordem: 0,
        preco: 129,
        destaque: true,
        adicionais: [adicionalFixture({ id: "a1", produto_id: "p1", nome: "Farofa da casa", preco: 8 })],
      }),
      produtoFixture({
        id: "p2",
        nome: "Prato sem foto",
        ordem: 1,
        preco: 55,
        destaque: false,
        imagem_url: null,
        descricao: "Prato real cadastrado sem fotografia.",
      }),
      produtoFixture({
        id: "p3",
        nome: "Coca-Cola 3D",
        ordem: 2,
        preco: 7,
        destaque: false,
        imagem_url: "https://exemplo.com/coca.webp",
        descricao: "Lata gelada com visualização 3D.",
        modelo_3d_glb_url: "https://exemplo.com/coca.glb",
        modelo_3d_ativo: true,
        largura_real_cm: 6.6,
        altura_real_cm: 12.2,
        profundidade_real_cm: 6.6,
      }),
    ],
  });
  cliente.setQueryData(chaves.cardapio, dados);
  return render(
    <QueryClientProvider client={cliente}>
      <MenuPage detalhe={detalhe} />
    </QueryClientProvider>,
  );
}

describe("MenuPage — Novidades e navegação de produtos", () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    toastMock.success.mockReset();
    Object.defineProperty(window.HTMLMediaElement.prototype, "play", {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(window.HTMLMediaElement.prototype, "pause", {
      configurable: true,
      value: vi.fn(),
    });
    window.localStorage.clear();
  });

  it("exibe produtos reais clicáveis em Novidades e ignora o card vazio sem mídia", () => {
    renderirMenuPage();

    const novidades = document.getElementById("novidades");
    expect(novidades).not.toBeNull();
    const secao = within(novidades!);

    expect(secao.getByText("Coca-Cola 3D")).toBeInTheDocument();
    expect(secao.getByText("Picanha Angus")).toBeInTheDocument();
    expect(secao.getByText("Prato sem foto")).toBeInTheDocument();
    expect(secao.queryByText("Card antigo sem m?dia")).not.toBeInTheDocument();
    expect(
      secao.getByLabelText("Sem fotografia disponível de Prato sem foto"),
    ).toBeInTheDocument();

    fireEvent.click(secao.getByRole("button", { name: "Ver Prato sem foto" }));
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/produto/$produtoId",
      params: { produtoId: "p2" },
    });

    fireEvent.click(secao.getByRole("button", { name: "Ver Coca-Cola 3D" }));
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/produto/$produtoId",
      params: { produtoId: "p3" },
    });
  });

  it("abre os detalhes do produto com foto, preço, descrição, adicionais e compra", async () => {
    renderirMenuPage({ tipo: "produto", id: "p1" });
    const dialogo = await screen.findByRole("dialog");
    const modal = within(dialogo);

    expect(modal.getByRole("heading", { name: "Picanha Angus" })).toBeInTheDocument();
    expect(modal.getByText("Corte na brasa com sal grosso.")).toBeInTheDocument();
    expect(modal.getAllByText(/129,00/).length).toBeGreaterThan(0);
    expect(modal.getByRole("button", { name: /Farofa da casa/ })).toBeInTheDocument();

    fireEvent.click(modal.getByRole("button", { name: /Farofa da casa/ }));
    const adicionar = modal.getByRole("button", { name: /Adicionar • R\$\s*137,00/ });
    expect(adicionar).toBeEnabled();
    fireEvent.click(adicionar);

    expect(toastMock.success).toHaveBeenCalledWith("Picanha Angus adicionado à sacola.");
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/" });
  });

  it("abre os detalhes do produto com modelo 3D e mantém a compra disponível", async () => {
    renderirMenuPage({ tipo: "produto", id: "p3" });
    const dialogo = await screen.findByRole("dialog");
    const modal = within(dialogo);

    expect(modal.getByRole("heading", { name: "Coca-Cola 3D" })).toBeInTheDocument();
    expect(modal.getByText("Lata gelada com visualização 3D.")).toBeInTheDocument();
    expect(modal.getByRole("button", { name: /Explorar em 3D/ })).toBeInTheDocument();
    expect(modal.getByRole("button", { name: /Adicionar • R\$\s*7,00/ })).toBeEnabled();
  });
});
