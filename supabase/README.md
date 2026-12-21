# Supabase — DELIAVE EXPERIENCE

## Isolamento por loja

Este projeto usa o projeto Supabase da Deliave (`kybqgnghxeyahdsgzvlx`) e todos os objetos
criados pela Deliave usam o prefixo `deliave_`:

- tabelas `deliave_*`
- tipos `deliave_*`
- funções `deliave_*`
- triggers `deliave_tg_*`
- índices `deliave_*_idx`
- políticas RLS com nomes prefixados
- bucket `deliave-imagens`

Nenhuma migration altera, renomeia ou remove tabelas, funções ou políticas do Bom Papo Xá. Os
dados de cada loja ficam separados por prefixo, RLS e funções próprias. A `service_role` nunca é
usada no frontend.

## Migrations (aplicar na ordem)

| Migration | Finalidade |
| --- | --- |
| `202611170001_deliave.sql` | Schema base Deliave (perfis, configurações, horários, categorias, produtos, adicionais, combos, banners, cupons, pedidos, itens, histórico, avaliações), RPCs públicas, RLS, bucket `deliave-imagens`, configuração inicial (nome, cidade/UF, endereço público, Instagram, cores, categorias estruturais, horários e banner). |
| `202611170002_deliave_endereco_mapa.sql` | Coordenadas de entrega nos pedidos e atualização de `place_order`/`get_pedido`. |
| `202611170003_deliave_tipografia_cinema.sql` | Libera `bebas_figtree` como tipografia configurável. |
| `202611170004_deliave_combos_configuraveis.sql` | Tabelas `deliave_combo_grupos` e `deliave_combo_opcoes` e políticas. |
| `202611180001_deliave_pagamentos_impressao.sql` | `deliave_pagamento_config`, `deliave_pagamentos`, `deliave_pagamento_eventos`, `deliave_webhooks_processados`, `deliave_impressoras`, `deliave_fila_impressao`, triggers de fila e RPCs de impressoras. |
| `202611190001_deliave_infinitepay.sql` | Transição idempotente para InfinitePay: neutraliza campos do gateway, renomeia colunas para `gateway_*`, `checkout_url`, `receipt_url`, recria RPCs e mantém pagamentos pagos. |
| `202611220001_deliave_protege_pagamento_online.sql` | Trigger que impede confirmação manual de pagamento online por usuário autenticado. |
| `202612030001_deliave_crud_admin.sql` | Múltiplos turnos de funcionamento por dia, resposta do estabelecimento em avaliações, estoque por produto com baixa automática e devolução ao cancelar. |
| `202612160001_deliave_experiencia.sql` | **Reservas, mapa de mesas, comandas, garçons, cozinha e permissões**: novos papéis, funções de permissão, novas tabelas, extensões em pedidos/itens/pagamentos, RPCs de reserva e atendimento, RLS, Realtime, turnos iniciais de reserva e dados públicos atualizados. |
| `202612170001_deliave_cardapio_real.sql` | **Cardápio real da Deliave**: substitui o catálogo estrutural inicial por 14 categorias e 115 produtos reais transcritos do PDF público `CARDÁPIO_Deliave Meat House.pdf` (ficha pública do restaurante em `restaurantguru.com.br/Deliave-Barreiras/menu`), com preços do material. Execute apenas em instalação nova antes de editar o cardápio pelo painel; revise os preços antes de publicar. |
| `202612170002_deliave_crm.sql` | **Modo CRM (Deliave CRM)**: tabelas `deliave_crm_etapas`, `deliave_crm_negocios`, `deliave_crm_atividades`, `deliave_crm_notas`, `deliave_crm_etiquetas`, `deliave_crm_contato_etiquetas`; 6 etapas iniciais; RLS exclusiva para administrador/gerente; RPC `deliave_crm_dashboard()` para o dashboard de relacionamento + operação; Realtime; não altera objetos existentes. |
| `202612180001_deliave_estoque_crm_avancado.sql` | **Estoque avançado + CRM fase 2**: `deliave_estoque_movimentacoes`, baixa/restauração de estoque de componentes de combos, RPC `deliave_ajustar_estoque`, integração automática reserva/pedido → negócio + tarefa de follow-up, `deliave_crm_templates`, `deliave_crm_metas`, motivo de perda, forecast/meta no dashboard. |

### Como aplicar

1. Abra o projeto `kybqgnghxeyahdsgzvlx` no Supabase.
2. Em **SQL Editor**, execute os arquivos de `supabase/migrations/` na ordem dos nomes (ou use
   `supabase db push` com o projeto vinculado e credencial administrativa).
3. Confira em **Table Editor** as tabelas `deliave_*` (29 tabelas) e em **Storage** o bucket
   `deliave-imagens`.
