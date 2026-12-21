import { useEffect, useState, type ComponentType } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useRouter,
  createFileRoute,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  ChefHat,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Grid3X3,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ReceiptText,
  Settings,
  Target,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Badge } from "@/components/ui/feedback";
import { layoutPublicoQuery } from "@/lib/queries";
import { usePerfilAdmin, useRealtimeInvalidate } from "@/hooks/use-admin";
import { papelRotulo, sair } from "@/lib/auth";
import { estiloTema } from "@/lib/theme";
import { urlDoApp } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm")({
  component: CrmLayout,
});

type ItemCrm = {
  to: string;
  rotulo: string;
  icone: ComponentType<{ className?: string }>;
  somenteAdmin?: boolean;
};

const GRUPOS: { rotulo: string; itens: ItemCrm[] }[] = [
  {
    rotulo: "CRM",
    itens: [
      { to: "/crm", rotulo: "Visão geral", icone: LayoutDashboard },
      { to: "/crm/negocios", rotulo: "Negócios & funil", icone: Handshake },
      { to: "/crm/clientes", rotulo: "Clientes 360º", icone: Users },
      { to: "/crm/tarefas", rotulo: "Tarefas e follow-ups", icone: CheckSquare },
      { to: "/crm/relatorios", rotulo: "Relatórios do funil", icone: BarChart3 },
      { to: "/crm/mensagens", rotulo: "Mensagens & modelos", icone: MessageSquare },
      { to: "/crm/configuracoes", rotulo: "Configurações do CRM", icone: Settings },
    ],
  },
  {
    rotulo: "Gestão da casa",
    itens: [
      { to: "/admin", rotulo: "Painel administrativo", icone: Target },
      { to: "/admin/reservas", rotulo: "Reservas", icone: CalendarDays },
      { to: "/admin/mesas", rotulo: "Mapa de mesas", icone: Grid3X3 },
      { to: "/admin/comandas", rotulo: "Comandas & garçom", icone: ClipboardList },
      { to: "/admin/cozinha", rotulo: "Cozinha", icone: ChefHat },
      { to: "/admin/pedidos", rotulo: "Pedidos", icone: ReceiptText },
      { to: "/admin/produtos", rotulo: "Cardápio & produtos", icone: UtensilsCrossed },
      { to: "/admin/relatorios", rotulo: "Relatórios", icone: BarChart3 },
      { to: "/admin/equipe", rotulo: "Equipe e acessos", icone: Users, somenteAdmin: true },
      { to: "/admin/configuracoes", rotulo: "Configurações da loja", icone: Settings },
    ],
  },
];

