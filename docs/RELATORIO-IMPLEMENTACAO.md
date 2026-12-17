# Relat?rio de implementa??o ? DELIAVE EXPERIENCE

## Escopo entregue

- Projeto independente em `Deliave-Experience`, criado a partir da arquitetura do Bom Papo X?
  sem alterar o projeto original.
- Identidade Deliave (paleta carv?o, grafite, dourado, creme e madeira), logo oficial, favicon,
  Open Graph, textos e configura??o inicial da casa em Barreiras-BA.
- Banco isolado no projeto Supabase compartilhado com prefixo `deliave_`: 29 tabelas, tipos,
  fun??es, triggers, ?ndices, RLS, bucket `deliave-imagens` e Realtime.
- Permiss?es independentes para administrador, gerente, gar?om e cozinha.
- Reservas autom?ticas: p?gina p?blica `/reservar`, escolha de data/hor?rio/pessoas, c?digo de
  reserva, consulta, turnos, dura??o, capacidade por intervalo, bloqueios de data/hor?rio/mesa,
  confirma??o, cancelamento e reagendamento; controle de concorr?ncia com advisory lock e trigger.
- Mapa de mesas em tempo real com status livre, reservada, ocupada e bloqueada, capacidade,
  reserva associada e comanda ativa.
- Atendimento interno por gar?ons: abrir comanda, incluir produtos/combos, quantidade, ponto da
  carne, adicionais e observa??es, enviar ? cozinha, acompanhar prepara??o, entregar no sal?o e
  fechar comanda com pagamento registrado.
- Painel de cozinha em tempo real com novos, em preparo e prontos.
- Card?pio real da Deliave (14 categorias e 115 produtos) transcrito do PDF p?blico do card?pio
  da casa, com pre?os reais; revise os valores pelo painel antes de publicar.
- Painel administrativo com dashboard, card?pio, reservas, mesas, gar?ons, comandas, pedidos,
  cozinha, clientes, relat?rios, pagamentos, impress?o, avalia??es, configura??es, conta e equipe.
- Integra??o InfinitePay independente, com Edge Functions pr?prias e vari?veis `DELIAVE_*`,
  em modo n?o configurado at? o recebimento das credenciais oficiais.
- Documenta??o de migrations, opera??o, pagamentos, impress?o, publica??o e ativa??o futura.

## Valida??es executadas

- `npm run test:sql`: aplica todas as migrations em PostgreSQL (PGlite) e valida schema, pedidos,
  cupom, hist?rico, pagamentos, transi??o de gateway, impress?o, RLS, reservas, concorr?ncia,
  capacidade, bloqueios, mapa de mesas, comandas, cozinha, fechamento e pagamento de comanda.
- `npm test`: testes unit?rios do frontend.
- `npm run test:integrations`: testes de pagamentos/impress?o.
- `npm run typecheck`, `npm run lint` e `npm run build`.

## Passos manuais para ativar no ambiente compartilhado

1. Aplicar as migrations de `supabase/migrations/` no projeto Supabase compartilhado, na ordem.
2. Publicar as Edge Functions `deliave-*` e configurar (quando existirem) os segredos
   `DELIAVE_INFINITEPAY_*` em `supabase secrets`.
3. Criar o primeiro administrador e promover com `select public.deliave_promover_admin('email');`.
4. Ajustar Site URL/Redirect URLs da autentica??o para a URL publicada do projeto.
5. Cadastrar mesas, produtos, pre?os, contatos e demais dados reais pelo painel.