4. Publique as Edge Functions com os nomes próprios da Deliave (veja abaixo).
5. Em **Authentication > URL Configuration**, configure Site URL e Redirect URLs do frontend
   Deliave (`.../Deliave-Experience/` e `.../Deliave-Experience/redefinir-senha`).

O arquivo `scripts/validate-sql.mjs` aplica todas as migrations em PostgreSQL (PGlite) e testa
pedidos, cupom, histórico, pagamentos, transição de gateway, impressão, reservas, concorrência,
bloqueios, mapa de mesas, comandas, cozinha, fechamento, pagamento de comanda e RLS por papel
(`npm run test:sql`).

## Tabelas Deliave (29)

### Cardápio e loja

- `deliave_configuracoes` — identidade, contato, endereço, cores, funcionamento, entrega/retirada
  e regras de reserva (`reserva_ativa`, `reserva_duracao_min`, `reserva_intervalo_min`,
  `reserva_antecedencia_min`, `reserva_antecedencia_max_dias`,
  `reserva_confirmacao_automatica`, `reserva_max_pessoas`).
- `deliave_horarios` — horários de funcionamento (múltiplos turnos por dia).
- `deliave_categorias` — categorias do cardápio, com `permite_ponto_carne`.
- `deliave_produtos` — produtos, preços, promoção, galeria, ingredientes, destaque, estoque.
- `deliave_adicionais` — adicionais por produto com grupos, obrigatoriedade, mínimo/máximo.
- `deliave_combos`, `deliave_combo_itens`, `deliave_combo_grupos`, `deliave_combo_opcoes`.
- `deliave_banners`, `deliave_cupons`, `deliave_avaliacoes`.
- `deliave_perfis` — vínculo com `auth.users` e papel (`admin`, `gerente`, `garcom`, `cozinha`,
  `cliente`).
- `deliave_funcionarios` — equipe operacional (nome, e-mail, telefone, papel, ativo, vínculo
  opcional com `auth.users`).

### Pedidos, pagamentos e impressão

- `deliave_pedidos` — pedidos de entrega, retirada e salão (`origem`, `comanda_id`, `mesa_id`,
  `garcom_id`).
- `deliave_itens_pedido` — itens com adicionais, observação e `ponto_carne`.
- `deliave_historico_pedidos`.
- `deliave_pagamento_config` — ativação pública do gateway (padrão `false`).
- `deliave_pagamentos` — pagamentos online e manuais/de comanda (`comanda_id`, `forma_pagamento`,
  `origem`; `pedido_id` opcional).
- `deliave_pagamento_eventos`, `deliave_webhooks_processados`.
- `deliave_impressoras`, `deliave_fila_impressao`.

### Salão, reservas e atendimento

- `deliave_clientes` — nome, telefone normalizado (único), e-mail e observações.
- `deliave_mesas` — nome, capacidade, área, posição, bloqueio, ativa.
- `deliave_turnos_reserva` — turnos por dia da semana com abertura, fechamento, intervalo entre
  horários, duração da reserva e capacidade opcional por horário.
- `deliave_bloqueios` — bloqueio de data inteira, intervalo de horário ou mesa específica.
- `deliave_reservas` — código `DLV-XXXXXX`, cliente, data, hora, duração, pessoas, mesa, status,
  observações e origem.
- `deliave_comandas` — comanda por mesa com número sequencial, garçom, cliente, status, totais,
  desconto e forma de pagamento.

## Funções e RPCs principais

### Públicas (visitante/autenticado)

- `deliave_esta_aberto()`, `deliave_place_order(...)`, `deliave_get_pedido(...)`,
  `deliave_validar_cupom(...)`, `deliave_submit_avaliacao(...)`.
- `deliave_pagamento_publico()`.
- **Reservas**: `deliave_horarios_disponiveis(p_data, p_pessoas)`,
  `deliave_criar_reserva(p_data, p_hora, p_pessoas, p_nome, p_telefone, p_email, p_observacoes)`,
  `deliave_consultar_reserva(p_codigo, p_telefone)`.

### Equipe

- `deliave_perfil_atual()` — papel e nome do usuário autenticado.
- `deliave_e_admin()`, `deliave_e_admin_pleno()`, `deliave_e_operacao()`,
  `deliave_e_cozinha()`, `deliave_e_equipe()`.
- **Mapa**: `deliave_mapa_mesas()` — status calculado (livre, reservada, ocupada, bloqueada),
  reserva associada e comanda ativa.
- **Reservas**: `deliave_admin_status_reserva(p_id, p_status)`,
  `deliave_admin_reagendar_reserva(p_id, p_data, p_hora, p_pessoas, p_mesa_id)`.
