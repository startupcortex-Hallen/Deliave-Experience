import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import {
  carregarCrmEtapas,
  carregarCrmEtiquetas,
  excluirCrmEtapa,
  excluirCrmEtiqueta,
  salvarCrmEtapa,
  salvarCrmEtiqueta,
  type CrmEtapa,
  type CrmEtiqueta,
} from "@/lib/crm";
import { useTitulo } from "@/lib/page-title";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/configuracoes")({
  component: CrmConfigPage,
});

type FormEtapa = {
  id?: string;
  nome: string;
  cor: string;
  ordem: string;
  tipo: "aberto" | "ganho" | "perdido";
  ativo: boolean;
};
type FormEtiqueta = { id?: string; nome: string; cor: string };

function CrmConfigPage() {
  useTitulo("CRM — Configurações");
  const qc = useQueryClient();
  const etapasQuery = useQuery({ queryKey: ["crm", "etapas"], queryFn: carregarCrmEtapas });
  const etiquetasQuery = useQuery({ queryKey: ["crm", "etiquetas"], queryFn: carregarCrmEtiquetas });
  const [formEtapa, setFormEtapa] = useState<FormEtapa | null>(null);
  const [formEtiqueta, setFormEtiqueta] = useState<FormEtiqueta | null>(null);
  const [salvandoEtapa, setSalvandoEtapa] = useState(false);
  const [salvandoEtiqueta, setSalvandoEtiqueta] = useState(false);

  const etapas = etapasQuery.data ?? [];
  const etiquetas = etiquetasQuery.data ?? [];

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: ["crm"] });
  };

  const salvarEtapa = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formEtapa) return;
    if (formEtapa.nome.trim().length < 2) return toast.error("Informe o nome da etapa.");
    setSalvandoEtapa(true);
    try {
      await salvarCrmEtapa({
        id: formEtapa.id,
        nome: formEtapa.nome,
        cor: formEtapa.cor,
        ordem: Number(formEtapa.ordem) || 0,
        tipo: formEtapa.tipo,
        ativo: formEtapa.ativo,
      });
      toast.success(formEtapa.id ? "Etapa atualizada." : "Etapa criada.");
      setFormEtapa(null);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a etapa.");
    } finally {
      setSalvandoEtapa(false);
    }
  };

  const excluirEtapa = async (etapa: CrmEtapa) => {
    if (!window.confirm(`Excluir a etapa "${etapa.nome}"? Só é possível se não houver negócios nela.`)) {
      return;
    }
    try {
      await excluirCrmEtapa(etapa.id);
      toast.success("Etapa excluída.");
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir a etapa.");
    }
  };

  const salvarEtiqueta = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formEtiqueta) return;
    if (formEtiqueta.nome.trim().length < 1) return toast.error("Informe o nome da etiqueta.");
    setSalvandoEtiqueta(true);
    try {
      await salvarCrmEtiqueta({
        id: formEtiqueta.id,
        nome: formEtiqueta.nome,
        cor: formEtiqueta.cor,
      });
      toast.success(formEtiqueta.id ? "Etiqueta atualizada." : "Etiqueta criada.");
      setFormEtiqueta(null);
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a etiqueta.");
    } finally {
      setSalvandoEtiqueta(false);
    }
  };

  const excluirEtiqueta = async (etiqueta: CrmEtiqueta) => {
    if (!window.confirm(`Excluir a etiqueta "${etiqueta.nome}"? Ela será removida dos clientes.`)) {
      return;
    }
    try {
      await excluirCrmEtiqueta(etiqueta.id);
      toast.success("Etiqueta excluída.");
      await invalidar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir a etiqueta.");
    }
  };

  if (etapasQuery.error || etiquetasQuery.error) {
    return (
      <EstadoErro
        mensagem="Não foi possível carregar as configurações do CRM."
        aoTentarNovamente={() => {
          void etapasQuery.refetch();
          void etiquetasQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">CRM · Configurações</p>
        <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Configurações do CRM</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Personalize as etapas do funil e as etiquetas de clientes. As demais configurações do
          estabelecimento continuam no painel administrativo.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Link to="/admin/configuracoes" className="text-gold underline underline-offset-4">
            Configurações da loja
          </Link>
          <span className="text-muted-foreground">•</span>
          <Link to="/admin/equipe" className="text-gold underline underline-offset-4">
            Equipe e acessos
          </Link>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Pipeline</p>
              <h2 className="mt-1 text-2xl">Etapas do funil</h2>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setFormEtapa({
                  nome: "",
                  cor: "#B18A4A",
                  ordem: String((etapas[etapas.length - 1]?.ordem ?? 0) + 1),
                  tipo: "aberto",
                  ativo: true,
                });
              }}
            >
              <Plus className="h-4 w-4" /> Nova etapa
            </Button>
          </div>

          {formEtapa ? (
            <form
              onSubmit={salvarEtapa}
              className="mt-4 space-y-3 rounded-2xl border border-primary/30 bg-primary/[0.04] p-4"
            >
              <p className="text-sm font-semibold">
                {formEtapa.id ? "Editar etapa" : "Nova etapa do funil"}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Nome"
                  obrigatorio
                  value={formEtapa.nome}
                  onChange={(event) => setFormEtapa({ ...formEtapa, nome: event.target.value })}
                  placeholder="Ex.: Em negociação"
                />
                <div className="grid grid-cols-[1fr_84px] gap-2">
                  <Input
                    label="Cor (hex)"
                    value={formEtapa.cor}
                    onChange={(event) => setFormEtapa({ ...formEtapa, cor: event.target.value })}
                  />
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-muted-foreground">Amostra</span>
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(formEtapa.cor) ? formEtapa.cor : "#B18A4A"}
                      onChange={(event) => setFormEtapa({ ...formEtapa, cor: event.target.value.toUpperCase() })}
                      className="h-11 w-full cursor-pointer rounded-lg border border-input bg-card p-1"
                      aria-label="Escolher cor"
                    />
                  </div>
                </div>
                <Select
                  label="Tipo de etapa"
                  value={formEtapa.tipo}
                  onChange={(event) =>
                    setFormEtapa({ ...formEtapa, tipo: event.target.value as FormEtapa["tipo"] })
                  }
                >
                  <option value="aberto">Aberta (em andamento)</option>
                  <option value="ganho">Ganho (fechamento positivo)</option>
                  <option value="perdido">Perdido (fechamento negativo)</option>
                </Select>
                <Input
                  label="Ordem"
                  type="number"
                  value={formEtapa.ordem}
                  onChange={(event) => setFormEtapa({ ...formEtapa, ordem: event.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={formEtapa.ativo}
                  onChange={(event) => setFormEtapa({ ...formEtapa, ativo: event.target.checked })}
                  className="h-4 w-4 accent-[#B18A4A]"
                />
                Etapa ativa no funil
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setFormEtapa(null)} disabled={salvandoEtapa}>
                  Cancelar
                </Button>
                <Button type="submit" carregando={salvandoEtapa}>
                  {formEtapa.id ? "Salvar etapa" : "Criar etapa"}
                </Button>
              </div>
            </form>
          ) : null}

          <div className="mt-4 space-y-2">
            {etapasQuery.isLoading ? <Skeleton className="h-48 rounded-xl" /> : null}
            {etapas.map((etapa) => (
              <div
                key={etapa.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/35 px-3 py-2.5",
                  !etapa.ativo && "opacity-55",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: etapa.cor }}
                  />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {etapa.nome}
                      <Badge
                        cor={etapa.tipo === "ganho" ? "success" : etapa.tipo === "perdido" ? "danger" : "neutral"}
                      >
                        {etapa.tipo === "ganho" ? "Ganho" : etapa.tipo === "perdido" ? "Perdido" : "Aberta"}
                      </Badge>
                      {!etapa.ativo ? <Badge cor="neutral">Inativa</Badge> : null}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Ordem {etapa.ordem}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setFormEtapa({
                        id: etapa.id,
                        nome: etapa.nome,
                        cor: etapa.cor,
                        ordem: String(etapa.ordem),
                        tipo: etapa.tipo,
                        ativo: etapa.ativo,
                      })
                    }
                    aria-label={`Editar ${etapa.nome}`}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void excluirEtapa(etapa)}
                    aria-label={`Excluir ${etapa.nome}`}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Segmentação</p>
              <h2 className="mt-1 text-2xl">Etiquetas de clientes</h2>
            </div>
            <Button
              size="sm"
              onClick={() => setFormEtiqueta({ nome: "", cor: "#B18A4A" })}
            >
              <Tags className="h-4 w-4" /> Nova etiqueta
            </Button>
          </div>

          {formEtiqueta ? (
            <form onSubmit={salvarEtiqueta} className="mt-4 space-y-3 rounded-2xl border border-primary/30 bg-primary/[0.04] p-4">
              <p className="text-sm font-semibold">
                {formEtiqueta.id ? "Editar etiqueta" : "Nova etiqueta"}
              </p>
              <Input
                label="Nome"
                obrigatorio
                value={formEtiqueta.nome}
                onChange={(event) => setFormEtiqueta({ ...formEtiqueta, nome: event.target.value })}
                placeholder="Ex.: Cliente VIP, Aniversariante, Evento"
              />
              <div className="grid grid-cols-[1fr_84px] gap-2">
                <Input
                  label="Cor (hex)"
                  value={formEtiqueta.cor}
                  onChange={(event) => setFormEtiqueta({ ...formEtiqueta, cor: event.target.value })}
                />
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-muted-foreground">Amostra</span>
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(formEtiqueta.cor) ? formEtiqueta.cor : "#B18A4A"}
                    onChange={(event) =>
                      setFormEtiqueta({ ...formEtiqueta, cor: event.target.value.toUpperCase() })
                    }
                    className="h-11 w-full cursor-pointer rounded-lg border border-input bg-card p-1"
                    aria-label="Escolher cor"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setFormEtiqueta(null)} disabled={salvandoEtiqueta}>
                  Cancelar
                </Button>
                <Button type="submit" carregando={salvandoEtiqueta}>
                  {formEtiqueta.id ? "Salvar etiqueta" : "Criar etiqueta"}
                </Button>
              </div>
            </form>
          ) : null}

          <div className="mt-4 space-y-2">
            {etiquetasQuery.isLoading ? <Skeleton className="h-32 rounded-xl" /> : null}
            {etiquetas.map((etiqueta) => (
              <div
                key={etiqueta.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/35 px-3 py-2.5"
              >
                <span
                  className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium"
                  style={{ backgroundColor: `${etiqueta.cor}22`, color: etiqueta.cor }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: etiqueta.cor }} />
                  {etiqueta.nome}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFormEtiqueta({ id: etiqueta.id, nome: etiqueta.nome, cor: etiqueta.cor })}
                    aria-label={`Editar ${etiqueta.nome}`}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void excluirEtiqueta(etiqueta)}
                    aria-label={`Excluir ${etiqueta.nome}`}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {!etiquetasQuery.isLoading && !etiquetas.length ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground">
                Nenhuma etiqueta criada. Use etiquetas para segmentar clientes (VIP, eventos,
                aniversariantes etc.).
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
