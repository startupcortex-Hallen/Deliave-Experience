-- DELIAVE EXPERIENCE — layout demonstrativo espaçado
-- Atualiza somente o gerador de layout inicial (nenhuma execução automática em produção).
-- O novo salão demonstrativo tem 24 m x 14 m, mantendo formatos, capacidades e identificadores
-- previstos para as 11 mesas, com corredores e circulação mais amplos.
-- Rollback: reaplicar a definição anterior de deliave_admin_gerar_layout_inicial (migration 202612190001).

create or replace function public.deliave_admin_gerar_layout_inicial()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_salao uuid;
  v_varanda uuid;
  v_vip uuid;
begin
  if not public.deliave_e_admin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('deliave_salao_layout'));

  if exists (select 1 from public.deliave_mesas limit 1) then
    raise exception 'Já existem mesas cadastradas. Edite o layout atual em vez de gerar um novo.';
  end if;

  insert into public.deliave_salao_setores (nome, slug, cor, descricao, ordem, ativo)
  values
    ('Salão Principal', 'salao-principal', '#B18A4A', 'Ambiente principal da casa.', 0, true),
    ('Varanda', 'varanda', '#70452F', 'Área externa coberta.', 1, true),
    ('VIP', 'vip', '#E9DFC9', 'Área reservada para experiências especiais.', 2, true)
  on conflict (slug) do update set ativo = true;

  select id into v_salao from public.deliave_salao_setores where slug = 'salao-principal';
  select id into v_varanda from public.deliave_salao_setores where slug = 'varanda';
  select id into v_vip from public.deliave_salao_setores where slug = 'vip';

  -- Arquitetura demonstrativa: salão 24 m x 14 m, paredes com vãos para portas/janelas.
  insert into public.deliave_salao_elementos
    (tipo, nome, setor_id, posicao_x, posicao_y, rotacao, largura, profundidade, altura, cor, ativo, ordem)
  values
    ('parede', 'Parede frontal esquerda', v_salao, 3.25, 0.00, 0, 6.50, 0.14, 2.80, null, true, 0),
    ('parede', 'Parede frontal central', v_salao, 12.45, 0.00, 0, 9.10, 0.14, 2.80, null, true, 1),
    ('porta', 'Porta de entrada', v_salao, 7.20, 0.00, 0, 1.40, 0.14, 2.20, null, true, 2),
    ('parede', 'Parede frontal varanda', v_varanda, 19.50, 0.00, 0, 1.80, 0.14, 2.80, null, true, 3),
    ('janela', 'Janela varanda 1', v_varanda, 17.80, 0.00, 0, 1.60, 0.14, 1.40, null, true, 4),
    ('janela', 'Janela varanda 2', v_varanda, 21.20, 0.00, 0, 1.60, 0.14, 1.40, null, true, 5),
    ('parede', 'Parede frontal canto', v_varanda, 23.00, 0.00, 0, 2.00, 0.14, 2.80, null, true, 6),
    ('parede', 'Parede fundo 1', v_salao, 1.20, 14.00, 0, 2.40, 0.14, 2.80, null, true, 7),
    ('janela', 'Janela fundo 1', v_salao, 3.20, 14.00, 0, 1.60, 0.14, 1.40, null, true, 8),
    ('parede', 'Parede fundo 2', v_salao, 6.50, 14.00, 0, 5.00, 0.14, 2.80, null, true, 9),
    ('janela', 'Janela fundo 2', v_salao, 9.80, 14.00, 0, 1.60, 0.14, 1.40, null, true, 10),
    ('parede', 'Parede fundo 3', v_salao, 13.30, 14.00, 0, 5.40, 0.14, 2.80, null, true, 11),
    ('janela', 'Janela fundo 3', v_vip, 16.80, 14.00, 0, 1.60, 0.14, 1.40, null, true, 12),
    ('parede', 'Parede fundo 4', v_vip, 19.05, 14.00, 0, 2.90, 0.14, 2.80, null, true, 13),
    ('janela', 'Janela fundo 4', v_vip, 21.30, 14.00, 0, 1.60, 0.14, 1.40, null, true, 14),
    ('parede', 'Parede fundo 5', v_vip, 23.05, 14.00, 0, 1.90, 0.14, 2.80, null, true, 15),
    ('parede', 'Parede lateral esquerda 1', v_salao, 0.00, 1.40, 90, 2.80, 0.14, 2.80, null, true, 16),
    ('janela', 'Janela lateral esquerda 1', v_salao, 0.00, 3.60, 90, 1.60, 0.14, 1.40, null, true, 17),
    ('parede', 'Parede lateral esquerda 2', v_salao, 0.00, 6.40, 90, 4.00, 0.14, 2.80, null, true, 18),
    ('janela', 'Janela lateral esquerda 2', v_salao, 0.00, 9.20, 90, 1.60, 0.14, 1.40, null, true, 19),
    ('parede', 'Parede lateral esquerda 3', v_salao, 0.00, 12.00, 90, 4.00, 0.14, 2.80, null, true, 20),
    ('parede', 'Parede lateral direita 1', v_varanda, 24.00, 1.10, 90, 2.20, 0.14, 2.80, null, true, 21),
    ('janela', 'Janela lateral direita 1', v_varanda, 24.00, 3.00, 90, 1.60, 0.14, 1.40, null, true, 22),
    ('parede', 'Parede lateral direita 2', v_varanda, 24.00, 6.70, 90, 5.80, 0.14, 2.80, null, true, 23),
    ('janela', 'Janela lateral direita 2', v_vip, 24.00, 10.40, 90, 1.60, 0.14, 1.40, null, true, 24),
    ('parede', 'Parede lateral direita 3', v_vip, 24.00, 12.60, 90, 2.80, 0.14, 2.80, null, true, 25),
    ('divisoria', 'Divisória salão 1', v_salao, 14.00, 1.20, 90, 2.40, 0.12, 2.50, null, true, 26),
    ('divisoria', 'Divisória salão 2', v_salao, 14.00, 6.70, 90, 6.20, 0.12, 2.50, null, true, 27),
    ('divisoria', 'Divisória salão 3', v_vip, 14.00, 12.50, 90, 3.00, 0.12, 2.50, null, true, 28),
    ('divisoria', 'Divisória varanda 1', v_varanda, 15.10, 7.00, 0, 2.20, 0.12, 1.80, null, true, 29),
    ('divisoria', 'Divisória varanda 2', v_vip, 20.70, 7.00, 0, 6.60, 0.12, 1.80, null, true, 30),
    ('bar', 'Bar principal', v_salao, 7.00, 12.40, 0, 6.00, 0.90, 1.10, null, true, 31),
    ('balcao', 'Balcão de apoio', v_salao, 2.20, 12.30, 0, 2.20, 0.65, 1.05, null, true, 32),
    ('palco', 'Palco / DJ', v_salao, 11.90, 12.30, 0, 2.60, 2.00, 0.35, null, true, 33),
    ('sofa', 'Sofá lounge', v_salao, 12.20, 9.20, 0, 2.20, 0.90, 0.80, null, true, 34),
    ('planta', 'Planta salão 1', v_salao, 0.65, 0.65, 0, 0.60, 0.60, 1.60, null, true, 35),
    ('planta', 'Planta salão 2', v_salao, 13.35, 0.65, 0, 0.60, 0.60, 1.60, null, true, 36),
    ('planta', 'Planta salão 3', v_salao, 0.65, 13.35, 0, 0.60, 0.60, 1.60, null, true, 37),
    ('planta', 'Planta salão 4', v_salao, 13.35, 5.20, 0, 0.60, 0.60, 1.60, null, true, 38),
    ('sofa', 'Sofá varanda', v_varanda, 16.00, 5.90, 0, 2.20, 0.90, 0.80, null, true, 39),
    ('banco', 'Banco varanda', v_varanda, 22.60, 6.00, 90, 2.40, 0.45, 0.45, null, true, 40),
    ('planta', 'Planta varanda 1', v_varanda, 14.50, 0.40, 0, 0.60, 0.60, 1.60, null, true, 41),
    ('planta', 'Planta varanda 2', v_varanda, 23.50, 0.40, 0, 0.60, 0.60, 1.60, null, true, 42),
    ('planta', 'Planta varanda 3', v_varanda, 23.50, 6.50, 0, 0.60, 0.60, 1.60, null, true, 43),
    ('sofa', 'Sofá VIP', v_vip, 22.00, 8.00, 0, 2.20, 0.90, 0.80, null, true, 44),
    ('lounge', 'Lounge VIP', v_vip, 15.60, 12.70, 0, 2.00, 1.20, 0.45, null, true, 45),
    ('planta', 'Planta VIP 1', v_vip, 23.50, 13.40, 0, 0.60, 0.60, 1.60, null, true, 46),
    ('planta', 'Planta VIP 2', v_vip, 14.50, 7.60, 0, 0.60, 0.60, 1.60, null, true, 47);

  -- Mesas demonstrativas espaçadas (mesmos nomes, formatos e capacidades; sem reservas).
  insert into public.deliave_mesas (
    nome, capacidade, capacidade_min, area, setor_id, formato,
    posicao_x, posicao_y, rotacao, largura, profundidade, altura,
    bloqueada, ativa, observacoes
  ) values
    ('Mesa 01', 4, 2, 'Salão Principal', v_salao, 'redonda', 2.60, 2.20, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 02', 4, 2, 'Salão Principal', v_salao, 'redonda', 7.20, 2.20, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 03', 6, 4, 'Salão Principal', v_salao, 'retangular', 11.40, 2.20, 0, 1.90, 0.95, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 04', 6, 4, 'Salão Principal', v_salao, 'retangular', 2.90, 6.40, 0, 1.90, 0.95, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 05', 4, 2, 'Salão Principal', v_salao, 'quadrada', 7.40, 6.40, 0, 1.00, 1.00, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 06', 2, 1, 'Salão Principal', v_salao, 'bistro', 11.10, 6.20, 0, 0.70, 0.70, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 07', 4, 2, 'Varanda', v_varanda, 'redonda', 15.80, 2.50, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 08', 4, 2, 'Varanda', v_varanda, 'redonda', 19.00, 2.50, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 09', 6, 4, 'Varanda', v_varanda, 'retangular', 22.20, 2.50, 0, 1.90, 0.95, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa VIP 10', 6, 4, 'VIP', v_vip, 'vip', 17.80, 10.30, 0, 2.00, 1.00, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa VIP 11', 8, 4, 'VIP', v_vip, 'vip', 21.40, 11.00, 0, 2.40, 1.10, 0.76, false, true, 'Layout demonstrativo editável');

  update public.deliave_configuracoes
  set mapa_3d_layout_demonstrativo = true,
      mapa_3d_ativo = false
  where id = 1;

  return public.deliave_admin_salao_snapshot();
end;
$$;

revoke all on function public.deliave_admin_gerar_layout_inicial() from public, anon;
grant execute on function public.deliave_admin_gerar_layout_inicial() to authenticated, service_role;

notify pgrst, 'reload schema';
