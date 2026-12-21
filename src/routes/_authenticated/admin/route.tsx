import { useEffect, useState, type ComponentType } from "react";
import { Link, Outlet, useLocation, useRouter, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BellOff,
  CalendarDays,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Contact,
  CreditCard,
  ExternalLink,
  Grid3X3,
  Image as ImageIcon,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Package,
  Pause,
  Play,
  PlusCircle,
  Printer,
  QrCode,
  ReceiptText,
  Settings,
  Star,
  Store,
  Tags,
  Target,
  TicketPercent,
  UserRound,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { AlertaNovosPedidos } from "@/components/admin/AlertaNovosPedidos";
import { AutoPrintBluetooth } from "@/components/admin/AutoPrintBluetooth";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { adminPedidosQuery, chaves, layoutPublicoQuery, adminPerfilQuery } from "@/lib/queries";
import { salvarConfiguracoes } from "@/lib/api";
import {
  lerSomNotificacao,
  ouvirSomNotificacao,
  prepararAudioNotificacoes,
  salvarSomNotificacao,
  tocarSomNotificacao,
} from "@/lib/notifications";
import { estiloTema } from "@/lib/theme";
import { rotuloAbertura } from "@/lib/hours";
import { sair, podeGerenciar, papelRotulo, rotaInicialPorPapel } from "@/lib/auth";
import { urlDoApp } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import type { Papel } from "@/lib/types";

type ItemMenu = {
  to: string;
  rotulo: string;
  icone: ComponentType<{ className?: string }>;
  papeis: Papel[];
};

const GESTAO: Papel[] = ["admin", "gerente"];
const OPERACAO: Papel[] = ["admin", "gerente", "garcom"];
const COZINHA: Papel[] = ["admin", "gerente", "cozinha"];
const TODOS_EQUIPE: Papel[] = ["admin", "gerente", "garcom", "cozinha"];
const SOMENTE_ADMIN: Papel[] = ["admin"];

const GRUPOS: { rotulo: string; itens: ItemMenu[] }[] = [
  {
    rotulo: "Operação",
    itens: [
      { to: "/admin", rotulo: "Dashboard", icone: LayoutDashboard, papeis: GESTAO },
      { to: "/crm", rotulo: "CRM & funil (Twenty)", icone: Target, papeis: GESTAO },
      { to: "/admin/comandas", rotulo: "Comandas & Garçom", icone: ClipboardList, papeis: OPERACAO },
      { to: "/admin/cozinha", rotulo: "Cozinha", icone: ChefHat, papeis: COZINHA },
      { to: "/admin/mesas", rotulo: "Mapa de mesas", icone: Grid3X3, papeis: OPERACAO },
      { to: "/admin/reservas", rotulo: "Reservas", icone: CalendarDays, papeis: OPERACAO },
      { to: "/admin/pedidos", rotulo: "Pedidos", icone: ReceiptText, papeis: [...GESTAO, "garcom"] },
      { to: "/admin/garcons", rotulo: "Garçons", icone: Users, papeis: GESTAO },
    ],
  },
  {
    rotulo: "Cardápio",
    itens: [
      { to: "/admin/categorias", rotulo: "Categorias", icone: Tags, papeis: GESTAO },
      { to: "/admin/produtos", rotulo: "Produtos", icone: UtensilsCrossed, papeis: GESTAO },
      { to: "/admin/adicionais", rotulo: "Adicionais", icone: PlusCircle, papeis: GESTAO },
      { to: "/admin/combos", rotulo: "Combos", icone: Package, papeis: GESTAO },
      { to: "/admin/estoque", rotulo: "Estoque", icone: Package, papeis: GESTAO },
    ],
  },
  {
    rotulo: "Gestão",
    itens: [
      { to: "/admin/clientes", rotulo: "Clientes", icone: Contact, papeis: OPERACAO },
      { to: "/admin/relatorios", rotulo: "Relatórios", icone: BarChart3, papeis: GESTAO },
      { to: "/admin/banners", rotulo: "Banners", icone: ImageIcon, papeis: GESTAO },
      { to: "/admin/cupons", rotulo: "Cupons", icone: TicketPercent, papeis: GESTAO },
      { to: "/admin/pagamentos", rotulo: "Pagamentos", icone: CreditCard, papeis: GESTAO },
      { to: "/admin/impressao", rotulo: "Impressora", icone: Printer, papeis: GESTAO },
      { to: "/admin/avaliacoes", rotulo: "Avaliações", icone: Star, papeis: GESTAO },
      { to: "/admin/configuracoes", rotulo: "Configurações", icone: Settings, papeis: GESTAO },
      { to: "/admin/qr", rotulo: "QR do cardápio", icone: QrCode, papeis: GESTAO },
    ],
  },
  {
    rotulo: "Conta",
    itens: [
      { to: "/admin/conta", rotulo: "Minha conta", icone: UserRound, papeis: TODOS_EQUIPE },
      { to: "/admin/equipe", rotulo: "Equipe", icone: Users, papeis: SOMENTE_ADMIN },
    ],
  },
];

const MOBILE: ItemMenu[] = [
  { to: "/admin", rotulo: "Início", icone: LayoutDashboard, papeis: GESTAO },
  { to: "/admin/comandas", rotulo: "Comandas", icone: ClipboardList, papeis: OPERACAO },
  { to: "/admin/cozinha", rotulo: "Cozinha", icone: ChefHat, papeis: COZINHA },
  { to: "/admin/mesas", rotulo: "Mesas", icone: Grid3X3, papeis: OPERACAO },
  { to: "/admin/pedidos", rotulo: "Pedidos", icone: ReceiptText, papeis: [...GESTAO, "garcom"] },
  { to: "/admin/conta", rotulo: "Conta", icone: UserRound, papeis: TODOS_EQUIPE },
];

const RESTRICOES: { prefixo: string; papeis: Papel[] }[] = [
  { prefixo: "/admin/equipe", papeis: SOMENTE_ADMIN },
  { prefixo: "/admin/configuracoes", papeis: GESTAO },
  { prefixo: "/admin/categorias", papeis: GESTAO },
  { prefixo: "/admin/produtos", papeis: GESTAO },
  { prefixo: "/admin/adicionais", papeis: GESTAO },
  { prefixo: "/admin/combos", papeis: GESTAO },
  { prefixo: "/admin/estoque", papeis: GESTAO },
  { prefixo: "/admin/banners", papeis: GESTAO },
  { prefixo: "/admin/cupons", papeis: GESTAO },
  { prefixo: "/admin/pagamentos", papeis: GESTAO },
  { prefixo: "/admin/impressao", papeis: GESTAO },
  { prefixo: "/admin/avaliacoes", papeis: GESTAO },
  { prefixo: "/admin/qr", papeis: GESTAO },
  { prefixo: "/admin/relatorios", papeis: GESTAO },
  { prefixo: "/admin/garcons", papeis: GESTAO },
  { prefixo: "/admin/comandas", papeis: OPERACAO },
  { prefixo: "/admin/mesas", papeis: OPERACAO },
  { prefixo: "/admin/reservas", papeis: OPERACAO },
  { prefixo: "/admin/pedidos", papeis: [...GESTAO, "garcom"] },
  { prefixo: "/admin/clientes", papeis: OPERACAO },
  { prefixo: "/admin/cozinha", papeis: COZINHA },
];

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  const location = useLocation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: layout } = useQuery(layoutPublicoQuery);
  const { data: pedidos } = useQuery(adminPedidosQuery);
  const { data: perfilData, isLoading: carregandoPerfil } = useQuery(adminPerfilQuery);
  const [menuAberto, setMenuAberto] = useState(false);
  const [somAtivo, setSomAtivo] = useState(() => lerSomNotificacao());
  const [pausando, setPausando] = useState(false);
  const config = layout?.configuracoes;
  const aberto = Boolean(layout?.aberto);
  const papel = perfilData?.perfil?.papel ?? null;
  const novosPedidos = (pedidos ?? []).filter((pedido) => pedido.status === "novo").length;

  useEffect(() => ouvirSomNotificacao(setSomAtivo), []);

  useEffect(() => {
    if (!papel) return;
    const caminho = location.pathname.replace(/\/+$/, "") || "/";
    const destinoInicial = rotaInicialPorPapel(papel);
    if (caminho === "/admin" && !podeGerenciar(papel)) {
      void router.navigate({ to: destinoInicial as "/admin", replace: true });
      return;
    }
    const bloqueio = RESTRICOES.find(
      (regra) => caminho === regra.prefixo || caminho.startsWith(`${regra.prefixo}/`),
    );
    if (bloqueio && !bloqueio.papeis.includes(papel)) {
      void router.navigate({ to: destinoInicial as "/admin", replace: true });
    }
  }, [papel, location.pathname, router]);

  const alternarSom = () => {
    const novo = !somAtivo;
    salvarSomNotificacao(novo);
    setSomAtivo(novo);
    if (novo) {
      prepararAudioNotificacoes();
      tocarSomNotificacao();
      toast.success("Som de notificação ativado.");
    } else {
      toast.info("Som de notificação desativado.");
    }
  };

  const alternarPedidos = async () => {
    if (!config || pausando) return;
    setPausando(true);
    try {
      await salvarConfiguracoes({ aceitando_pedidos: !config.aceitando_pedidos });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["layout-publico"] }),
        queryClient.invalidateQueries({ queryKey: chaves.adminConfiguracoes }),
        queryClient.invalidateQueries({ queryKey: chaves.cardapio }),
      ]);
      toast.success(config.aceitando_pedidos ? "Pedidos pausados." : "Pedidos retomados.");
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar os pedidos.");
    } finally {
      setPausando(false);
    }
  };

  const ativo = (to: string) =>
    to === "/admin" ? location.pathname === "/admin" : location.pathname.startsWith(to);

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

  if (carregandoPerfil) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-foreground">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Carregando painel...
        </div>
      </div>
    );
  }

  const caminhoAtual = location.pathname.replace(/\/+$/, "") || "/";
  const bloqueioAtual = RESTRICOES.find(
    (regra) => caminhoAtual === regra.prefixo || caminhoAtual.startsWith(`${regra.prefixo}/`),
  );
  const rotaBloqueada = Boolean(
    papel &&
      ((caminhoAtual === "/admin" && !podeGerenciar(papel)) ||
        (bloqueioAtual && !bloqueioAtual.papeis.includes(papel))),
  );
  const gruposVisiveis = GRUPOS.map((grupo) => ({
    ...grupo,
    itens: grupo.itens.filter((item) => !papel || item.papeis.includes(papel)),
  })).filter((grupo) => grupo.itens.length > 0);
  const mobileVisivel = MOBILE.filter((item) => !papel || item.papeis.includes(papel));
  const mostrarPainelGestao = podeGerenciar(papel);

  return (
    <div
      style={config ? estiloTema(config) : undefined}
      className="theme-cinema min-h-screen bg-background text-foreground md:grid md:grid-cols-[248px_1fr]"
    >
      <AutoPrintBluetooth />
      <AlertaNovosPedidos />
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-card/60 px-4 py-5 md:flex">
        <Link to="/" className="px-2" aria-label="Ver cardápio">
          <BrandLogo nome={config?.nome_estabelecimento} logoUrl={config?.logo_url} compacto />
        </Link>
        <div className="mt-6 flex items-center gap-2 rounded-xl border border-border bg-background/40 px-3 py-2">
          <UserRound className="h-4 w-4 text-gold" />
          <div className="min-w-0">
            <p className="truncate text-xs font-medium">{perfilData?.perfil?.nome || "Equipe"}</p>
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              {papelRotulo(papel)}
            </p>
          </div>
        </div>
        <nav className="mt-4 flex-1 overflow-y-auto">
          {gruposVisiveis.map((grupo) => (
            <div key={grupo.rotulo} className="mb-5">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                {grupo.rotulo}
              </p>
              <div className="mt-1.5 space-y-0.5">
                {grupo.itens.map((item) => {
                  const Icone = item.icone;
                  const selecionado = ativo(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to as "/admin"}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition",
                        selecionado
                          ? "bg-primary/10 font-medium text-primary"
                          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                      )}
                    >
                      <Icone className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.rotulo}</span>
                      {item.to === "/admin/pedidos" && novosPedidos > 0 ? (
                        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                          {novosPedidos}
                        </span>
                      ) : null}
                      {selecionado ? <ChevronRight className="ml-auto h-3.5 w-3.5" /> : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="space-y-2 border-t border-border pt-3 text-sm">
          <Link
            to="/"
            target="_blank"
            className="flex items-center gap-2 px-2 py-1.5 text-muted-foreground hover:text-foreground"
          >
            <ExternalLink className="h-4 w-4" /> Ver cardápio
          </Link>
          <button
            type="button"
            onClick={() => void sairAgora()}
            className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>

      <div className="min-w-0 pb-24 md:pb-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/92 px-4 backdrop-blur-md sm:px-6 md:px-8">
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMenuAberto(true)}
              className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link to="/" aria-label="Ver cardápio">
              <BrandLogo
                nome={config?.nome_estabelecimento}
                logoUrl={config?.logo_url}
                compacto
                className="scale-90 origin-left"
              />
            </Link>
          </div>
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            <Store className="h-4 w-4 text-muted-foreground" />
            <span className="truncate text-sm">
              {config?.nome_estabelecimento ?? "DELIAVE EXPERIENCE"}
            </span>
            <span className="text-border">/</span>
            <span className="text-xs text-muted-foreground">
              {mostrarPainelGestao ? "Painel administrativo" : `Painel ${papelRotulo(papel)}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={alternarSom}
              className={cn(
                "grid h-9 w-9 shrink-0 place-items-center rounded-full border transition",
                somAtivo
                  ? "border-gold/35 bg-gold/10 text-gold hover:bg-gold/15"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
              aria-label={somAtivo ? "Desativar som de notificação" : "Ativar som de notificação"}
              title={somAtivo ? "Som de novos pedidos ativado" : "Som de novos pedidos desativado"}
            >
              {somAtivo ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>
            {config && mostrarPainelGestao ? (
              <button
                type="button"
                onClick={() => void alternarPedidos()}
                disabled={pausando}
                className={cn(
                  "hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition sm:inline-flex",
                  config.aceitando_pedidos
                    ? "border-success/30 bg-success/10 text-success hover:bg-success/15"
                    : "border-danger/30 bg-danger/10 text-danger hover:bg-danger/15",
                )}
              >
                {pausando ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : config.aceitando_pedidos ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {config.aceitando_pedidos ? "Pausar pedidos" : "Retomar pedidos"}
              </button>
            ) : null}
            {config ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] text-muted-foreground sm:inline-flex">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    aberto && config.aceitando_pedidos ? "bg-success" : "bg-muted-foreground",
                  )}
                />
                {rotuloAbertura(config, layout?.horarios ?? [], aberto)}
              </span>
            ) : null}
            <Link to="/" target="_blank" className="hidden sm:inline-flex">
              <Button variant="outline" size="sm">
                <ExternalLink className="h-3.5 w-3.5" /> Cardápio
              </Button>
            </Link>
            <button
              type="button"
              onClick={() => void sairAgora()}
              className="text-xs text-muted-foreground hover:text-foreground md:hidden"
            >
              Sair
            </button>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 md:px-8 md:py-9">
          {rotaBloqueada ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Abrindo seu painel...
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-border bg-background/96 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Navegação administrativa"
      >
        {mobileVisivel.map((item) => {
          const Icone = item.icone;
          const selecionado = ativo(item.to);
          return (
            <Link
              key={item.to}
              to={item.to as "/admin"}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px]",
                selecionado ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icone className="h-5 w-5" />
              {item.rotulo}
              {item.to === "/admin/pedidos" && novosPedidos > 0 ? (
                <span className="absolute right-2 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
                  {novosPedidos > 9 ? "9+" : novosPedidos}
                </span>
              ) : null}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMenuAberto(true)}
          className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] text-muted-foreground"
        >
          <Menu className="h-5 w-5" /> Mais
        </button>
      </nav>

      <Modal
        aberto={menuAberto}
        aoFechar={() => setMenuAberto(false)}
        titulo="Mais opções"
        largura="max-w-md"
      >
        <div className="space-y-5">
          {gruposVisiveis.map((grupo) => (
            <div key={grupo.rotulo}>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {grupo.rotulo}
              </p>
              <div className="grid gap-1">
                {grupo.itens.map((item) => {
                  const Icone = item.icone;
                  return (
                    <Link
                      key={item.to}
                      to={item.to as "/admin"}
                      onClick={() => setMenuAberto(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm",
                        ativo(item.to) ? "bg-primary/10 text-primary" : "hover:bg-secondary",
                      )}
                    >
                      <Icone className="h-4 w-4" /> {item.rotulo}
                      {item.to === "/admin/pedidos" && novosPedidos > 0 ? (
                        <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                          {novosPedidos}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="space-y-1 border-t border-border pt-3">
            <Link
              to="/"
              target="_blank"
              onClick={() => setMenuAberto(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-secondary"
            >
              <ExternalLink className="h-4 w-4" /> Ver cardápio
            </Link>
            <button
              type="button"
              onClick={() => void sairAgora()}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-danger hover:bg-danger/10"
            >
              <LogOut className="h-4 w-4" /> Sair da conta
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
