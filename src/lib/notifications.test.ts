import { describe, expect, it } from "vitest";
import { pedidoParaNotificar } from "./notifications";

describe("notificação de novos pedidos", () => {
  it("notifica pedido manual novo mesmo com pagamento pendente", () => {
    expect(
      pedidoParaNotificar({
        status: "novo",
        pagamento_provedor: "manual",
        status_pagamento: "pendente",
      }),
    ).toBe(true);
  });

  it("não notifica pedido online antes da confirmação do pagamento", () => {
    expect(
      pedidoParaNotificar({
        status: "novo",
        pagamento_provedor: "infinitepay",
        status_pagamento: "pendente",
      }),
    ).toBe(false);
  });

  it("notifica pedido online quando o pagamento é confirmado", () => {
    expect(
      pedidoParaNotificar({
        status: "novo",
        pagamento_provedor: "infinitepay",
        status_pagamento: "pago",
      }),
    ).toBe(true);
  });

  it("não notifica pedido que já saiu de novo", () => {
    expect(
      pedidoParaNotificar({
        status: "em_preparo",
        pagamento_provedor: "manual",
        status_pagamento: "pendente",
      }),
    ).toBe(false);
  });
});
