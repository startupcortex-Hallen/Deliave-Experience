import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { configuracaoFixture, horarioFixture } from "@/test/fixtures";
import { PublicLayout } from "./PublicLayout";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    hash,
    children,
    ...props
  }: {
    to: string;
    hash?: string;
    children: React.ReactNode;
  }) => (
    <a href={hash ? `${to}#${hash}` : to} {...props}>
      {children}
    </a>
  ),
}));

describe("PublicLayout", () => {
  it("mantém o status da loja no cabeçalho sem o ícone de cadeado/acesso administrativo", () => {
    const { container } = render(
      <PublicLayout
        config={configuracaoFixture({ status_abertura: "aberto" })}
        horarios={[horarioFixture()]}
        aberto
      >
        <main>Cardápio</main>
      </PublicLayout>,
    );

    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    expect(header).toHaveTextContent("Aberto agora");
    expect(header?.querySelector('a[href="/login"]')).toBeNull();
    expect(header?.querySelector(".lucide-shield-check")).toBeNull();

    expect(screen.getByRole("link", { name: "Área da equipe" })).toHaveAttribute("href", "/login");
  });

  it("continua exibindo o estado fechado quando a loja não está aberta", () => {
    const { container } = render(
      <PublicLayout
        config={configuracaoFixture()}
        horarios={[horarioFixture()]}
        aberto={false}
      >
        <main>Cardápio</main>
      </PublicLayout>,
    );
    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    expect(header?.textContent).toMatch(/Fechado/);
  });
});
