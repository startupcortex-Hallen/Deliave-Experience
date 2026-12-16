# InfinitePay — integração da DELIAVE EXPERIENCE

Integração **independente** da Deliave Experience, preparada a partir da arquitetura já validada
no projeto base, sem reutilizar credenciais do Bom Papo Xá e sem realizar transações reais
enquanto a nova chave não existir.

## Estado atual: não configurado

- `deliave_pagamento_config.infinitepay_ativo` nasce `false`.
- Nenhuma chave de API, handle ou segredo real está no repositório.
- O frontend nunca lê nem envia segredos do gateway.
- O painel **Admin > Pagamentos** consulta `deliave-infinitepay-admin-status` e exibe quais
  variáveis `DELIAVE_*` estão ausentes, sem mostrar valores.
- Sem credenciais, qualquer tentativa de criar checkout é recusada com segurança.

## Arquitetura

| Item | Implementação |
| --- | --- |
| Criação do checkout | `POST https://api.checkout.infinitepay.io/links` |
| Consulta do pagamento | `POST https://api.checkout.infinitepay.io/payment_check` |
| Retorno do cliente | `redirect_url` para `.../Deliave-Experience/pedido?id=...&token=...` |
| Confirmação | Webhook reconsulta obrigatoriamente `/payment_check` antes de aprovar |
| Ambientes | A InfinitePay não possui sandbox; links gerados são reais |
| Webhook | Sem assinatura HMAC; validação por `order_nsu`/`transaction_nsu`/`slug`/valor + reconsulta |
| Link | Expira em 30 minutos, pagamento único, PIX e cartão de crédito |

O valor enviado ao gateway é sempre calculado no servidor a partir do pedido gravado no banco.
O frontend apenas inicia o checkout e exibe o status retornado.

### Arquivos

Frontend:

- `src/lib/online-payments.ts` — chamadas às Edge Functions `deliave-infinitepay-*`.
- `src/lib/payment-status.ts` — rótulos e regras de apresentação.
- `src/components/menu/CartDrawer.tsx` — opção de pagamento online e criação do link.
- `src/routes/pedido.tsx` — status real, abertura do checkout, comprovante e sincronização.
- `src/routes/_authenticated/admin/pagamentos.tsx` — configuração, teste de comunicação,
  webhook e eventos.

Edge Functions (nomes próprios da Deliave, não sobrescrevem as do Bom Papo Xá):

- `supabase/functions/deliave-infinitepay-create-payment/index.ts`
- `supabase/functions/deliave-infinitepay-sync-payment/index.ts`
- `supabase/functions/deliave-infinitepay-webhook/index.ts`
- `supabase/functions/deliave-infinitepay-admin-status/index.ts`
- `supabase/functions/_shared/infinitepay-api.mjs`
- `supabase/functions/_shared/infinitepay-core.mjs`
- `supabase/functions/_shared/infinitepay-core.test.mjs`
- `supabase/functions/_shared/payment-service.mjs`
- `supabase/functions/_shared/supabase-admin.mjs`
- `supabase/functions/_shared/http.mjs`

Banco (prefixo `deliave_`):

- `deliave_pagamento_config`, `deliave_pagamentos`, `deliave_pagamento_eventos`,
  `deliave_webhooks_processados`.
- RPC pública `deliave_pagamento_publico()`.
- `deliave_get_pedido()` devolve o resumo do pagamento online.
- Pagamentos de comanda também são registrados em `deliave_pagamentos` com `comanda_id`,
  `provedor = 'manual'`, `origem = 'comanda'`.

## Variáveis de ambiente (server-side)

Arquivo de exemplo: `supabase/.env.example` (não versionar `supabase/.env`).

```env
DELIAVE_INFINITEPAY_HANDLE=
DELIAVE_INFINITEPAY_API_KEY=
DELIAVE_APP_PUBLIC_URL=https://startupcortex-hallen.github.io/Deliave-Experience
# Opcional; se vazio usa SUPABASE_URL + /functions/v1/deliave-infinitepay-webhook
DELIAVE_INFINITEPAY_WEBHOOK_URL=
```

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são injetados pelo runtime das Edge Functions e nunca
vão para o frontend. O nome próprio `DELIAVE_*` garante que credenciais do Bom Papo Xá não sejam
reaproveitadas por engano.

## Quando a nova chave oficial for criada

1. No app InfinitePay, copie a **InfiniteTag** (sem `$`) e crie a **API Key** (`inchk_...`) da
   conta da Deliave.
2. Crie `supabase/.env` a partir de `supabase/.env.example` e preencha
   `DELIAVE_INFINITEPAY_HANDLE` e `DELIAVE_INFINITEPAY_API_KEY` (e `DELIAVE_APP_PUBLIC_URL`).
3. Aplique os segredos:

```bash
supabase secrets set --env-file supabase/.env
```

4. Publique as funções (o `supabase/config.toml` já define `verify_jwt = false` para as quatro,
   que validam internamente JWT administrativo, token privado do pedido ou reconsulta no webhook):

```bash
supabase functions deploy deliave-infinitepay-create-payment
supabase functions deploy deliave-infinitepay-sync-payment
supabase functions deploy deliave-infinitepay-webhook
supabase functions deploy deliave-infinitepay-admin-status
```

5. Aplique as migrations (se ainda não aplicadas) e publique o frontend.
6. No painel **Admin > Pagamentos**, rode o teste de comunicação e só então ative a chave
   "InfinitePay ativo". Não é necessário reconstruir o sistema: a ativação é uma configuração de
   banco + segredos das funções.

## Webhook

Cada link criado envia:

```json
{
  "webhook": {
    "url": "https://<PROJECT_REF>.supabase.co/functions/v1/deliave-infinitepay-webhook",
    "events": ["paid", "settled", "canceled", "refunded", "payment_failed"]
  }
}
```

A URL pode ser sobrescrita por `DELIAVE_INFINITEPAY_WEBHOOK_URL`. Como não há assinatura HMAC:

1. O payload é validado (`order_nsu`, `transaction_nsu`, `slug`, valor).
2. O backend chama `POST /payment_check` antes de mudar o pedido.
3. Somente `paid: true` com valor compatível aprova o pedido.
4. Eventos duplicados são ignorados por `evento_key`.
5. Falha de rede na consulta retorna 500 para retentativa; divergência de valor/recurso
   desconhecido é registrada e retorna 200.

## Limitações conhecidas

- Sem checkout transparente, QR Code próprio ou tokenização de cartão.
- Sem reembolso/cancelamento pela API (use o app/conta InfinitePay).
- Sem split, assinatura ou cobrança recorrente.
- Sem sandbox: homologação usa compras reais de baixo valor e estorno pelo app.

## Testes

`npm run test:integrations` cobre normalização de eventos/valores, payload do Checkout Integrado,
validação de link, interpretação de pagamento aprovado, extração de webhook e não vazamento da API
Key em mensagens de erro. `npm run test:sql` cobre pagamento manual de comanda, ativação pública do
gateway e bloqueio de confirmação manual indevida.
