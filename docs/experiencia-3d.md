# Deliave Experience — Experiência 3D imersiva

Documentação técnica das fases 2 a 8: salão 3D administrativo, reserva visual no salão, cardápio 3D e realidade aumentada.

## Banco e migration

- Migrations incrementais: `supabase/migrations/202612190001_deliave_3d_imersivo.sql` e `supabase/migrations/202612190002_deliave_salao_save_otimizado.sql` (evita incremento de versão em linhas inalteradas; o editor mescla versões atuais ao desfazer/refazer).
- Nenhuma tabela existente foi duplicada:
  - `deliave_mesas` recebeu geometria e metadados (`formato`, `capacidade_min`, `largura`, `profundidade`, `altura`, `rotacao`, `observacoes`, `setor_id`, `versao`).
  - `deliave_produtos` recebeu os campos 3D/AR (`modelo_3d_glb_url`, `modelo_3d_usdz_url`, dimensões em cm, `escala_3d`, `hotspots_json`, `modelo_3d_ativo`).
  - `deliave_configuracoes` recebeu `mapa_3d_ativo` e `mapa_3d_layout_demonstrativo`.
- Novas tabelas: `deliave_salao_setores` e `deliave_salao_elementos`.
- Setores iniciais configuráveis criados pela migration: Salão Principal, Varanda e VIP.
- Bucket de Storage criado com limite de 25 MB e MIME types restritos: `deliave-modelos-3d` (GLB/USDZ), leitura pública e escrita apenas para gestão.
- RPCs criadas:
  - `deliave_salao_publico(data, hora, pessoas)` — somente dados mínimos para o cliente + disponibilidade calculada no servidor (turnos, bloqueios, reservas, capacidade e duração). Não retorna dados de clientes, motivos internos de bloqueio nem observações internas.
  - `deliave_admin_salao_snapshot()` — leitura do salão para a equipe (garçom somente leitura; gestão edita).
  - `deliave_admin_salvar_salao(jsonb)` — salvamento atômico com trava de layout, validação de coordenadas e controle de concorrência por `versao` (erro `40001` em conflito).
  - `deliave_admin_gerar_layout_inicial()` — gera planta demonstrativa editável somente quando não existem mesas; não cria reservas, não altera turnos e não publica o mapa.
  - `deliave_criar_reserva_mesa(...)` — reserva em mesa específica com a mesma trava por data e validações do fluxo convencional.

