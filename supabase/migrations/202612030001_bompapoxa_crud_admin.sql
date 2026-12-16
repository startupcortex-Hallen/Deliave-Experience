-- BOM PA POXA — evolução do CRUD administrativo:
-- 1. Múltiplos turnos de funcionamento por dia.
-- 2. Resposta do estabelecimento nas avaliações.
-- 3. Estoque por quantidade nos produtos, com baixa automática e devolução ao cancelar.

-- ---------------------------------------------------------------------------
-- 1. Horários com múltiplos turnos por dia
-- ---------------------------------------------------------------------------

create or replace function public.cardapio_exemplo_salvar_horarios(p_horarios jsonb)
returns setof public.cardapio_exemplo_horarios
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_dia integer;
  v_sequencia integer;
  v_fechado boolean;
  v_dias integer[];
begin
  if not public.cardapio_exemplo_e_admin() then
    raise exception 'Acesso restrito ao administrador.' using errcode = '42501';
  end if;

  if p_horarios is null or jsonb_typeof(p_horarios) <> 'array' then
    raise exception 'Horários inválidos.';
  end if;

  select array_agg(distinct (item->>'dia_semana')::integer)
    into v_dias
  from jsonb_array_elements(p_horarios) as item
  where item ? 'dia_semana';

  if v_dias is null then
    raise exception 'Informe os horários.';
  end if;

  for v_item in select * from jsonb_array_elements(p_horarios)
  loop
    v_dia := (v_item->>'dia_semana')::integer;
    v_sequencia := coalesce((v_item->>'sequencia')::integer, 1);
    v_fechado := coalesce((v_item->>'fechado')::boolean, false);
    if v_dia < 0 or v_dia > 6 or v_sequencia < 1 then
      raise exception 'Horário inválido.';
    end if;
    if not v_fechado then
      if nullif(v_item->>'abre', '') is null or nullif(v_item->>'fecha', '') is null then
        raise exception 'Informe abertura e fechamento.';
      end if;
    end if;
  end loop;

  delete from public.cardapio_exemplo_horarios where dia_semana = any(v_dias);

  for v_item in select * from jsonb_array_elements(p_horarios)
  loop
    v_fechado := coalesce((v_item->>'fechado')::boolean, false);
    insert into public.cardapio_exemplo_horarios (dia_semana, sequencia, fechado, abre, fecha)
    values (
      (v_item->>'dia_semana')::integer,
      coalesce((v_item->>'sequencia')::integer, 1),
      v_fechado,
      case when v_fechado then null else nullif(v_item->>'abre', '')::time end,
      case when v_fechado then null else nullif(v_item->>'fecha', '')::time end
    );
  end loop;

  return query
    select *
    from public.cardapio_exemplo_horarios
    where dia_semana = any(v_dias)
    order by dia_semana, sequencia;
end;
$$;

revoke all on function public.cardapio_exemplo_salvar_horarios(jsonb) from public, anon;
grant execute on function public.cardapio_exemplo_salvar_horarios(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Resposta do estabelecimento nas avaliações
-- ---------------------------------------------------------------------------

alter table public.cardapio_exemplo_avaliacoes
  add column if not exists resposta text check (resposta is null or char_length(resposta) <= 1000),
  add column if not exists respondido_em timestamptz;

-- ---------------------------------------------------------------------------
-- 3. Estoque por quantidade nos produtos
-- ---------------------------------------------------------------------------

alter table public.cardapio_exemplo_produtos
  add column if not exists estoque integer check (estoque is null or estoque >= 0);

create or replace function public.cardapio_exemplo_baixar_estoque_item()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_estoque integer;
begin
  if new.produto_id is null then
    return new;
  end if;

  select estoque into v_estoque
  from public.cardapio_exemplo_produtos
  where id = new.produto_id
  for update;

  if v_estoque is null then
    return new;
  end if;

  if v_estoque < new.quantidade then
    raise exception 'Estoque insuficiente para %.', new.nome using errcode = 'P0001';
  end if;

  update public.cardapio_exemplo_produtos
  set estoque = estoque - new.quantidade,
      disponivel = case when estoque - new.quantidade <= 0 then false else disponivel end
  where id = new.produto_id;

  return new;
end;
$$;

drop trigger if exists cardapio_exemplo_tg_baixar_estoque_item on public.cardapio_exemplo_itens_pedido;
create trigger cardapio_exemplo_tg_baixar_estoque_item
  before insert on public.cardapio_exemplo_itens_pedido
  for each row execute function public.cardapio_exemplo_baixar_estoque_item();

create or replace function public.cardapio_exemplo_restaurar_estoque_pedido()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'cancelado' and old.status is distinct from 'cancelado' then
    update public.cardapio_exemplo_produtos p
    set estoque = p.estoque + x.quantidade,
        disponivel = true
    from (
      select produto_id, sum(quantidade)::integer as quantidade
      from public.cardapio_exemplo_itens_pedido
      where pedido_id = new.id
        and produto_id is not null
      group by produto_id
    ) x
    where p.id = x.produto_id
      and p.estoque is not null;
  end if;
  return new;
end;
$$;

drop trigger if exists cardapio_exemplo_tg_restaurar_estoque_pedido on public.cardapio_exemplo_pedidos;
create trigger cardapio_exemplo_tg_restaurar_estoque_pedido
  after update of status on public.cardapio_exemplo_pedidos
  for each row execute function public.cardapio_exemplo_restaurar_estoque_pedido();

notify pgrst, 'reload schema';
