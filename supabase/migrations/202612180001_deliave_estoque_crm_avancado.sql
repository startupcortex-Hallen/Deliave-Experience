-- DELIAVE EXPERIENCE — evolução de estoque e CRM (fase de alto impacto).
-- 1) Movimentações de estoque + baixa/restauração de componentes de combos + ajuste manual.
-- 2) Integração automática reserva/pedido -> negócio no CRM + tarefas de follow-up.
-- 3) Motivo de perda, responsável, modelos de mensagem, metas/forecast e dashboard ampliado.

-- ---------------------------------------------------------------------------
-- 1. Estoque avançado
-- ---------------------------------------------------------------------------

create table if not exists public.deliave_estoque_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.deliave_produtos(id) on delete cascade,
  tipo text not null check (tipo in ('venda', 'venda_combo', 'cancelamento', 'cancelamento_combo', 'entrada', 'saida', 'ajuste')),
  delta integer not null,
  saldo_anterior integer not null,
  saldo_novo integer not null,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  pedido_id uuid references public.deliave_pedidos(id) on delete set null,
  comanda_id uuid references public.deliave_comandas(id) on delete set null,
  usuario_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists deliave_estoque_mov_produto_idx on public.deliave_estoque_movimentacoes (produto_id, created_at desc);
create index if not exists deliave_estoque_mov_pedido_idx on public.deliave_estoque_movimentacoes (pedido_id);
create index if not exists deliave_estoque_mov_created_idx on public.deliave_estoque_movimentacoes (created_at desc);

alter table public.deliave_estoque_movimentacoes enable row level security;
drop policy if exists "deliave_estoque_movimentacoes_admin_all" on public.deliave_estoque_movimentacoes;
create policy "deliave_estoque_movimentacoes_admin_all" on public.deliave_estoque_movimentacoes
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());
revoke all on table public.deliave_estoque_movimentacoes from public, anon;
grant select, insert, update, delete on table public.deliave_estoque_movimentacoes to authenticated;
grant all on table public.deliave_estoque_movimentacoes to service_role;

create or replace function public.deliave_baixar_estoque_item()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_estoque integer;
  v_comanda_id uuid;
  v_item record;
  v_qtd integer;
begin
  select comanda_id into v_comanda_id from public.deliave_pedidos where id = new.pedido_id;

  if new.produto_id is not null then
    select estoque into v_estoque
    from public.deliave_produtos where id = new.produto_id for update;
    if not found or v_estoque is null then return new; end if;
    if v_estoque < new.quantidade then
      raise exception 'Estoque insuficiente para %.', new.nome using errcode = 'P0001';
    end if;
    update public.deliave_produtos
    set estoque = v_estoque - new.quantidade,
        disponivel = case when v_estoque - new.quantidade <= 0 then false else disponivel end
    where id = new.produto_id;
    insert into public.deliave_estoque_movimentacoes
      (produto_id, tipo, delta, saldo_anterior, saldo_novo, motivo, pedido_id, comanda_id, usuario_id)
    values
      (new.produto_id, 'venda', -new.quantidade, v_estoque, v_estoque - new.quantidade,
       left('Venda • ' || new.nome, 300), new.pedido_id, v_comanda_id, auth.uid());
  elsif new.combo_id is not null then
    for v_item in
      select ci.produto_id, ci.quantidade * new.quantidade as qtd, p.nome
      from public.deliave_combo_itens ci
      join public.deliave_produtos p on p.id = ci.produto_id
      where ci.combo_id = new.combo_id
      order by ci.produto_id
    loop
      v_qtd := v_item.qtd;
      select estoque into v_estoque from public.deliave_produtos where id = v_item.produto_id for update;
      if not found or v_estoque is null then continue; end if;
      if v_estoque < v_qtd then
        raise exception 'Estoque insuficiente para % (combo %).', v_item.nome, new.nome using errcode = 'P0001';
      end if;
      update public.deliave_produtos
      set estoque = v_estoque - v_qtd,
          disponivel = case when v_estoque - v_qtd <= 0 then false else disponivel end
      where id = v_item.produto_id;
      insert into public.deliave_estoque_movimentacoes
        (produto_id, tipo, delta, saldo_anterior, saldo_novo, motivo, pedido_id, comanda_id, usuario_id)
      values
        (v_item.produto_id, 'venda_combo', -v_qtd, v_estoque, v_estoque - v_qtd,
         left('Combo ' || new.nome || ' • ' || v_item.nome, 300), new.pedido_id, v_comanda_id, auth.uid());
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists deliave_tg_baixar_estoque_item on public.deliave_itens_pedido;
create trigger deliave_tg_baixar_estoque_item
  before insert on public.deliave_itens_pedido
  for each row execute function public.deliave_baixar_estoque_item();

