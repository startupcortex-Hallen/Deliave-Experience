import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Mail, Phone, Plus, ReceiptText, Users } from "lucide-react";
import { AdminPageHeader, StatCard } from "@/components/admin/ui";
import { Badge, EstadoErro, EstadoVazio, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import {
  adminComandasQuery,
  adminFuncionariosQuery,
} from "@/lib/queries";
import { useRealtimeInvalidate } from "@/hooks/use-admin";
import { chaves } from "@/lib/queries";
import { horaBR, moedaBRL } from "@/lib/format";
import { useTitulo } from "@/lib/page-title";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/garcons")({
  component: GarconsPage,
});

const PAPEL_ROTULO: Record<string, string> = {
  admin: "Administrador",
  gerente: "Gerente",
  garcom: "Garçom",
  cozinha: "Cozinha",
};

function GarconsPage() {
  useTitulo("Garçons");
  const funcionariosQuery = useQuery(adminFuncionariosQuery);
  const comandasQuery = useQuery(adminComandasQuery);

  useRealtimeInvalidate(
    "deliave-admin-garcons",
    ["deliave_funcionarios", "deliave_comandas"],
    [chaves.adminFuncionarios, chaves.adminComandas],
  );

  const funcionarios = useMemo(() => funcionariosQuery.data ?? [], [funcionariosQuery.data]);
  const comandas = comandasQuery.data ?? [];
  const abertas = comandas.filter((comanda) => comanda.status === "aberta");
  const hoje = new Date().toISOString().slice(0, 10);
  const fechadasHoje = comandas.filter(
    (comanda) => comanda.status === "fechada" && comanda.fechada_em?.slice(0, 10) === hoje,
  );

  const garcons = useMemo(() => {
    const lista = funcionarios.filter((f) => f.papel === "garcom");
    const ids = new Set(lista.map((f) => f.usuario_id).filter(Boolean));
    for (const comanda of abertas) {
      if (comanda.garcom_id && !ids.has(comanda.garcom_id) && comanda.garcom_nome) {
        ids.add(comanda.garcom_id);
        lista.push({
          id: `comanda-${comanda.garcom_id}`,
          usuario_id: comanda.garcom_id,
          nome: comanda.garcom_nome,
          email: null,
          telefone: null,
          papel: "garcom",
          ativo: true,
          created_at: comanda.created_at,
          updated_at: comanda.updated_at,
        });
      }
    }
    return lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [funcionarios, abertas]);

  const erro = funcionariosQuery.error || comandasQuery.error;
  const carregando = funcionariosQuery.isLoading || comandasQuery.isLoading;

  if (erro) {
    return (
      <EstadoErro
        mensagem={erro instanceof Error ? erro.message : "Não foi possível carregar a equipe."}
        aoTentarNovamente={() => {
          void funcionariosQuery.refetch();
          void comandasQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        titulo="Garçons"
        descricao="Acompanhe os garçons em atividade, as comandas abertas por cada um e os atendimentos do dia."
        acao={
          <Link to="/admin/equipe">
            <Button>
              <Plus className="h-4 w-4" /> Gerenciar acessos
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          rotulo="Garçons cadastrados"
          valor={String(garcons.length)}
          detalhe={`${garcons.filter((g) => g.ativo).length} ativos`}
          icone={<Users className="h-4 w-4" />}
          destaque
        />
        <StatCard
          rotulo="Comandas abertas"
          valor={String(abertas.length)}
          detalhe="Em atendimento agora"
          icone={<ClipboardList className="h-4 w-4" />}
        />
        <StatCard
          rotulo="Em aberto (R$)"
          valor={moedaBRL(abertas.reduce((soma, c) => soma + c.total, 0))}
          detalhe="Total parcial das comandas abertas"
          icone={<ReceiptText className="h-4 w-4" />}
        />
        <StatCard
          rotulo="Fechadas hoje"
          valor={String(fechadasHoje.length)}
          detalhe={moedaBRL(fechadasHoje.reduce((soma, c) => soma + c.total, 0))}
          icone={<ReceiptText className="h-4 w-4" />}
        />
      </div>

      {carregando ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : garcons.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {garcons.map((garcom) => {
            const abertasDoGarcom = abertas.filter((c) => c.garcom_id === garcom.usuario_id);
            const fechadasDoGarcom = fechadasHoje.filter((c) => c.garcom_id === garcom.usuario_id);
            const totalAberto = abertasDoGarcom.reduce((soma, c) => soma + c.total, 0);
            const totalFechado = fechadasDoGarcom.reduce((soma, c) => soma + c.total, 0);
            return (
              <article
                key={garcom.id}
                className={cn(
                  "flex flex-col rounded-2xl border border-border bg-card p-4",
                  !garcom.ativo && "opacity-65",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-2xl leading-tight">{garcom.nome}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {PAPEL_ROTULO[garcom.papel] ?? garcom.papel}
                    </p>
                  </div>
                  <Badge cor={garcom.ativo ? "success" : "neutral"}>
                    {garcom.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                  {garcom.email ? (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-gold" /> {garcom.email}
                    </p>
                  ) : null}
                  {garcom.telefone ? (
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-gold" /> {garcom.telefone}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-xl border border-border bg-background/35 p-3">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                      Comandas abertas
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {abertasDoGarcom.length}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{moedaBRL(totalAberto)}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-background/35 p-3">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                      Fechadas hoje
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {fechadasDoGarcom.length}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{moedaBRL(totalFechado)}</p>
                  </div>
                </div>

                {abertasDoGarcom.length ? (
                  <ul className="mt-3 space-y-1.5">
                    {abertasDoGarcom.slice(0, 4).map((comanda) => (
                      <li
                        key={comanda.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/30 px-3 py-1.5 text-xs"
                      >
                        <span className="truncate">
                          Comanda #{comanda.numero} •{" "}
                          {comanda.mesa_nome || "Mesa"} • {horaBR(comanda.aberta_em)}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-gold">
                          {moedaBRL(comanda.total)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                    Nenhuma comanda aberta neste momento.
                  </p>
                )}

                <div className="mt-4 flex items-center justify-end border-t border-border pt-3">
                  <Link to="/admin/comandas">
                    <Button size="sm" variant="outline">
                      <ClipboardList className="h-3.5 w-3.5" /> Ir para comandas
                    </Button>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EstadoVazio
          titulo="Nenhum garçom cadastrado"
          descricao="Crie um acesso com o papel Garçom em Equipe para que ele possa atender as mesas e abrir comandas."
          icone={<Users className="h-6 w-6" />}
          acao={
            <Link to="/admin/equipe">
              <Button>
                <Plus className="h-4 w-4" /> Gerenciar acessos
              </Button>
            </Link>
          }
        />
      )}
    </div>
  );
}
