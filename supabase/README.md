# Supabase — DELIAVE EXPERIENCE

## Visão geral

Este projeto usa o projeto Supabase `tbckigurtfwpgnuhrapr`, que já pertence a outros aplicativos.
Por isso, **todos** os objetos criados pelo cardápio usam o prefixo `deliave_`:

- tabelas `deliave_*`
- tipos `deliave_*`
- funções `deliave_*`
- triggers `deliave_tg_*`
- índices `deliave_*_idx`
- políticas RLS com nomes prefixados
- bucket `deliave-imagens`

A migration não remove, renomeia ou altera tabelas de outros aplicativos. Ela apenas cria
objetos novos e usa `IF NOT EXISTS`, `ON CONFLICT DO NOTHING` e `CREATE OR REPLACE` quando
adequado.

## Migration

As migrations já foram aplicadas no projeto `tbckigurtfwpgnuhrapr` via Management API. Foram
verificados 22 tabelas `deliave_*`, as funções, os triggers, as políticas, o bucket
`deliave-imagens` e as colunas de coordenadas em `deliave_pedidos`.

Para reaplicar em outro projeto ou recuperar o ambiente:

1. Abra o projeto no Supabase.
2. Vá em **SQL Editor**.
3. Execute as migrations em `supabase/migrations/` na ordem dos nomes, incluindo a migration mais recente `202612030001_deliave-experience_crud_admin.sql`.
4. Para o catálogo real, execute [`seed-cardapio-real.sql`](seed-cardapio-real.sql). O `seed-demo.sql` é apenas o conjunto antigo de demonstração.
5. Confira em **Table Editor** as tabelas `deliave_*`.
6. Confira em **Storage** o bucket `deliave-imagens`.
7. Confira em **Database > Policies** as políticas prefixadas.

A migration pode ser executada novamente com segurança para recriar funções, triggers, índices e
políticas. Ela não apaga dados.

## Administrador

O sistema não tem cadastro público de administrador. Já existe um administrador inicial de
provisionamento no projeto, com e-mail reservado e senha temporária. Use **Admin > Equipe** para
criar acessos, promover/rebaixar administradores, alterar nome, e-mail e senha e excluir usuários.
Em **Minha conta**, o próprio administrador altera nome, e-mail e senha.

O SQL abaixo permanece como alternativa de recuperação:

1. Em **Authentication > Users**, crie um usuário com e-mail e senha.
2. No SQL Editor, execute:

```sql
select public.deliave_promover_admin('seu-email@exemplo.com');
```

3. Acesse `/Deliave-Experience/login` e entre com esse usuário.

O trigger `deliave_guardar_papel_perfil` impede que um usuário autenticado comum altere
o próprio papel para `admin`. A função de promoção é executável apenas por `service_role`/postgres.
A tela **Equipe** usa a Edge Function `admin-usuarios`, que valida o administrador e usa a
`service_role` somente no servidor.

Para remover o acesso sem a tela, use o SQL Editor (com credencial administrativa) para atualizar
o papel para `cliente` ou excluir o perfil.

## Cardápio real publicado

O ambiente publicado usa o arquivo [`seed-cardapio-real.sql`](seed-cardapio-real.sql):

- 9 produtos reais: 4 hambúrgueres artesanais, 2 kebabs, batata frita 170g, refrigerante e suco de laranja 300ml.
- 4 categorias ativas e 4 combos; 3 publicados e o Combo Frangolino oculto até o preço ser definido no painel.
- Combos configuráveis com 6 grupos e 13 opções de escolha: principal e bebida obrigatórios, quantidades de batata identificadas no produto/descrição e nenhum adicional fictício.
- Solteiro R$ 40, Casal R$ 75, Enrolado R$ 35 e Frangolino sem preço público.
- Kebab Kafta, Kebab Tavuk, Combo Enrolado e Combo Frangolino usam placeholders ilustrativos; troque as fotos no painel administrativo.

O [`seed-demo.sql`](seed-demo.sql) é o conjunto antigo de demonstração e não deve ser executado
sobre o cardápio real. O [`cleanup-demo.sql`](cleanup-demo.sql) remove os IDs do catálogo demo e
também não deve ser executado enquanto o cardápio real estiver ativo. A limpeza não remove o
administrador.