function CrmLayout() {
  const location = useLocation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: layout } = useQuery(layoutPublicoQuery);
  const { perfil, papel, gestao, admin, email, carregando } = usePerfilAdmin();
  const [menuAberto, setMenuAberto] = useState(false);

  useEffect(() => setMenuAberto(false), [location.pathname]);

  useRealtimeInvalidate(
    "deliave-crm-workspace",
    [
      "deliave_crm_etapas",
      "deliave_crm_negocios",
      "deliave_crm_atividades",
      "deliave_crm_notas",
      "deliave_crm_etiquetas",
      "deliave_crm_contato_etiquetas",
      "deliave_clientes",
      "deliave_reservas",
      "deliave_pedidos",
      "deliave_comandas",
      "deliave_mesas",
    ],
    [["crm"]],
    gestao,
  );

  const config = layout?.configuracoes;
  const ativo = (to: string) =>
    to === "/crm"
      ? location.pathname === "/crm" || location.pathname === "/crm/"
      : location.pathname.startsWith(to);

  const sairAgora = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    try {
      await sair();
    } catch {
      // A sessão local é limpa mesmo se o servidor não responder.
    }
    await router.invalidate();
    window.location.assign(urlDoApp("/login"));
  };

  if (carregando) {
    return (
      <div
        style={config ? estiloTema(config) : undefined}
        className="theme-cinema grid min-h-screen place-items-center bg-background text-foreground"
      >
        <p className="text-sm text-muted-foreground">Carregando CRM...</p>
      </div>
    );
  }

  if (!gestao) {
    return (
      <div
        style={config ? estiloTema(config) : undefined}
        className="theme-cinema grid min-h-screen place-items-center bg-background px-4 text-foreground"
      >
        <div className="max-w-md rounded-3xl border border-border bg-card p-7 text-center">
          <p className="eyebrow">DELIAVE CRM</p>
          <h1 className="mt-2 text-4xl">Acesso restrito à gestão</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            O modo CRM é exclusivo para administrador e gerente. Entre com um perfil de gestão
            para visualizar o funil, clientes e a operação completa da casa.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to="/admin">
              <span className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">
                Ir para o meu painel
              </span>
            </Link>
            <Link to="/">
              <span className="inline-flex h-10 items-center rounded-full border border-border px-5 text-sm">
                Ver site
              </span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const gruposVisiveis = GRUPOS.map((grupo) => ({
    ...grupo,
    itens: grupo.itens.filter((item) => !item.somenteAdmin || admin),
  }));

  const navegacao = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {gruposVisiveis.map((grupo) => (
        <div key={grupo.rotulo}>
          <p className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
            {grupo.rotulo}
          </p>
          <div className="mt-1.5 space-y-0.5">
            {grupo.itens.map((item) => {
              const Icone = item.icone;
              const selecionado = ativo(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to as "/crm"}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition",
                    selecionado
                      ? "bg-primary/12 font-medium text-primary"
                      : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                  )}
                >
                  <Icone className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.rotulo}</span>
                  {selecionado ? <ChevronRight className="ml-auto h-3.5 w-3.5" /> : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const rodapeSidebar = (
    <div className="border-t border-border p-4">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-background/40 px-3 py-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
          {(perfil?.nome || email || "D").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium">{perfil?.nome || "Equipe Deliave"}</p>
          <p className="truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {papelRotulo(papel)}
          </p>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Link
          to="/"
          target="_blank"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border text-xs text-muted-foreground transition hover:bg-white/[0.04] hover:text-foreground"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Ver site
        </Link>
        <button
          type="button"
          onClick={() => void sairAgora()}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border text-xs text-muted-foreground transition hover:bg-danger/10 hover:text-danger"
        >
          <LogOut className="h-3.5 w-3.5" /> Sair
        </button>
      </div>
    </div>
  );

  return (
    <div
      style={config ? estiloTema(config) : undefined}
      className="theme-cinema min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[264px_1fr]"
    >
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-[#121210] lg:flex">
        <div className="border-b border-border px-4 py-4">
          <Link to="/crm" aria-label="Deliave CRM" className="block">
            <BrandLogo
              nome={config?.nome_estabelecimento}
              logoUrl={config?.logo_url}
              compacto
            />
          </Link>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-gold">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> CRM & controle da casa
          </p>
        </div>
        {navegacao}
        {rodapeSidebar}
      </aside>

      {menuAberto ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMenuAberto(false)}
          />
          <aside className="relative flex h-full w-[290px] max-w-[88vw] flex-col border-r border-border bg-[#121210]">
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <BrandLogo
                nome={config?.nome_estabelecimento}
                logoUrl={config?.logo_url}
                compacto
              />
              <button
                type="button"
                onClick={() => setMenuAberto(false)}
                aria-label="Fechar menu"
                className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {navegacao}
            {rodapeSidebar}
          </aside>
        </div>
      ) : null}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/92 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuAberto(true)}
              aria-label="Abrir menu do CRM"
              className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link to="/crm" className="lg:hidden">
              <BrandLogo
                nome={config?.nome_estabelecimento}
                logoUrl={config?.logo_url}
                compacto
              />
            </Link>
            <div className="hidden min-w-0 lg:block">
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Deliave Experience · CRM
              </p>
              <p className="truncate text-sm font-medium">
                Controle total do estabelecimento
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge cor="accent">{papelRotulo(papel)}</Badge>
            <Link to="/crm/tarefas">
              <span className="hidden h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs text-muted-foreground transition hover:text-foreground sm:inline-flex">
                <CheckSquare className="h-3.5 w-3.5" /> Tarefas
              </span>
            </Link>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