- **Comandas**: `deliave_abrir_comanda(p_mesa_id, p_cliente_nome, p_observacoes)`,
  `deliave_enviar_pedido_comanda(p_comanda_id, p_itens, p_observacoes)` (valida produtos, combos,
  adicionais, quantidade, ponto da carne e recalcula preços),
  `deliave_atualizar_status_pedido(p_pedido_id, p_status)`,
  `deliave_fechar_comanda(p_comanda_id, p_forma_pagamento, p_desconto, p_observacoes)`,
  `deliave_cancelar_comanda(p_comanda_id, p_motivo)`.
- **Impressão**: `deliave_criar_impressora`, `deliave_regenerar_token_impressora`,
  `deliave_agente_ping`, `deliave_agente_claim_jobs`, `deliave_agente_concluir`,
  `deliave_reprocessar_impressao`, `deliave_cancelar_impressao`,
  `deliave_enfileirar_reimpressao`, `deliave_enfileirar_teste`.

### Permissões por papel (resumo)

| Recurso | admin | gerente | garcom | cozinha |
| --- | --- | --- | --- | --- |
| Gestão de cardápio, configurações, relatórios, pagamentos, impressão, reservas/turnos/bloqueios, mesas, clientes | sim | sim | leitura operacional quando aplicável | não |
| Equipe (criar/editar acessos e papéis) | sim | não | não | não |
| Comandas, pedidos do salão, abrir/enviar/fechar | sim | sim | sim | leitura/cozinha via RPC |
| Cozinha (novo → em preparo → pronto) | sim | sim | não pelo painel da cozinha | sim |
| Marcar pedido pronto como entregue no salão | sim | sim | sim | não |
| Cancelar comanda | sim | sim | não | não |
| Cancelar pedido | sim | sim | não | não |

## Controle de concorrência das reservas

- `pg_advisory_xact_lock(hashtext('deliave_reserva:' || data))` em
  `deliave_criar_reserva`, `deliave_admin_reagendar_reserva` e no trigger
  `deliave_tg_reservas_conflito`.
- Trigger `deliave_verificar_conflito_reserva` (BEFORE INSERT OR UPDATE): valida mesa ativa/não
  bloqueada, bloqueios por data/hora/mesa, turno ativo, sobreposição de reservas na mesma mesa e
  capacidade máxima por horário.
- Reservas com status `cancelada` não ocupam mesa nem capacidade.

## Realtime

Tabelas adicionadas à publicação `supabase_realtime` (com `replica identity full`):
`deliave_mesas`, `deliave_reservas`, `deliave_comandas`, `deliave_pedidos`,
`deliave_itens_pedido`, `deliave_clientes`, `deliave_bloqueios`.

O painel usa esses canais para atualizar mapa de mesas, comandas e cozinha automaticamente.

## Autenticação e administrador

- Site URL e Redirect URLs: URL publicada do frontend e `.../redefinir-senha` (local e produção).
- Para o primeiro administrador: crie o usuário em **Authentication > Users** e execute no SQL
  Editor:

```sql
select public.deliave_promover_admin('seu-email@exemplo.com');
```

A função é restrita a `service_role`/postgres. Os demais acessos são criados em **Admin > Equipe**
pela Edge Function `deliave-admin-usuarios`. Excluir um acesso na Deliave remove apenas o perfil
Deliave e desativa o funcionário; a conta de autenticação compartilhada do projeto não é apagada.

## Edge Functions

| Função | Autenticação | Finalidade |
| --- | --- | --- |
| `deliave-admin-usuarios` | JWT + papel `admin` | Listar (somente perfis Deliave), criar, editar nome/e-mail/senha, definir papel e remover acesso Deliave. |
| `deliave-infinitepay-create-payment` | token privado do pedido | Cria link do Checkout Integrado InfinitePay. |
| `deliave-infinitepay-sync-payment` | token privado do pedido | Consulta e sincroniza pagamento. |
| `deliave-infinitepay-webhook` | público, com validação em `/payment_check` | Recebe eventos e confirma pagamento de forma idempotente. |
| `deliave-infinitepay-admin-status` | JWT + papel admin/gerente | Status da integração, credenciais ausentes (sem valores), teste de comunicação. |

Segredos server-side (ver `supabase/.env.example`): `DELIAVE_INFINITEPAY_HANDLE`,
`DELIAVE_INFINITEPAY_API_KEY`, `DELIAVE_APP_PUBLIC_URL` e opcional
`DELIAVE_INFINITEPAY_WEBHOOK_URL`. `SUPABASE_URL`, `SUPABASE_ANON_KEY` e
`SUPABASE_SERVICE_ROLE_KEY` são fornecidos pelo runtime do Supabase.

## Impressoras (agente local)

O agente em `print-agent/` continua compatível. Use a chave pública anon do projeto, a URL do
Supabase e o token de dispositivo gerado em **Admin > Impressão** (tabelas `deliave_impressoras`,
`deliave_fila_impressao` e RPCs `deliave_agente_*`).