create or replace function public.deliave_restaurar_estoque_pedido()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_estoque integer;
  v_item record;
  v_combo record;
  v_qtd integer;
begin
  if new.status = 'cancelado' and old.status is distinct from 'cancelado' then
    for v_item in
      select i.produto_id, i.quantidade, i.nome
      from public.deliave_itens_pedido i
      where i.pedido_id = new.id and i.produto_id is not null
      order by i.produto_id
    loop
      select estoque into v_estoque from public.deliave_produtos where id = v_item.produto_id for update;
      if found and v_estoque is not null then
        update public.deliave_produtos
        set estoque = v_estoque + v_item.quantidade, disponivel = true
        where id = v_item.produto_id;
        insert into public.deliave_estoque_movimentacoes
          (produto_id, tipo, delta, saldo_anterior, saldo_novo, motivo, pedido_id, comanda_id, usuario_id)
        values
          (v_item.produto_id, 'cancelamento', v_item.quantidade, v_estoque, v_estoque + v_item.quantidade,
           left('Cancelamento • ' || v_item.nome, 300), new.id, new.comanda_id, auth.uid());
      end if;
    end loop;

    for v_combo in
      select i.combo_id, i.quantidade, i.nome
      from public.deliave_itens_pedido i
      where i.pedido_id = new.id and i.combo_id is not null
      order by i.combo_id
    loop
      for v_item in
        select ci.produto_id, ci.quantidade * v_combo.quantidade as qtd, p.nome
        from public.deliave_combo_itens ci
        join public.deliave_produtos p on p.id = ci.produto_id
        where ci.combo_id = v_combo.combo_id
        order by ci.produto_id
      loop
        v_qtd := v_item.qtd;
        select estoque into v_estoque from public.deliave_produtos where id = v_item.produto_id for update;
        if found and v_estoque is not null then
          update public.deliave_produtos
          set estoque = v_estoque + v_qtd, disponivel = true
          where id = v_item.produto_id;
          insert into public.deliave_estoque_movimentacoes
            (produto_id, tipo, delta, saldo_anterior, saldo_novo, motivo, pedido_id, comanda_id, usuario_id)
          values
            (v_item.produto_id, 'cancelamento_combo', v_qtd, v_estoque, v_estoque + v_qtd,
             left('Cancelamento combo ' || v_combo.nome || ' • ' || v_item.nome, 300), new.id, new.comanda_id, auth.uid());
        end if;
      end loop;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists deliave_tg_restaurar_estoque_pedido on public.deliave_pedidos;
create trigger deliave_tg_restaurar_estoque_pedido
  after update of status on public.deliave_pedidos
  for each row execute function public.deliave_restaurar_estoque_pedido();

