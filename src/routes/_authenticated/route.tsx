import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { papelDaEquipe } from "@/lib/auth";
import type { Papel } from "@/lib/types";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/login", search: { redirect: location.pathname } });
    }
    const { data: perfil, error: erroPerfil } = await supabase.rpc("deliave_perfil_atual");
    if (erroPerfil) {
      const mensagem = erroPerfil.message ?? "";
      const erroConfiguracao =
        erroPerfil.code === "PGRST202" ||
        erroPerfil.code === "PGRST205" ||
        /could not find the (function|table)|schema cache/i.test(mensagem);
      await supabase.auth.signOut();
      throw redirect({
        to: "/login",
        search: { erro: erroConfiguracao ? "configuracao" : "acesso" },
      });
    }
    const papel = ((perfil as { papel?: Papel } | null)?.papel ?? null) as Papel | null;
    if (!papelDaEquipe(papel)) {
      await supabase.auth.signOut();
      throw redirect({ to: "/login", search: { erro: "acesso" } });
    }
    return { user: data.user, papel };
  },
  component: () => <Outlet />,
});
