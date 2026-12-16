import { describe, expect, it } from "vitest";
import { linkWhatsAppPedido, linkWhatsAppPedidos, mensagemPedidoWhatsApp } from "./order-whatsapp";
import type { Pedido } from "./types";

const pedido = {
  id: "pedido-1",
  numero: 123,
  cliente_nome: "Maria",
  cliente_telefone: "(37) 99999-9999",
  modalidade: "delivery",
  endereco: "Rua A",
  numero_endereco: "45",
  bairro: "Centro",
  cidade: "Arcos",
  forma_pagamento: "dinheiro",
  troco_para: 100,
  status: "novo",
  status_pagamento: "pendente",
  pagamento_provedor: "manual",
  pagamento_online_tipo: null,
  total: 75,
  observacoes: "Sem cebola",
  itens: [
    {
      id: "item-1",
      pedido_id: "pedido-1",
      produto_id: null,
      combo_id: null,
      nome: "Combo Casal",
      preco_unitario: 75,
      quantidade: 1,
      adicionais: [{ id: "adicional-1", nome: "Bacon", preco: 5 }],
      observacao: null,
      created_at: "2026-12-03T12:00:00Z",
    },
  ],
} as unknown as Pedido;

describe("mensagem de pedido para WhatsApp", () => {
  it("resume pedido com pagamento na entrega", () => {
    const mensagem = mensagemPedidoWhatsApp(pedido);
    expect(mensagem).toContain("*NOVO PEDIDO #123*");
    expect(mensagem).toContain("Dinheiro");
    expect(mensagem).toContain("troco para");
    expect(mensagem).toContain("100,00");
    expect(mensagem).toContain("Pagamento na entrega");
    expect(mensagem).toContain("1x Combo Casal + Bacon");
    expect(mensagem).toContain("Rua A, 45 - Centro, Arcos");
    expect(mensagem).toContain("75,00");
    expect(mensagem).toContain("Sem cebola");
  });

  it("indica pagamento online confirmado", () => {
    const mensagem = mensagemPedidoWhatsApp({
      ...pedido,
      forma_pagamento: "pix",
      troco_para: null,
      pagamento_provedor: "infinitepay",
      pagamento_online_tipo: "pix",
      status_pagamento: "pago",
    });
    expect(mensagem).toContain("PIX online (InfinitePay) • Pago online");
  });
});

describe("link de WhatsApp do pedido", () => {
  it("codifica a mensagem e usa o número da empresa", () => {
    const link = linkWhatsAppPedido(pedido, "(37) 99999-9999");
    expect(link).toMatch(/^https:\/\/wa\.me\/5537999999999\?text=/);
    expect(decodeURIComponent(link?.split("text=")[1] ?? "")).toBe(mensagemPedidoWhatsApp(pedido));
  });

  it("retorna null sem número configurado", () => {
    expect(linkWhatsAppPedido(pedido, null)).toBeNull();
    expect(linkWhatsAppPedido(pedido, "123")).toBeNull();
  });

  it("junta vários pedidos em uma mensagem", () => {
    const segundo = { ...pedido, id: "pedido-2", numero: 124 };
    const link = linkWhatsAppPedidos([pedido, segundo], "37999999999");
    const texto = decodeURIComponent(link?.split("text=")[1] ?? "");
    expect(texto).toContain("*2 NOVOS PEDIDOS*");
    expect(texto).toContain("#123");
    expect(texto).toContain("#124");
  });
});