create or replace function public.deliave_ajustar_estoque(
  p_produto_id uuid,
  p_novo_estoque integer,
  p_motivo text default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_atual integer;
  v_tipo text;
begin
  if not public.deliave_e_admin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_novo_estoque is null or p_novo_estoque < 0 then
    raise exception 'Informe uma quantidade de estoque válida.';
  end if;
  select estoque into v_atual from public.deliave_produtos where id = p_produto_id for update;
  if not found then raise exception 'Produto não encontrado.'; end if;
  v_atual := coalesce(v_atual, 0);
  v_tipo := case when p_novo_estoque > v_atual then 'entrada'
                 when p_novo_estoque < v_atual then 'saida' else 'ajuste' end;
  update public.deliave_produtos
  set estoque = p_novo_estoque,
      disponivel = case
        when p_novo_estoque <= 0 then false
        when v_atual <= 0 and p_novo_estoque > 0 then true
        else disponivel end
  where id = p_produto_id;
  insert into public.deliave_estoque_movimentacoes
    (produto_id, tipo, delta, saldo_anterior, saldo_novo, motivo, usuario_id)
  values
    (p_produto_id, v_tipo, p_novo_estoque - v_atual, v_atual, p_novo_estoque,
     left(coalesce(nullif(trim(p_motivo), ''), 'Ajuste manual de estoque'), 300), auth.uid());
  return p_novo_estoque;
end;
$$;

revoke all on function public.deliave_ajustar_estoque(uuid, integer, text) from public, anon;
grant execute on function public.deliave_ajustar_estoque(uuid, integer, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. CRM: vínculos com reserva/pedido, motivo de perda, modelos e metas
-- ---------------------------------------------------------------------------

alter table public.deliave_crm_negocios
  add column if not exists reserva_id uuid references public.deliave_reservas(id) on delete set null,
  add column if not exists pedido_id uuid references public.deliave_pedidos(id) on delete set null,
  add column if not exists motivo_perda text;

create unique index if not exists deliave_crm_negocios_reserva_uidx
  on public.deliave_crm_negocios (reserva_id) where reserva_id is not null;
create unique index if not exists deliave_crm_negocios_pedido_uidx
  on public.deliave_crm_negocios (pedido_id) where pedido_id is not null;

create table if not exists public.deliave_crm_templates (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (char_length(trim(nome)) between 2 and 80),
  canal text not null default 'whatsapp' check (canal in ('whatsapp', 'email')),
  assunto text,
  corpo text not null check (char_length(trim(corpo)) between 2 and 4000),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_crm_metas (
  id uuid primary key default gen_random_uuid(),
  ano integer not null check (ano between 2020 and 2100),
  mes integer not null check (mes between 1 and 12),
  meta_valor numeric(12, 2) not null default 0 check (meta_valor >= 0),
  meta_negocios integer not null default 0 check (meta_negocios >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ano, mes)
);

drop trigger if exists deliave_crm_tg_templates_updated on public.deliave_crm_templates;
create trigger deliave_crm_tg_templates_updated before update on public.deliave_crm_templates
for each row execute function public.deliave_set_updated_at();
drop trigger if exists deliave_crm_tg_metas_updated on public.deliave_crm_metas;
create trigger deliave_crm_tg_metas_updated before update on public.deliave_crm_metas
for each row execute function public.deliave_set_updated_at();

alter table public.deliave_crm_templates enable row level security;
alter table public.deliave_crm_metas enable row level security;
drop policy if exists "deliave_crm_templates_admin_all" on public.deliave_crm_templates;
create policy "deliave_crm_templates_admin_all" on public.deliave_crm_templates
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());
drop policy if exists "deliave_crm_metas_admin_all" on public.deliave_crm_metas;
create policy "deliave_crm_metas_admin_all" on public.deliave_crm_metas
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());
revoke all on table public.deliave_crm_templates, public.deliave_crm_metas from public, anon;
grant select, insert, update, delete on table public.deliave_crm_templates, public.deliave_crm_metas to authenticated;
grant all on table public.deliave_crm_templates, public.deliave_crm_metas to service_role;

insert into public.deliave_crm_templates (nome, canal, assunto, corpo)
values
  ('Confirmação de reserva', 'whatsapp', null,
   'Olá {{nome}}! Sua reserva na Deliave Experience está {{status}}. Código: {{codigo}} — {{data}} às {{hora}}, {{pessoas}} pessoa(s), mesa {{mesa}}. Qualquer alteração, fale com a gente.'),
  ('Lembrete de reserva', 'whatsapp', null,
   'Olá {{nome}}! Passando para lembrar da sua reserva na Deliave Experience: {{data}} às {{hora}}, código {{codigo}}. Esperamos você!'),
  ('Acompanhamento pós-pedido', 'whatsapp', null,
   'Olá {{nome}}! Obrigado pelo pedido na Deliave Experience. Esperamos que tenha aproveitado! Se puder, conte como foi sua experiência.'),
  ('Retorno ao cliente', 'email', 'Sentimos sua falta na Deliave Experience',
   'Olá {{nome}}, faz um tempo que não te vemos na Deliave Experience. Preparamos novidades na parrilla e adoraríamos receber você em breve.')
on conflict (nome) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Automações: reserva/pedido -> negócio + tarefa de follow-up
-- ---------------------------------------------------------------------------

create or replace function public.deliave_crm_integrar_reserva()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etapa uuid;
  v_cliente uuid;
  v_negocio uuid;
  v_acao_em timestamptz;
begin
  if exists (select 1 from public.deliave_crm_negocios where reserva_id = new.id) then
    return new;
  end if;
  select id into v_etapa from public.deliave_crm_etapas
  where ativo and tipo = 'aberto' order by ordem limit 1;
  if v_etapa is null then return new; end if;

  v_cliente := new.cliente_id;
  if v_cliente is null then
    select id into v_cliente from public.deliave_clientes where telefone = new.cliente_telefone;
  end if;
  if v_cliente is null then
    begin
      v_cliente := public.deliave_upsert_cliente(new.cliente_nome, new.cliente_telefone, new.cliente_email);
    exception when others then v_cliente := null;
    end;
  end if;

  v_acao_em := (new.data + new.hora) at time zone 'America/Bahia';
  insert into public.deliave_crm_negocios
    (titulo, cliente_id, contato_nome, contato_telefone, contato_email, etapa_id, valor, probabilidade,
     origem, proxima_acao_em, observacoes, reserva_id)
  values
    (left('Reserva ' || new.codigo || ' • ' || new.pessoas || ' pessoa(s)', 140), v_cliente,
     new.cliente_nome, new.cliente_telefone, new.cliente_email, v_etapa, 0, 35,
     'reserva', v_acao_em,
     left('Reserva criada automaticamente pelo site. ' || coalesce(new.observacoes, ''), 2000), new.id)
  returning id into v_negocio;

  insert into public.deliave_crm_atividades
    (titulo, tipo, descricao, cliente_id, negocio_id, data_hora, concluida)
  values
    (left('Confirmar reserva ' || new.codigo, 140), 'whatsapp',
     'Entrar em contato para confirmar a reserva de ' || new.pessoas || ' pessoa(s) em ' ||
     to_char(new.data, 'DD/MM/YYYY') || ' às ' || to_char(new.hora, 'HH24:MI') || '.',
     v_cliente, v_negocio,
     greatest(now() + interval '30 minutes', v_acao_em - interval '1 day'), false);

  return new;
end;
$$;

drop trigger if exists deliave_crm_tg_reserva_integracao on public.deliave_reservas;
create trigger deliave_crm_tg_reserva_integracao
  after insert on public.deliave_reservas
  for each row execute function public.deliave_crm_integrar_reserva();

create or replace function public.deliave_crm_integrar_pedido()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etapa uuid;
  v_cliente uuid;
  v_negocio uuid;
  v_existente uuid;
  v_tel text;
begin
  if new.origem <> 'site' or coalesce(new.total, 0) <= 0 then
    return new;
  end if;

  select id into v_existente from public.deliave_crm_negocios where pedido_id = new.id limit 1;
  if v_existente is not null then
    update public.deliave_crm_negocios set valor = new.total
    where id = v_existente and valor is distinct from new.total;
    return new;
  end if;

  v_tel := regexp_replace(coalesce(new.cliente_telefone, ''), '\D', '', 'g');
  select id into v_cliente from public.deliave_clientes where telefone = v_tel;
  if v_cliente is not null and exists (
    select 1 from public.deliave_crm_negocios where cliente_id = v_cliente
  ) then
    return new;
  end if;
  if v_cliente is null then
    begin
      v_cliente := public.deliave_upsert_cliente(new.cliente_nome, v_tel, new.cliente_email);
    exception when others then
      select id into v_cliente from public.deliave_clientes where telefone = v_tel;
    end;
  end if;

  select id into v_etapa from public.deliave_crm_etapas
  where ativo and tipo = 'aberto' order by ordem limit 1;
  if v_etapa is null then return new; end if;

  insert into public.deliave_crm_negocios
    (titulo, cliente_id, contato_nome, contato_telefone, contato_email, etapa_id, valor, probabilidade,
     origem, proxima_acao_em, observacoes, pedido_id)
  values
    (left('Primeiro pedido #' || new.numero || ' • ' || new.cliente_nome, 140), v_cliente,
     new.cliente_nome, new.cliente_telefone, new.cliente_email, v_etapa, new.total, 40,
     'site', now() + interval '1 day',
     left('Pedido criado automaticamente pelo site. Modalidade: ' || new.modalidade::text, 2000), new.id)
  returning id into v_negocio;

  insert into public.deliave_crm_atividades
    (titulo, tipo, descricao, cliente_id, negocio_id, data_hora, concluida)
  values
    (left('Acompanhar pedido #' || new.numero, 140), 'whatsapp',
     'Agradecer o primeiro pedido e perguntar se correu tudo bem.',
     v_cliente, v_negocio, now() + interval '1 day', false);

  return new;
end;
$$;

drop trigger if exists deliave_crm_tg_pedido_integracao on public.deliave_pedidos;
create trigger deliave_crm_tg_pedido_integracao
  after insert or update of total on public.deliave_pedidos
  for each row execute function public.deliave_crm_integrar_pedido();

-- ---------------------------------------------------------------------------
-- 4. Dashboard do CRM ampliado (metas, forecast e ganhos do mês)
-- ---------------------------------------------------------------------------

create or replace function public.deliave_crm_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_agora timestamp := (now() at time zone 'America/Bahia');
  v_hoje date := (now() at time zone 'America/Bahia')::date;
  v_inicio_mes date := date_trunc('month', (now() at time zone 'America/Bahia'))::date;
  v_resultado jsonb;
begin
  if not public.deliave_e_admin() then
    raise exception 'Acesso restrito ao CRM.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'clientes_total', (select count(*) from public.deliave_clientes),
    'clientes_novos_mes', (
      select count(*) from public.deliave_clientes
      where (created_at at time zone 'America/Bahia')::date >= v_inicio_mes
    ),
    'reservas_hoje', (
      select count(*) from public.deliave_reservas where data = v_hoje and status <> 'cancelada'
    ),
    'reservas_pendentes', (
      select count(*) from public.deliave_reservas where status = 'pendente'
    ),
    'pedidos_hoje', (
      select count(*) from public.deliave_pedidos
      where (created_at at time zone 'America/Bahia')::date = v_hoje and status <> 'cancelado'
    ),
    'faturamento_hoje', coalesce((
      select sum(total) from public.deliave_pedidos
      where (created_at at time zone 'America/Bahia')::date = v_hoje and status <> 'cancelado'
    ), 0),
    'faturamento_mes', coalesce((
      select sum(total) from public.deliave_pedidos
      where (created_at at time zone 'America/Bahia')::date >= v_inicio_mes and status <> 'cancelado'
    ), 0),
    'comandas_abertas', (select count(*) from public.deliave_comandas where status = 'aberta'),
    'cozinha_pendente', (
      select count(*) from public.deliave_pedidos where status in ('novo', 'em_preparo')
    ),
    'mesas_total', (select count(*) from public.deliave_mesas where ativa),
    'mesas_livres', (select count(*) from public.deliave_mapa_mesas() where status = 'livre'),
    'mesas_ocupadas', (select count(*) from public.deliave_mapa_mesas() where status = 'ocupada'),
    'negocios_abertos', (
      select count(*) from public.deliave_crm_negocios n
      join public.deliave_crm_etapas e on e.id = n.etapa_id
      where e.tipo = 'aberto'
    ),
    'pipeline_valor', coalesce((
      select sum(n.valor) from public.deliave_crm_negocios n
      join public.deliave_crm_etapas e on e.id = n.etapa_id
      where e.tipo = 'aberto'
    ), 0),
    'tarefas_pendentes', (select count(*) from public.deliave_crm_atividades where not concluida),
    'tarefas_atrasadas', (
      select count(*) from public.deliave_crm_atividades
      where not concluida and data_hora is not null and data_hora < now()
    ),
    'notas_total', (select count(*) from public.deliave_crm_notas),
    'forecast_ponderado', coalesce((
      select sum(n.valor * n.probabilidade / 100.0) from public.deliave_crm_negocios n
      join public.deliave_crm_etapas e on e.id = n.etapa_id
      where e.tipo = 'aberto'
    ), 0),
    'ganho_mes', coalesce((
      select sum(n.valor) from public.deliave_crm_negocios n
      join public.deliave_crm_etapas e on e.id = n.etapa_id
      where e.tipo = 'ganho'
        and (n.updated_at at time zone 'America/Bahia')::date >= v_inicio_mes
    ), 0),
    'ganhos_mes', (
      select count(*) from public.deliave_crm_negocios n
      join public.deliave_crm_etapas e on e.id = n.etapa_id
      where e.tipo = 'ganho'
        and (n.updated_at at time zone 'America/Bahia')::date >= v_inicio_mes
    ),
    'meta_mes', coalesce((
      select meta_valor from public.deliave_crm_metas
      where ano = extract(year from v_agora)::int and mes = extract(month from v_agora)::int
    ), 0),
    'meta_negocios_mes', coalesce((
      select meta_negocios from public.deliave_crm_metas
      where ano = extract(year from v_agora)::int and mes = extract(month from v_agora)::int
    ), 0)
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.deliave_crm_dashboard() from public, anon;
grant execute on function public.deliave_crm_dashboard() to authenticated, service_role;

do $$
declare
  v_tabela text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_tabela in array array['deliave_estoque_movimentacoes', 'deliave_crm_templates', 'deliave_crm_metas']
    loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', v_tabela);
      exception when duplicate_object then null;
      end;
      begin
        execute format('alter table public.%I replica identity full', v_tabela);
      exception when others then null;
      end;
    end loop;
  end if;
end;
$$;

notify pgrst, 'reload schema';
