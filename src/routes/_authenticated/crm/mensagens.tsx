import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, EstadoErro, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  carregarCrmTemplates,
  excluirCrmTemplate,
  salvarCrmTemplate,
  type CrmTemplate,
} from "@/lib/crm-extra";
import { useTitulo } from "@/lib/page-title";

export const Route = createFileRoute("/_authenticated/crm/mensagens")({
  component: CrmMensagensPage,
});

const VARIAVEIS = ["{{nome}}", "{{codigo}}", "{{data}}", "{{hora}}", "{{pessoas}}", "{{mesa}}", "{{status}}", "{{pedido}}", "{{total}}"];

type FormTemplate = {
  id?: string;
  nome: string;
  canal: "whatsapp" | "email";
  assunto: string;
  corpo: string;
  ativo: boolean;
};

function CrmMensagensPage() {
  useTitulo("CRM — Mensagens e modelos");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["crm", "templates"], queryFn: carregarCrmTemplates });
  const [form, setForm] = useState<FormTemplate | null>(null);
  const [salvando, setSalvando] = useState(false);
  const templates = q.data ?? [];

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: ["crm", "templates"] });
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (form.nome.trim().length < 2) return toast.error("Informe o nome do modelo.");
    if (form.corpo.trim().length < 2) return toast.error("Escreva o corpo da mensagem.");
    setSalvando(true);
    try {
      await salvarCrmTemplate({
        id: form.id,
        nome: form.nome,
        canal: form.canal,
        assunto: form.canal === "email" ? form.assunto : null,
        corpo: form.corpo,
        ativo: form.ativo,
      });
      toast.success(form.id ? "Modelo atualizado." : "Modelo criado.");
      setForm(null);
      await invalidar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar o modelo.");
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (t: CrmTemplate) => {
    if (!window.confirm(`Excluir o modelo "${t.nome}"?`)) return;
    try {
      await excluirCrmTemplate(t.id);
      toast.success("Modelo excluído.");
      await invalidar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir o modelo.");
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">CRM · Comunicação</p>
          <h1 className="mt-1 text-4xl leading-tight sm:text-5xl">Mensagens & modelos</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Modelos de WhatsApp e e-mail com variáveis dinâmicas para confirmações, lembretes de
            reserva, pós-pedido e retorno de clientes.
          </p>
        </div>
        <Button onClick={() => setForm({ nome: "", canal: "whatsapp", assunto: "", corpo: "", ativo: true })}>
          <Plus className="h-4 w-4" /> Novo modelo
        </Button>
      </header>

      <div className="rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Variáveis disponíveis</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {VARIAVEIS.map((v) => (
            <code key={v} className="rounded-md border border-border bg-background/50 px-2 py-1 text-[11px] text-gold">{v}</code>
          ))}
        </div>
      </div>

      {q.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-44 rounded-2xl" />)}</div>
      ) : q.error ? (
        <EstadoErro mensagem={q.error instanceof Error ? q.error.message : "Não foi possível carregar os modelos."} aoTentarNovamente={() => void q.refetch()} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {templates.map((t) => (
            <article key={t.id} className="flex flex-col rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                    {t.nome}
                    <Badge cor={t.canal === "whatsapp" ? "success" : "accent"}>
                      {t.canal === "whatsapp" ? <MessageCircle className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                      {t.canal === "whatsapp" ? "WhatsApp" : "E-mail"}
                    </Badge>
                    {!t.ativo ? <Badge cor="neutral">Inativo</Badge> : null}
                  </p>
                  {t.assunto ? <p className="mt-1 text-xs text-muted-foreground">Assunto: {t.assunto}</p> : null}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label={`Editar ${t.nome}`}
                    onClick={() => setForm({ id: t.id, nome: t.nome, canal: t.canal, assunto: t.assunto ?? "", corpo: t.corpo, ativo: t.ativo })}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Excluir ${t.nome}`}
                    onClick={() => void excluir(t)}
                    className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-3 flex-1 whitespace-pre-wrap rounded-xl border border-border bg-background/35 p-3 text-sm text-muted-foreground">
                {t.corpo}
              </p>
            </article>
          ))}
        </div>
      )}

      <Modal
        aberto={Boolean(form)}
        aoFechar={() => {
          if (!salvando) setForm(null);
        }}
        titulo={form?.id ? "Editar modelo" : "Novo modelo"}
        descricao="Use as variáveis para personalizar automaticamente por cliente, reserva ou pedido."
        largura="max-w-2xl"
      >
        {form ? (
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome do modelo" obrigatorio value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
              <Select label="Canal" value={form.canal} onChange={(e) => setForm({ ...form, canal: e.target.value as "whatsapp" | "email" })}>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">E-mail</option>
              </Select>
            </div>
            {form.canal === "email" ? (
              <Input label="Assunto do e-mail" value={form.assunto} onChange={(e) => setForm({ ...form, assunto: e.target.value })} />
            ) : null}
            <Textarea
              label="Mensagem"
              obrigatorio
              className="min-h-[140px]"
              value={form.corpo}
              onChange={(e) => setForm({ ...form, corpo: e.target.value })}
              placeholder="Olá {{nome}}! Sua reserva {{codigo}} está marcada para {{data}} às {{hora}}."
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} className="h-4 w-4 accent-[#B18A4A]" />
              Modelo ativo
            </label>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setForm(null)} disabled={salvando}>Cancelar</Button>
              <Button type="submit" carregando={salvando}>{form.id ? "Salvar alterações" : "Criar modelo"}</Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