Aplicação em ambiente Supabase (após revisar a migration no ambiente correto):

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push
```

O script `npm run test:sql` valida a migration em PostgreSQL (PGlite), incluindo RLS, conflitos de versão, reserva por mesa específica, concorrência, layout inicial sem reservas fictícias e preservação dos turnos.

## Editor administrativo

Caminho: **Admin → Mapa de mesas → Editor do salão 3D**.

- Ferramentas: mesas (redonda, quadrada, retangular, bistrô, VIP) e elementos (sofá, lounge, cadeira, banco, balcão, bar, palco/DJ, planta, parede, porta, janela, divisória).
- Posicionamento por arrasto em 3D (raycast no piso) e em planta 2D; rotação em 360°, dimensões, duplicação e exclusão com confirmação.
- Setores editáveis com cor, nome, ativação e exclusão.
- Salvamento automático com debounce, indicador de status, desfazer/refazer (Ctrl+Z / Ctrl+Shift+Z) e versionamento otimista.
- Alternância entre visualização 3D e planta 2D (a planta 2D é usada automaticamente quando WebGL não está disponível).
- Publicação explícita: o mapa só aparece para clientes quando **Disponibilizar mapa 3D** está ativo. O selo **Layout demonstrativo** permanece visível até a gestão marcá-lo como planta real.
- Permissões: administrador e gerente editam; garçom visualiza em modo somente leitura; RLS e RPCs bloqueiam alterações de clientes e de perfis sem permissão.

## Cardápio 3D e realidade aumentada

Caminho: **Admin → Produtos → seção “Experiência 3D e Realidade Aumentada”**.

- Upload de GLB (visualizador universal) e USDZ (Quick Look no iPhone), com validação de extensão, assinatura do arquivo e limite de 25 MB.
- Dimensões reais em centímetros e ajuste fino de escala. Quando as três dimensões estão preenchidas, a escala é calculada por eixo (`largura/altura/profundidade` ÷ dimensões do GLB em metros) e aplicada ao modelo; o AR só é liberado com a escala validada e usa `ar-scale="fixed"` (1:1).
- Sem as três dimensões, o visualizador mantém escala ilustrativa, informa que as dimensões não foram cadastradas e não libera o AR em tamanho real. O selo “Escala 1:1” só aparece depois que o modelo carrega e a escala é validada.
- O painel administrativo mostra o estado do cadastro (**Sem modelo 3D**, **Com modelo enviado**, **Com dimensões incompletas**, **Pronto para visualização 3D**, **Pronto para realidade aumentada**), a lista de requisitos de AR e o estado de publicação. O AR fica bloqueado enquanto faltarem modelo, dimensões reais completas ou publicação.
- Pré-visualização interativa antes de salvar, com rotação 360°, zoom por botões/pinça/scroll, centralização, dimensões originais do modelo e escala aplicada.
- Uploads e arquivos substituídos/removidos são limpos com segurança: o arquivo antigo é apagado após salvar e uploads descartados/cancelados são removidos ao sair do formulário.
- Hotspots configuráveis com título, descrição e posição `x y z` do GLB; no visualizador, tocar no ponto exibe a descrição.
- Comparação de escala opcional com régua métrica e medidas em centímetros, sem objetos de referência inventados.
- Botões “Explorar em 3D” nos produtos com modelo ativo (card e modal do produto). O visualizador usa `<model-viewer>` com carregamento progressivo, timeout, tentativa novamente em erro, tela cheia, controles de zoom/centralização, hotspots e fallback para foto quando WebGL não está disponível.
- AR: “Ver na minha mesa” usando WebXR e Scene Viewer no Android e Quick Look no iPhone/iPad via `<model-viewer>` (ou link `rel="ar"` quando só existe USDZ). Em computadores e aparelhos/navegadores incompatíveis, a experiência permanece no visualizador 3D com mensagem clara de indisponibilidade — não há simulação de câmera.
- Os arquivos devem ser exportados em escala coerente (idealmente em metros no tamanho real, principalmente GLB para o fallback Scene Viewer e USDZ para o Quick Look, que usam a escala gravada no arquivo). O visualizador normaliza a escala cadastrada e valida antes de exibir o selo 1:1.

## Cardápio público: Novidades, mídia e cabeçalho

- A vitrine **Novidades** exibe produtos reais e ativos do cardápio (priorizando experiências 3D e itens mais recentes), todos clicáveis e levando à rota `/produto/$produtoId`. Banners sem imagem e sem link deixaram de ser renderizados como cards vazios; banners úteis continuam aparecendo quando têm mídia ou link.
- `ImagemProduto` trata URL ausente ou com erro de carregamento: mostra fallback visual da marca (sem imagem quebrada ou ícone de erro) e, quando o produto tem modelo 3D ativo, usa uma renderização discreta do GLB identificada como “Representação 3D”.
- O cabeçalho público não exibe mais o ícone de escudo/cadeado de acesso administrativo ao lado do status da loja; o acesso à equipe permanece no rodapé (“Área da equipe”). Espaçamentos e truncamento do status foram ajustados para telas pequenas.
- O status de aberto/fechado continua vindo de `rotuloAbertura` e das regras existentes de funcionamento e aceite de pedidos.

### Referências estudadas (conceitos aproveitados)

- `Snail923/ar-menu`: normalização da escala real a partir da largura cadastrada, visualização/preview no admin e geração de alternativa visual a partir do modelo quando não há foto.
- `CalGuo/DishAR`: wrapper de `<model-viewer>` com `ar-scale="fixed"`, timeout de carregamento, botão de nova tentativa, status de AR e dicas de posicionamento.
- `avinrique/dineview`: escala real em metros, separação GLB/USDZ, orientação de uso por plataforma (Android/iPhone/desktop) e aviso para abrir em navegador compatível.

## Página de reservas

- A experiência 3D aparece em `/reservar` somente após a publicação do mapa.
- Câmeras: visão geral, setores com conteúdo e aproximação da mesa selecionada; órbita, zoom e limites de câmera com transições suaves.
- Estados visuais: disponível (acento dourado), selecionada (destaque e foco), indisponível, bloqueada e capacidade incompatível.
- A disponibilidade é calculada pela RPC pública no servidor a cada mudança de data/horário/pessoas, com atualização periódica e após reservas.
- A confirmação continua usando o fluxo existente; quando há mesa selecionada, chama `deliave_criar_reserva_mesa`, que revalida turno, bloqueios, capacidade, reserva simultânea e mesa ativa no servidor.
- Sem seleção de mesa, o fluxo convencional de `deliave_criar_reserva` permanece inalterado.
- Fallback 2D automático sem WebGL e alternância manual 3D/2D.

## Desempenho

- Cenas e visualizadores são carregados sob demanda (`React.lazy`/`Suspense`).
- Nível do dispositivo é detectado (`hardwareConcurrency`, `deviceMemory`, preferência por movimento reduzido) para ajustar DPR, sombras e quantidade de luzes.
- Texturas do piso são geradas localmente em canvas e liberadas no unmount; rótulos 3D também são descartados.
- Modelos de produtos só são carregados quando o cliente abre o visualizador 3D.

## Testes executados

```bash
npm run typecheck
npm run lint
npm test
npm run test:sql
npm run test:integrations
npm run build
```

Testes manuais em aparelhos físicos Android/iPhone para WebXR, Scene Viewer e Quick Look, além de inspeção visual em navegador, devem ser feitos antes de marcar o deploy de produção como concluído.

Cobertura automatizada adicionada: `src/lib/ar.test.ts`, `src/lib/menu.test.ts`, `src/components/menu/midia.test.tsx`, `src/components/menu/ProductCard.test.tsx`, `src/components/menu/MenuPage.test.tsx`, `src/components/layout/PublicLayout.test.tsx`, `src/components/produto3d/Produto3DForm.test.tsx`, `src/components/produto3d/Produto3DModal.test.tsx`, além do CRUD/constraints/RLS/Storage 3D em `scripts/validate-sql.mjs` (`npm run test:sql`).
