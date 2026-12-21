# DELIAVE EXPERIENCE — Steakhouse, Parrilla & American BBQ

Sistema próprio da **Deliave Experience** (Barreiras, Bahia), desenvolvido pela Córtex a partir
da arquitetura do Bom Papo Xá. O Bom Papo Xá permanece intacto em seu diretório original; este
projeto vive em `Deliave-Experience`, com identidade, dados, permissões e integrações próprias.

- Conceito: steakhouse, parrilla e American BBQ.
- Cidade: Barreiras, Bahia.
- Direção visual: carvão `#171715`, grafite `#28251F`, dourado `#B18A4A`, creme `#E9DFC9` e
  madeira `#70452F`.
- Base do frontend: React 19 + Vite + TanStack Router/Query + Tailwind CSS v4 + Supabase JS.

## Identidade original pesquisada

Antes de fechar a identidade visual foram consultadas fontes públicas da própria marca:

- Instagram oficial [@deliave_steakhouse](https://www.instagram.com/deliave_steakhouse/) —
  steakhouse em Barreiras-BA, almoço e jantar, eventos e reservas.
- Link da bio oficial (`cloudbio.com.br/deliave-steak-house`) — logo oficial
  `Logo-Deliave-Steak-House`, horários de almoço (Ter–Dom, 12h–15h) e jantar (Ter–Sáb, 18h–23h),
  endereço na R. Itamarati, 45 — Renato Gonçalves, Barreiras-BA, CEP 47806-032.
- Página da marca no Facebook — referência de atuação em carnes na cidade.

O logo oficial foi incluído em `public/logo-deliave.png` e é usado como marca padrão quando não há
logo enviada pelo painel. O favicon e a imagem Open Graph foram refeitos na paleta da casa.

**Nada de produtos, preços, promoções, telefone ou WhatsApp foi inventado.** O cardápio inicial
traz os itens reais da Deliave transcritos do PDF público
`CARDÁPIO_Deliave Meat House.pdf` (indicado na ficha pública do restaurante em
`restaurantguru.com.br/Deliave-Barreiras/menu`), com **14 categorias e 115 produtos**: entradas
e saladas, pescados, steaks, BBQ e defumados, acompanhamentos, sandubas, molhos e adicionais,
sobremesas, cervejas e chopp, destilados, drinks e cocktails, vinhos e espumantes e bebidas. A
migration `202612170001_deliave_cardapio_real.sql` grava esse catálogo; revise/ajuste preços pelo
painel antes de publicar. Não há mesas fictícias, clientes, reservas ou informações de contato
inventadas.

## O que o sistema faz

### Experiência pública

- Home cinematográfica com identidade Deliave, vídeo/hero, status de funcionamento, cardápio por
  categorias, busca, destaques, combos, produtos, adicionais, sacola e checkout de entrega/retirada.
- **Reservar mesa** (`/reservar`) no menu principal:
  - escolha de data, quantidade de pessoas e horário;
  - horários disponíveis e esgotados calculados automaticamente a partir de turnos, mesas,
    bloqueios e reservas existentes;
  - nome, telefone, e-mail opcional e observações;
  - confirmação com **código de reserva** (`DLV-XXXXXX`);
  - consulta de reserva por código + telefone;
  - estado de cada horário (livre, esgotado, bloqueado, encerrado, fora do período).
- Página de acompanhamento de pedidos, avaliações e contato.

### Painel administrativo com permissões independentes

Perfis: **administrador**, **gerente**, **garçom** e **cozinha** (além de `cliente`, sem acesso ao
painel). O menu e as rotas do painel são filtrados por papel, e o RLS do PostgreSQL reforça as
permissões no banco.

- **Dashboard**: indicadores de pedidos, faturamento, estoque, pagamentos e avaliações.
- **Cardápio**: categorias (com opção "pede ponto da carne"), produtos, adicionais, combos,
  banners, cupons, avaliações, QR do cardápio.
- **Reservas**: lista com filtros e busca; confirmar, cancelar, concluir e reagendar; criação e
  edição de turnos por dia da semana (abertura, fechamento, intervalo, duração e capacidade por
  horário); bloqueios por data, intervalo de horário e/ou mesa; regras gerais (reservas ativas,
  confirmação automática, duração, intervalo, antecedência mínima/máxima, máximo de pessoas).
- **Mapa de mesas**: painel visual com status **livre**, **reservada**, **ocupada** e
  **bloqueada**, capacidade, reserva associada e comanda ativa; atualização automática via
  Supabase Realtime; criação/edição de mesas, bloqueio/desbloqueio e exclusão.
- **Comandas & Garçom**: seleção de mesa, abertura de comanda, inclusão de produtos/combos com
  quantidade, **ponto da carne**, adicionais e observações, envio para a cozinha, acompanhamento
  dos pedidos, marcação de entrega no salão e fechamento da comanda com forma de pagamento,
  desconto e registro de pagamento. Não existe pedido autônomo por QR Code.
- **Cozinha**: painel em três colunas (novos, em preparo, prontos) com itens, ponto da carne,
  adicionais, observações e tempo decorrido; ações iniciar preparo e marcar pronto; atualização
  em tempo real.
- **Garçons**: visão dos garçons cadastrados, comandas abertas por garçom, totais em aberto e
  fechamentos do dia.
- **Pedidos**: gestão dos pedidos de entrega, retirada e salão, com histórico e detalhes.
- **Clientes**: cadastro alimentado automaticamente pelas reservas, com busca e edição.
- **Relatórios**: faturamento por dia, ticket médio, pedidos por origem, formas de pagamento,
  ranking de itens, reservas por status e pagamentos registrados (7, 30 ou 90 dias).
- **Pagamentos**: integração InfinitePay independente (ver abaixo), pagamentos manuais e histórico.
- **Impressão**: fila ESC/POS, agente local, Bluetooth e QR do cardápio preservados do projeto base.
- **Conta** e **Equipe** (somente administrador): criar acessos, definir papel, alterar nome,
  e-mail e senha; remover o acesso Deliave sem apagar a conta de autenticação compartilhada.

### Modo CRM (Deliave CRM) — inspirado no Twenty, 100% em português

- Acesso em **`/crm`** (link **CRM & funil (Twenty)** no painel administrativo), exclusivo para
  **administrador e gerente**; o RLS do PostgreSQL reforça a permissão.
- Visual moderno em português inspirado no Twenty, com a identidade Deliave (carvão, grafite,
  dourado, creme e madeira), sidebar de workspace e navegação para toda a operação da casa.
- **Visão geral**: pipeline em aberto, faturamento, clientes, tarefas, reservas do dia, mesas
  livres/ocupadas, comandas abertas, cozinha pendente e atalhos de controle total da gestão.
- **Negócios & funil**: Kanban por etapas com arrastar-e-soltar, valores, probabilidade, origem,
  próxima ação, vínculo com cliente, observações e notas do negócio.
- **Clientes 360º**: base de clientes com busca, etiquetas, notas, negócios, tarefas, reservas e
  pedidos do cliente em um só lugar.
- **Tarefas e follow-ups**: ligações, WhatsApp, e-mail, reuniões, visitas e tarefas com data/hora,
  visões de pendentes, atrasadas, hoje, concluídas e todas.
- **Configurações do CRM**: CRUD de etapas do funil (cor, ordem, tipo aberto/ganho/perdido) e
  etiquetas de clientes.
- Tabelas `deliave_crm_*`, RPC `deliave_crm_dashboard()` e Realtime para negócios, atividades,
  notas, etapas, etiquetas e clientes.

### Reservas automáticas e concorrência

- Tabelas `deliave_turnos_reserva`, `deliave_bloqueios`, `deliave_reservas` e `deliave_mesas`.
- A função `deliave_horarios_disponiveis(data, pessoas)` calcula os horários do dia a partir dos
  turnos ativos, bloqueios, capacidade das mesas e reservas existentes.
- `deliave_criar_reserva(...)` escolhe automaticamente a menor mesa compatível, cria/atualiza o
  cliente e gera o código da reserva.
- **Controle de concorrência no PostgreSQL**: a criação/reagendamento usa
  `pg_advisory_xact_lock` por data e o trigger `deliave_tg_reservas_conflito` (antes de
  insert/update) serializa e revalida conflitos de mesa, bloqueios, turno e capacidade por
  intervalo, impedindo reservas duplicadas ou excesso de capacidade mesmo em requisições
  simultâneas.
- Status: `pendente`, `confirmada`, `cancelada`, `concluida`. Cancelar libera mesa e capacidade.

### Comandas e cozinha

- Tabelas `deliave_comandas`, colunas de origem/comanda/mesa/garçom em `deliave_pedidos` e
  `ponto_carne` em `deliave_itens_pedido`.
- RPCs transacionais: `deliave_abrir_comanda`, `deliave_enviar_pedido_comanda`,
  `deliave_atualizar_status_pedido`, `deliave_fechar_comanda`, `deliave_cancelar_comanda`.
- Os preços, adicionais, combos, estoque e totais são sempre recalculados no banco; o frontend
  apenas envia as escolhas.
- O fechamento exige que não haja pedidos em preparação, registra o pagamento manual em
  `deliave_pagamentos` (com `comanda_id`) e grava evento em `deliave_pagamento_eventos`.

## Supabase — projeto próprio, dados isolados por loja

O projeto usa o projeto Supabase próprio da Deliave (`kybqgnghxeyahdsgzvlx`) e mantém **todos os
objetos com o prefixo `deliave_`** (tabelas, tipos, funções, triggers, índices, políticas RLS e
bucket `deliave-imagens`), garantindo isolamento por loja e permitindo convivência futura com
outros aplicativos no mesmo projeto. Nenhuma tabela, função ou política do Bom Papo Xá é tocada.

Migrations em `supabase/migrations/` (aplicar na ordem):

| Arquivo | Conteúdo |
| --- | --- |
| `202611170001_deliave.sql` | Estrutura base: perfis, configurações, horários, categorias, produtos, adicionais, combos, banners, cupons, pedidos, itens, histórico, avaliações, RPCs públicas, RLS, bucket `deliave-imagens` e dados iniciais da Deliave. |
| `202611170002_deliave_endereco_mapa.sql` | Coordenadas de entrega e RPC de pedido/rastreio atualizadas. |
| `202611170003_deliave_tipografia_cinema.sql` | Libera a tipografia Bebas Neue + Figtree. |
| `202611170004_deliave_combos_configuraveis.sql` | Grupos e opções configuráveis de combos. |
| `202611180001_deliave_pagamentos_impressao.sql` | Configuração de pagamento, pagamentos, eventos, webhooks, impressoras, fila de impressão e auditoria. |
| `202611190001_deliave_infinitepay.sql` | Transição idempotente do gateway para InfinitePay (campos neutros e RPCs atualizadas). |
| `202611220001_deliave_protege_pagamento_online.sql` | Protege pagamentos online contra confirmação manual indevida. |
| `202612030001_deliave_crud_admin.sql` | Múltiplos turnos de funcionamento, resposta de avaliações e estoque com baixa automática. |
| `202612160001_deliave_experiencia.sql` | **Deliave Experience**: papéis `admin`/`gerente`/`garcom`/`cozinha`, funções de permissão, tabelas `deliave_clientes`, `deliave_funcionarios`, `deliave_mesas`, `deliave_turnos_reserva`, `deliave_bloqueios`, `deliave_reservas`, `deliave_comandas`, extensões de pedidos/pagamentos, funções de reserva, mapa de mesas, comandas, cozinha, fechamento, RLS, Realtime e turnos iniciais. |
| `202612170001_deliave_cardapio_real.sql` | Catálogo real da Deliave (14 categorias e 115 produtos) transcrito do PDF público do cardápio, substituindo as categorias estruturais iniciais. |
| `202612170002_deliave_crm.sql` | **CRM**: tabelas `deliave_crm_etapas`, `deliave_crm_negocios`, `deliave_crm_atividades`, `deliave_crm_notas`, `deliave_crm_etiquetas`, `deliave_crm_contato_etiquetas`, RLS admin/gerente, etapas iniciais, RPC `deliave_crm_dashboard()` e Realtime. |
| `202612180001_deliave_estoque_crm_avancado.sql` | **Estoque avançado + CRM fase 2**: `deliave_estoque_movimentacoes`, baixa/restauração de estoque de componentes de combos, RPC `deliave_ajustar_estoque`, integração automática reserva/pedido → negócio + tarefa de follow-up, `deliave_crm_templates`, `deliave_crm_metas`, motivo de perda, forecast/meta no dashboard. |

As migrations foram validadas automaticamente em PostgreSQL (PGlite) por `npm run test:sql`,
incluindo concorrência de reservas, capacidade, bloqueios, permissões por papel, comanda,
cozinha, fechamento, pagamento e o cardápio real (categorias, produtos e preços). As migrations
já foram aplicadas no projeto Supabase da Deliave, as Edge Functions `deliave-*` estão publicadas
e o frontend está publicado no GitHub Pages. Nenhuma credencial administrativa, Service Role Key
ou Personal Access Token está no repositório.

### Segurança e RLS

- `deliave_e_admin()` — administrador e gerente (gestão da casa).
- `deliave_e_admin_pleno()` — somente administrador.
- `deliave_e_operacao()` — administrador, gerente e garçom.
- `deliave_e_cozinha()` — administrador, gerente e cozinha.
- `deliave_e_equipe()` — todos os perfis de equipe.
- `deliave_perfil_atual()` — perfil do usuário autenticado (usado no login/painel).
- RLS habilitado em todas as tabelas; visitantes só leem o cardápio público e operam as RPCs
  públicas de pedido/reserva. A `service_role` é usada apenas nas Edge Functions server-side.
- O bucket `deliave-imagens` tem leitura pública e escrita restrita à gestão.
- Realtime habilitado para `deliave_mesas`, `deliave_reservas`, `deliave_comandas`,
  `deliave_pedidos`, `deliave_itens_pedido`, `deliave_clientes` e `deliave_bloqueios`.

## InfinitePay — integração independente em modo não configurado

A integração foi preservada em arquitetura, mas recriada de forma independente para a Deliave:

- Edge Functions próprias: `deliave-infinitepay-create-payment`,
  `deliave-infinitepay-sync-payment`, `deliave-infinitepay-webhook`,
  `deliave-infinitepay-admin-status` e `deliave-admin-usuarios` (não sobrescrevem funções do Bom
  Papo Xá).
- Segredos próprios, nunca reutilizados do Bom Papo Xá: `DELIAVE_INFINITEPAY_HANDLE`,
  `DELIAVE_INFINITEPAY_API_KEY`, `DELIAVE_APP_PUBLIC_URL` e opcional
  `DELIAVE_INFINITEPAY_WEBHOOK_URL` (veja `supabase/.env.example`).
- Enquanto as credenciais oficiais não forem cadastradas, `deliave_pagamento_config.infinitepay_ativo`
  permanece `false` e o painel mostra a integração como **não configurada**, sem transações reais.
- Nenhuma API key foi inventada, nenhuma credencial existente foi substituída e nenhum segredo
  vai para o frontend.
- Guia completo: `docs/infinitepay.md`.

## Rodando localmente

Requisitos: Node.js 20+ e npm.

```bash
npm install
cp .env.example .env.local
# preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (chave pública do projeto compartilhado)
npm run dev
```

O build usa o base path `/Deliave-Experience/` (adequado a GitHub Pages no repositório
`Deliave-Experience`). Para gerar o pacote de produção: `npm run build`.

### Scripts

- `npm run dev` — servidor local.
- `npm run build` — build de produção.
- `npm run typecheck` — TypeScript sem emissão.
- `npm run lint` — ESLint.
- `npm test` — testes unitários (Vitest).
- `npm run test:sql` — valida todas as migrations e regras de negócio no PostgreSQL (PGlite).
- `npm run test:integrations` — testes das funções de pagamento/impressão.
- `npm run test:agent` — teste do agente de impressão.

## Publicação

- Frontend estático (Vite) pronto para GitHub Pages; workflow em `.github/workflows/deploy.yml`.
- Edge Functions: `npx supabase functions deploy deliave-admin-usuarios`,
  `npx supabase functions deploy deliave-infinitepay-create-payment`,
  `npx supabase functions deploy deliave-infinitepay-sync-payment`,
  `npx supabase functions deploy deliave-infinitepay-webhook`,
  `npx supabase functions deploy deliave-infinitepay-admin-status`.
- Em **Authentication > URL Configuration**, inclua a URL publicada e
  `.../Deliave-Experience/redefinir-senha` nas Redirect URLs.
- Administrador inicial: crie o usuário em Authentication > Users e execute
  `select public.deliave_promover_admin('seu-email@exemplo.com');` no SQL Editor (a função é
  restrita a `service_role`/postgres). Depois use **Admin > Equipe** para criar os demais acessos.

Para impressão local (agente ESC/POS e Bluetooth), consulte `docs/impressao.md` e
`docs/impressao-bluetooth.md`. Para o histórico da integração de pagamentos, veja
`docs/infinitepay.md`.
