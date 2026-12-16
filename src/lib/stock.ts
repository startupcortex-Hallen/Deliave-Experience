export const ESTOQUE_BAIXO = 5;

export function estoqueDisponivel(estoque: number | null | undefined): boolean {
  return estoque == null || estoque > 0;
}

export function estoqueBaixo(estoque: number | null | undefined): boolean {
  return estoque != null && estoque > 0 && estoque <= ESTOQUE_BAIXO;
}

export function rotuloEstoque(estoque: number | null | undefined): string | null {
  if (estoque == null) return null;
  if (estoque <= 0) return "Sem estoque";
  if (estoque <= ESTOQUE_BAIXO) return `Últimas ${estoque} un.`;
  return `${estoque} em estoque`;
}
