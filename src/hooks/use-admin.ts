import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { adminPerfilQuery } from "@/lib/queries";
import { podeCozinha, podeOperar, podeGerenciar } from "@/lib/auth";
import type { Papel } from "@/lib/types";

export function usePerfilAdmin() {
  const { data, isLoading } = useQuery(adminPerfilQuery);
  const papel: Papel | null = data?.perfil?.papel ?? null;
  return {
    perfil: data?.perfil ?? null,
    email: data?.email ?? null,
    papel,
    gestao: podeGerenciar(papel),
    operacao: podeOperar(papel),
    cozinha: podeCozinha(papel),
    admin: papel === "admin",
    carregando: isLoading,
  };
}

export function useRealtimeInvalidate(
  canal: string,
  tabelas: string[],
  chavesQuery: readonly (readonly unknown[])[],
  habilitado = true,
) {
  const queryClient = useQueryClient();
  const tabelasChave = tabelas.join(",");
  const chavesChave = JSON.stringify(chavesQuery);

  useEffect(() => {
    if (!habilitado) return;
    const chaves = JSON.parse(chavesChave) as unknown[][];
    let channel = supabase.channel(canal);
    for (const tabela of tabelasChave.split(",").filter(Boolean)) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: tabela },
        () => {
          for (const queryKey of chaves) {
            void queryClient.invalidateQueries({ queryKey });
          }
        },
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [canal, tabelasChave, chavesChave, habilitado, queryClient]);
}
