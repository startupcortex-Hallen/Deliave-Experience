import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { moedaBRL } from "@/lib/format";
import { linkWhatsAppPedidos } from "@/lib/order-whatsapp";
import {
  lerSomNotificacao,
  ouvirSomNotificacao,
  pedidoParaNotificar,
  prepararAudioNotificacoes,
  tocarSomNotificacao,
} from "@/lib/notifications";
import { adminPedidosQuery, layoutPublicoQuery } from "@/lib/queries";

export function AlertaNovosPedidos() {
  const { data: pedidos } = useQuery(adminPedidosQuery);
  const { data: layout } = useQuery(layoutPublicoQuery);
  const [somAtivo, setSomAtivo] = useState(() => lerSomNotificacao());
  const notificados = useRef<Set<string> | null>(null);

  useEffect(() => ouvirSomNotificacao(setSomAtivo), []);

  useEffect(() => {
    const preparar = () => prepararAudioNotificacoes();
    const opcoes: AddEventListenerOptions = { once: true };
    window.addEventListener("pointerdown", preparar, opcoes);
    window.addEventListener("keydown", preparar, opcoes);
    return () => {
      window.removeEventListener("pointerdown", preparar);
      window.removeEventListener("keydown", preparar);
    };
  }, []);

  useEffect(() => {
    if (!pedidos) return;
    const elegiveis = pedidos.filter(pedidoParaNotificar);
    if (!notificados.current) {
      notificados.current = new Set(elegiveis.map((pedido) => pedido.id));
      return;
    }
    const novos = elegiveis.filter((pedido) => !notificados.current?.has(pedido.id));
    for (const pedido of elegiveis) notificados.current.add(pedido.id);
    if (!novos.length) return;

    if (somAtivo) tocarSomNotificacao();

    const linkWhats = linkWhatsAppPedidos(novos, layout?.configuracoes.whatsapp);
    const acao = linkWhats
      ? {
          label: "Avisar no WhatsApp",
          onClick: () => window.open(linkWhats, "_blank", "noopener,noreferrer"),
        }
      : undefined;

    const total = novos.reduce((soma, pedido) => soma + pedido.total, 0);
    const primeiro = novos[0];
    if (novos.length === 1) {
      const pagamento =
        primeiro.pagamento_provedor === "infinitepay" ? "Pago online" : "Pagamento na entrega";
      toast.success(`Novo pedido #${primeiro.numero}`, {
        description: `${primeiro.cliente_nome} • ${moedaBRL(total)} • ${pagamento}`,
        duration: 8000,
        action: acao,
      });
      return;
    }
    toast.success(`${novos.length} novos pedidos`, {
      description: `${moedaBRL(total)} no total • ${novos.map((pedido) => `#${pedido.numero}`).join(", ")}`,
      duration: 8000,
      action: acao,
    });
  }, [pedidos, somAtivo, layout?.configuracoes.whatsapp]);

  return null;
}
