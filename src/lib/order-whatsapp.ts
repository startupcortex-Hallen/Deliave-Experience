import { linkWhatsApp } from "./contact";
import { moedaBRL } from "./format";
import { MODALIDADE_LABEL, STATUS_LABEL } from "./order-status";
import { metodoPagamentoLabel } from "./payment-status";
import type { Pedido } from "./types";

function enderecoDoPedido(pedido: Pedido): string {
  if (pedido.modalidade !== "delivery") return "Retirada no local";
  const rua = [pedido.endereco, pedido.numero_endereco].filter(Boolean).join(", ");
  const bairro = pedido.bairro ? ` - ${pedido.bairro}` : "";
  const cidade = pedido.cidade ? `, ${pedido.cidade}` : "";
  return `${rua}${bairro}${cidade}` || "Endereço não informado";
}

function situacaoPagamento(pedido: Pedido): string {
  if (pedido.pagamento_provedor === "infinitepay") {
    return pedido.status_pagamento === "pago" ? "Pago online" : "Aguardando confirmação online";
  }
  if (pedido.forma_pagamento === "pix") return "Comprovante pelo WhatsApp";
  return "Pagamento na entrega";
}

export function mensagemPedidoWhatsApp(pedido: Pedido): string {
  const metodo = metodoPagamentoLabel(
    pedido.forma_pagamento,
    pedido.pagamento_provedor,
    pedido.pagamento_online_tipo,
  );
  const troco =
    pedido.pagamento_provedor !== "infinitepay" &&
    pedido.forma_pagamento === "dinheiro" &&
    pedido.troco_para
      ? ` (troco para ${moedaBRL(pedido.troco_para)})`
      : "";
  const itens = pedido.itens.map((item) => {
    const adicionais = item.adicionais.length
      ? ` + ${item.adicionais.map((adicional) => adicional.nome).join(", ")}`
      : "";
    const observacao = item.observacao ? ` — ${item.observacao}` : "";
    return `• ${item.quantidade}x ${item.nome}${adicionais}${observacao}`;
  });
  const linhas = [
    `*NOVO PEDIDO #${pedido.numero}*`,
    `Situação: ${STATUS_LABEL[pedido.status]}`,
    `Pagamento: ${metodo}${troco} • ${situacaoPagamento(pedido)}`,
    `Cliente: ${pedido.cliente_nome} • ${pedido.cliente_telefone}`,
    `Modalidade: ${MODALIDADE_LABEL[pedido.modalidade]}`,
    `Endereço: ${enderecoDoPedido(pedido)}`,
    "",
    "*Itens:*",
    ...itens,
    "",
    `Total: *${moedaBRL(pedido.total)}*`,
  ];
  if (pedido.observacoes) linhas.push("", `Observações: ${pedido.observacoes}`);
  return linhas.join("\n");
}

export function linkWhatsAppPedidos(
  pedidos: Pedido[],
  numero: string | null | undefined,
): string | null {
  const base = linkWhatsApp(numero);
  if (!base || !pedidos.length) return null;
  const mensagem =
    pedidos.length === 1
      ? mensagemPedidoWhatsApp(pedidos[0])
      : `*${pedidos.length} NOVOS PEDIDOS*\n\n${pedidos
          .map((pedido) => mensagemPedidoWhatsApp(pedido))
          .join("\n\n---\n\n")}`;
  return `${base}?text=${encodeURIComponent(mensagem)}`;
}

export function linkWhatsAppPedido(
  pedido: Pedido,
  numero: string | null | undefined,
): string | null {
  return linkWhatsAppPedidos([pedido], numero);
}