## Configuração de autenticação

Em **Authentication > URL Configuration**:

- **Site URL**: `https://startupcortex-hallen.github.io/Deliave-Experience/`
- **Redirect URLs**:
  - `https://startupcortex-hallen.github.io/Deliave-Experience/redefinir-senha`
  - `http://localhost:5173/Deliave-Experience/redefinir-senha`

Se o domínio ou o caminho base mudar, atualize essas URLs e o build.

O cadastro público pode permanecer desabilitado em **Authentication > Providers > Email** se você
quiser que apenas administradores criados manualmente acessem o painel. O cardápio público não
exige login.

## Tabelas criadas

| Tabela                               | Finalidade                                                          |
| ------------------------------------ | ------------------------------------------------------------------- |
| `deliave_perfis`            | Perfil e papel (`admin`/`cliente`) vinculado a `auth.users`         |
| `deliave_configuracoes`     | Identidade, contato, entrega, pagamentos, cores e status da loja    |
| `deliave_horarios`          | Funcionamento por dia da semana, com suporte a virada de meia-noite |
| `deliave_categorias`        | Categorias do cardápio                                              |
| `deliave_produtos`          | Produtos, preços, promoções, fotos, ingredientes e disponibilidade  |
| `deliave_adicionais`        | Complementos por produto, com grupos, obrigatoriedade e limites     |
| `deliave_combos`            | Combos e preço especial                                             |
| `deliave_combo_itens`       | Produtos e quantidades de cada combo                                |
| `deliave_banners`           | Banners e capas                                                     |
| `deliave_cupons`            | Cupons percentuais ou de valor fixo                                 |
| `deliave_pedidos`           | Pedidos, cliente, endereço, coordenadas, valores e status           |
| `deliave_itens_pedido`      | Itens do pedido com preço e adicionais congelados                   |
| `deliave_historico_pedidos` | Histórico de status                                                 |
| `deliave_avaliacoes`        | Avaliações com moderação                                            |

## Funções principais

| Função                                | Acesso              | Finalidade                                                                                                 |
| ------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `deliave_place_order`        | anon/authenticated  | Cria pedido com preços e disponibilidade validados no banco; aceita latitude/longitude no JSON de endereço |
| `deliave_get_pedido`         | anon/authenticated  | Consulta pedido somente com id + token privado                                                             |
| `deliave_validar_cupom`      | anon/authenticated  | Valida cupom e calcula desconto                                                                            |
| `deliave_submit_avaliacao`   | anon/authenticated  | Envia avaliação vinculada ao token do pedido                                                               |
| `deliave_esta_aberto`        | anon/authenticated  | Calcula status pelo fuso `America/Bahia`                                                                   |
| `deliave_e_admin`            | authenticated       | Verifica papel de administrador                                                                            |
| `deliave_promover_admin`     | service_role        | Promove usuário por e-mail                                                                                 |
| `deliave_admin_salvar_combo` | authenticated/admin | Salva combo e itens de forma atômica                                                                       |

## RLS resumida

- Público: lê configurações, categorias ativas, produtos ativos, adicionais disponíveis, combos ativos, itens de combos ativos, banners ativos, horários e avaliações aprovadas.
- Público: não lê pedidos, itens, histórico, cupons nem perfis; pedidos são acessados apenas por RPC com token.
- Cliente autenticado comum: vê apenas o próprio perfil; não administra o cardápio.
- Administrador: gerencia todas as tabelas do cardápio por políticas que verificam `deliave_e_admin()`.
- Storage: leitura pública das imagens; escrita, atualização e exclusão apenas para administrador, limitadas ao bucket e às pastas `logo`, `banners`, `categorias`, `produtos` e `combos`.

## Validação realizada

A migration também é executada automaticamente por `npm run test:sql` em PostgreSQL (PGlite) com
stubs de `auth` e `storage`. Os testes cobrem:

- criação das 22 tabelas atuais;
- seed de configurações, horários, categorias e banner;
- promoção de administrador;
- criação de produto, adicional e cupom;
- pedido de entrega com adicional e cupom;
- cálculo de subtotal, desconto e total no servidor;
- histórico automático de status;
- consulta por token;
- leitura anônima somente do que é público;
- negação de escrita anônima e de cliente comum;
- negação de autopromoção a administrador;
- upload de storage permitido apenas para administrador;
- múltiplos turnos de horário por dia e bloqueio para cliente comum;
- baixa automática de estoque, bloqueio por estoque insuficiente e devolução ao cancelar;
- resposta do estabelecimento na avaliação.

Validação live no projeto Supabase real:

- migration aplicada via Management API;
- tabelas, políticas públicas + 4 de Storage, bucket e administrador verificados;
- login real do administrador no site publicado;
- criação e exclusão de categoria;
- criação de produto com upload de imagem no Storage;
- produto visível no cardápio público sem novo deploy;
- exclusão do produto e do objeto de imagem;
- pedido anônimo real com cupom, cálculo de valores, consulta por token e rejeição de token incorreto;
- checkout com CEP (ViaCEP), busca de endereço (Photon), geolocalização e mapa;
- coordenadas de entrega gravadas e retornadas por `get_pedido`;
- pagamento pendente exibido no dashboard, confirmação de pagamento e atualização do pedido;
- limpeza de todos os dados de teste.

## O que ainda depende de ação manual

- Trocar a senha do administrador inicial em **Minha conta > Segurança**.
- Alterar o e-mail do administrador inicial em **Authentication > Users** no Supabase.
- Configurar as URLs de autenticação.
- O catálogo real já está aplicado. Use o painel para trocar as imagens ilustrativas dos kebabs e dos combos Enrolado/Frangolino pelas fotos oficiais. Não execute `cleanup-demo.sql` com o cardápio real ativo.
- Se desejar tempo real, habilitar a publicação Realtime das tabelas `deliave_pedidos` e `deliave_historico_pedidos` no painel; o frontend usa polling a cada 15 segundos por padrão.
- Revogar ou rotacionar o Personal Access Token usado no provisionamento, pois ele foi compartilhado na conversa e não foi gravado no repositório.

## Pagamentos online e impressão (migrations 202611180001 e 202611190001)

A migration `202611180001_deliave-experience_pagamentos_impressao.sql` adiciona:

- `deliave_pagamento_config` — ativação do checkout online e último teste de comunicação.
- `deliave_pagamentos` — tentativa idempotente por pedido, com IDs da InfinitePay, link do checkout, status e erro.
- `deliave_pagamento_eventos` � hist�rico t�cnico sem dados de cart�o.
- `deliave_webhooks_processados` � idempot�ncia de notifica��es.
- `deliave_impressoras` � dispositivos, largura 58/80, token com hash e �ltimo ping.
- `deliave_fila_impressao` � fila persistente com snapshot, tentativas, erro, reimpress�o e solicitante.

Fun��es principais:

- `deliave_pagamento_publico()` — informa ao checkout se o pagamento online está habilitado.
- `deliave_get_pedido()` � agora inclui o resumo do pagamento online.
- RPCs do agente: `deliave_agente_ping`, `deliave_agente_claim_jobs`, `deliave_agente_concluir`.
- RPCs administrativas de impressora, teste, reimpress�o, reprocessamento e cancelamento.

A migration é não destrutiva. Edge Functions da InfinitePay ficam em `supabase/functions/` e os segredos devem ser cadastrados via `supabase secrets set`; consulte `docs/infinitepay.md` e `docs/impressao.md`. A migration `202611190001_deliave-experience_infinitepay.sql` remove as tentativas do provedor anterior e renomeia os campos para o novo gateway.

### RLS das novas tabelas

- Pagamentos, eventos e webhooks: somente administrador l�; escrita apenas por `service_role` (Edge Functions).
- Configura��o de pagamento: administrador l�/atualiza a linha �nica; p�blico consulta apenas o RPC sanitizado.
- Impressoras: administrador gerencia; agente usa RPC com token de dispositivo.
- Fila: administrador l� e opera por RPC; frontend n�o insere trabalhos diretamente.
