import type { Produto } from "./types";

export const LIMITE_NOVIDADES = 8;

/**
 * Seleciona os itens exibidos na vitrine "Novidades" do cardápio.
 * Prioriza experiências 3D ativas, depois os itens mais recentes e, por fim,
 * a ordem original do cardápio. Todos os itens são produtos reais e ativos.
 */
export function selecionarNovidades(produtos: Produto[], limite = LIMITE_NOVIDADES): Produto[] {
  return [...produtos]
    .filter((produto) => produto.ativo)
    .sort((a, b) => {
      const destaque3d = Number(Boolean(b.modelo_3d_ativo && b.modelo_3d_glb_url)) -
        Number(Boolean(a.modelo_3d_ativo && a.modelo_3d_glb_url));
      if (destaque3d !== 0) return destaque3d;

      const tempoA = new Date(a.created_at).getTime();
      const tempoB = new Date(b.created_at).getTime();
      if (Number.isFinite(tempoA) && Number.isFinite(tempoB) && tempoA !== tempoB) {
        return tempoB - tempoA;
      }
      return a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR");
    })
    .slice(0, Math.max(0, limite));
}
