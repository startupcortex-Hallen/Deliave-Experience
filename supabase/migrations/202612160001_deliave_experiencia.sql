-- DELIAVE EXPERIENCE — reservas, mapa de mesas, comandas, garçons, cozinha e permissões.
-- Todos os objetos usam o prefixo deliave_ no projeto Supabase compartilhado.
-- Não altera nem remove objetos de outros aplicativos (incluindo o Bom Papo Xá).

-- ---------------------------------------------------------------------------
-- 1. Configurações de reservas e categorias
-- ---------------------------------------------------------------------------

alter table public.deliave_configuracoes
  add column if not exists reserva_ativa boolean not null default true,
  add column if not exists reserva_duracao_min integer not null default 90 check (reserva_duracao_min between 15 and 480),
  add column if not exists reserva_intervalo_min integer not null default 30 check (reserva_intervalo_min between 5 and 240),
  add column if not exists reserva_antecedencia_min integer not null default 60 check (reserva_antecedencia_min >= 0),
  add column if not exists reserva_antecedencia_max_dias integer not null default 60 check (reserva_antecedencia_max_dias between 1 and 365),
  add column if not exists reserva_confirmacao_automatica boolean not null default true,
  add column if not exists reserva_max_pessoas integer not null default 20 check (reserva_max_pessoas between 1 and 100);

alter table public.deliave_categorias
  add column if not exists permite_ponto_carne boolean not null default false;

update public.deliave_categorias
set permite_ponto_carne = true
where nome in ('Carnes na Parrilla', 'American BBQ');

-- ---------------------------------------------------------------------------
-- 2. Papéis e permissões independentes
--    admin, gerente, garcom, cozinha, cliente
-- ---------------------------------------------------------------------------

alter table public.deliave_perfis drop constraint if exists deliave_perfis_papel_check;
alter table public.deliave_perfis
  add constraint deliave_perfis_papel_check
  check (papel in ('admin', 'gerente', 'garcom', 'cozinha', 'cliente'));

create or replace function public.deliave_papel_atual()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select papel from public.deliave_perfis where id = auth.uid()), 'anon');
$$;

create or replace function public.deliave_perfil_atual()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object('papel', p.papel, 'nome', p.nome, 'id', p.id)
  from public.deliave_perfis p
  where p.id = auth.uid();
$$;

create or replace function public.deliave_e_admin_pleno()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.deliave_perfis
    where id = auth.uid() and papel = 'admin'
  );
$$;

-- Gestão da casa: administrador e gerente.
create or replace function public.deliave_e_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.deliave_perfis
    where id = auth.uid() and papel in ('admin', 'gerente')
  );
$$;

create or replace function public.deliave_e_operacao()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.deliave_perfis
    where id = auth.uid() and papel in ('admin', 'gerente', 'garcom')
  );
$$;

create or replace function public.deliave_e_cozinha()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.deliave_perfis
    where id = auth.uid() and papel in ('admin', 'gerente', 'cozinha')
  );
$$;

create or replace function public.deliave_e_equipe()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.deliave_perfis
    where id = auth.uid() and papel in ('admin', 'gerente', 'garcom', 'cozinha')
  );
$$;

revoke all on function public.deliave_papel_atual() from public, anon;
revoke all on function public.deliave_perfil_atual() from public, anon;
revoke all on function public.deliave_e_admin_pleno() from public, anon;
revoke all on function public.deliave_e_admin() from public, anon;
revoke all on function public.deliave_e_operacao() from public, anon;
revoke all on function public.deliave_e_cozinha() from public, anon;
revoke all on function public.deliave_e_equipe() from public, anon;

grant execute on function public.deliave_papel_atual() to authenticated, service_role;
grant execute on function public.deliave_perfil_atual() to authenticated, service_role;
grant execute on function public.deliave_e_admin_pleno() to authenticated, service_role;
grant execute on function public.deliave_e_admin() to authenticated, service_role;
grant execute on function public.deliave_e_operacao() to authenticated, service_role;
grant execute on function public.deliave_e_cozinha() to authenticated, service_role;
grant execute on function public.deliave_e_equipe() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Novas tabelas: clientes, funcionários, mesas, reservas e comandas
-- ---------------------------------------------------------------------------

create table if not exists public.deliave_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(trim(nome)) between 2 and 120),
  telefone text not null unique check (telefone ~ '^[0-9]{8,15}$'),
  email text check (email is null or char_length(email) <= 160),
  observacoes text check (observacoes is null or char_length(observacoes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_funcionarios (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid unique references auth.users(id) on delete set null,
  nome text not null check (char_length(trim(nome)) between 2 and 120),
  email text,
  telefone text,
  papel text not null default 'garcom' check (papel in ('admin', 'gerente', 'garcom', 'cozinha')),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_mesas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (char_length(trim(nome)) between 1 and 40),
  capacidade integer not null check (capacidade between 1 and 50),
  area text check (area is null or char_length(area) <= 60),
  posicao_x numeric(6, 2) not null default 0,
  posicao_y numeric(6, 2) not null default 0,
  bloqueada boolean not null default false,
  motivo_bloqueio text,
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_turnos_reserva (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Turno' check (char_length(trim(nome)) between 1 and 60),
  dia_semana smallint not null check (dia_semana between 0 and 6),
  abre time not null,
  fecha time not null,
  intervalo_min integer not null default 30 check (intervalo_min between 5 and 240),
  duracao_min integer not null default 90 check (duracao_min between 15 and 480),
  capacidade_por_horario integer check (capacidade_por_horario is null or capacidade_por_horario >= 1),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (abre < fecha)
);

create table if not exists public.deliave_bloqueios (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  hora_inicio time,
  hora_fim time,
  mesa_id uuid references public.deliave_mesas(id) on delete cascade,
  motivo text check (motivo is null or char_length(motivo) <= 200),
  created_at timestamptz not null default now(),
  check (
    (hora_inicio is null and hora_fim is null)
    or (hora_inicio is not null and hora_fim is not null and hora_inicio < hora_fim)
  )
);

create table if not exists public.deliave_reservas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  cliente_id uuid references public.deliave_clientes(id) on delete set null,
  cliente_nome text not null check (char_length(trim(cliente_nome)) between 2 and 120),
  cliente_telefone text not null check (cliente_telefone ~ '^[0-9]{8,15}$'),
  cliente_email text check (cliente_email is null or char_length(cliente_email) <= 160),
  data date not null,
  hora time not null,
  duracao_min integer not null default 90 check (duracao_min between 15 and 480),
  pessoas integer not null check (pessoas between 1 and 50),
  mesa_id uuid not null references public.deliave_mesas(id) on delete restrict,
  status text not null default 'pendente'
    check (status in ('pendente', 'confirmada', 'cancelada', 'concluida')),
  observacoes text check (observacoes is null or char_length(observacoes) <= 500),
  origem text not null default 'site' check (origem in ('site', 'admin', 'whatsapp')),
  criado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_comandas (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity (start with 1) unique,
  mesa_id uuid not null references public.deliave_mesas(id) on delete restrict,
  reserva_id uuid references public.deliave_reservas(id) on delete set null,
  garcom_id uuid references auth.users(id) on delete set null,
  cliente_id uuid references public.deliave_clientes(id) on delete set null,
  cliente_nome text check (cliente_nome is null or char_length(cliente_nome) <= 120),
  status text not null default 'aberta' check (status in ('aberta', 'fechada', 'cancelada')),
  aberta_em timestamptz not null default now(),
  fechada_em timestamptz,
  subtotal numeric(10, 2) not null default 0 check (subtotal >= 0),
  desconto numeric(10, 2) not null default 0 check (desconto >= 0),
  total numeric(10, 2) not null default 0 check (total >= 0),
  forma_pagamento text,
  observacoes text check (observacoes is null or char_length(observacoes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists deliave_comandas_mesa_aberta_uidx
  on public.deliave_comandas (mesa_id) where status = 'aberta';
create index if not exists deliave_comandas_status_idx on public.deliave_comandas (status, aberta_em desc);
create index if not exists deliave_reservas_data_idx on public.deliave_reservas (data, hora);
create index if not exists deliave_reservas_mesa_idx on public.deliave_reservas (mesa_id, data);
create index if not exists deliave_reservas_status_idx on public.deliave_reservas (status, data);
create index if not exists deliave_clientes_telefone_idx on public.deliave_clientes (telefone);
create index if not exists deliave_mesas_ativa_idx on public.deliave_mesas (ativa, nome);
create index if not exists deliave_turnos_dia_idx on public.deliave_turnos_reserva (dia_semana, abre);
create index if not exists deliave_bloqueios_data_idx on public.deliave_bloqueios (data);

-- ---------------------------------------------------------------------------
-- 4. Extensão das tabelas existentes (pedidos, itens, pagamentos)
-- ---------------------------------------------------------------------------

alter table public.deliave_pedidos
  add column if not exists origem text not null default 'site',
  add column if not exists comanda_id uuid references public.deliave_comandas(id) on delete set null,
  add column if not exists mesa_id uuid references public.deliave_mesas(id) on delete set null,
  add column if not exists garcom_id uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_pedidos_origem_check'
      and conrelid = 'public.deliave_pedidos'::regclass
  ) then
    alter table public.deliave_pedidos
      add constraint deliave_pedidos_origem_check
      check (origem in ('site', 'garcom', 'admin'));
  end if;
end;
$$;

create index if not exists deliave_pedidos_comanda_idx on public.deliave_pedidos (comanda_id, created_at);
create index if not exists deliave_pedidos_mesa_idx on public.deliave_pedidos (mesa_id, created_at desc);
create index if not exists deliave_pedidos_origem_idx on public.deliave_pedidos (origem, status);

alter table public.deliave_itens_pedido
  add column if not exists ponto_carne text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_itens_pedido_ponto_carne_check'
      and conrelid = 'public.deliave_itens_pedido'::regclass
  ) then
    alter table public.deliave_itens_pedido
      add constraint deliave_itens_pedido_ponto_carne_check
      check (
        ponto_carne is null
        or ponto_carne in (
          'mal_passado',
          'ao_ponto_para_malpassado',
          'ao_ponto',
          'ao_ponto_para_bem_passado',
          'bem_passado'
        )
      );
  end if;
end;
$$;

alter table public.deliave_pagamentos
  alter column pedido_id drop not null;

alter table public.deliave_pagamentos
  add column if not exists comanda_id uuid references public.deliave_comandas(id) on delete set null,
  add column if not exists forma_pagamento text,
  add column if not exists origem text not null default 'online';

alter table public.deliave_pagamentos drop constraint if exists deliave_pagamentos_provedor_check;
alter table public.deliave_pagamentos
  add constraint deliave_pagamentos_provedor_check
  check (provedor in ('infinitepay', 'manual'));

alter table public.deliave_pagamentos drop constraint if exists deliave_pagamentos_origem_check;
alter table public.deliave_pagamentos
  add constraint deliave_pagamentos_origem_check
  check (origem in ('online', 'manual', 'comanda'));

alter table public.deliave_pagamento_eventos
  add column if not exists comanda_id uuid references public.deliave_comandas(id) on delete cascade;

create index if not exists deliave_pagamentos_comanda_idx on public.deliave_pagamentos (comanda_id);
create index if not exists deliave_pagamento_eventos_comanda_idx on public.deliave_pagamento_eventos (comanda_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Triggers de atualização
-- ---------------------------------------------------------------------------

drop trigger if exists deliave_tg_clientes_updated on public.deliave_clientes;
create trigger deliave_tg_clientes_updated
  before update on public.deliave_clientes
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_tg_funcionarios_updated on public.deliave_funcionarios;
create trigger deliave_tg_funcionarios_updated
  before update on public.deliave_funcionarios
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_tg_mesas_updated on public.deliave_mesas;
create trigger deliave_tg_mesas_updated
  before update on public.deliave_mesas
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_tg_turnos_reserva_updated on public.deliave_turnos_reserva;
create trigger deliave_tg_turnos_reserva_updated
  before update on public.deliave_turnos_reserva
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_tg_reservas_updated on public.deliave_reservas;
create trigger deliave_tg_reservas_updated
  before update on public.deliave_reservas
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_tg_comandas_updated on public.deliave_comandas;
create trigger deliave_tg_comandas_updated
  before update on public.deliave_comandas
  for each row execute function public.deliave_set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Controle de concorrência e conflitos de reservas
-- ---------------------------------------------------------------------------

create or replace function public.deliave_gerar_codigo_reserva()
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_codigo text;
begin
  loop
    v_codigo := 'DLV-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.deliave_reservas where codigo = v_codigo);
  end loop;
  return v_codigo;
end;
$$;

revoke all on function public.deliave_gerar_codigo_reserva() from public, anon, authenticated;

create or replace function public.deliave_verificar_conflito_reserva()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inicio timestamp;
  v_fim timestamp;
  v_dow integer;
  v_turno public.deliave_turnos_reserva%rowtype;
  v_ocupadas integer;
begin
  -- Reservas canceladas não ocupam mesa nem capacidade.
  if new.status = 'cancelada' then
    return new;
  end if;

  -- Serializa todas as reservas da mesma data: impede duplicidade e excesso de capacidade.
  perform pg_advisory_xact_lock(hashtext('deliave_reserva:' || new.data::text));

  v_inicio := new.data + new.hora;
  v_fim := v_inicio + make_interval(mins => new.duracao_min);

  if not exists (
    select 1 from public.deliave_mesas m
    where m.id = new.mesa_id and m.ativa
  ) then
    raise exception 'Mesa inexistente ou inativa.';
  end if;

  if exists (
    select 1 from public.deliave_mesas m
    where m.id = new.mesa_id and m.bloqueada
  ) then
    raise exception 'Esta mesa está bloqueada.';
  end if;

  if exists (
    select 1 from public.deliave_bloqueios b
    where b.data = new.data
      and (b.mesa_id is null or b.mesa_id = new.mesa_id)
      and (
        b.hora_inicio is null
        or ((new.data + b.hora_inicio) < v_fim and (new.data + b.hora_fim) > v_inicio)
      )
  ) then
    raise exception 'Data ou horário bloqueado para reservas.';
  end if;

  -- O horário precisa pertencer a um turno ativo com duração compatível.
  v_dow := extract(dow from new.data)::integer;
  select t.* into v_turno
  from public.deliave_turnos_reserva t
  where t.dia_semana = v_dow
    and t.ativo
    and t.abre <= new.hora
    and v_fim <= (new.data + t.fecha)
  order by t.abre
  limit 1;

  if not found then
    raise exception 'Horário fora dos turnos de reserva configurados.';
  end if;

  -- Impede sobreposição de reservas na mesma mesa.
  if exists (
    select 1 from public.deliave_reservas r
    where r.mesa_id = new.mesa_id
      and r.data = new.data
      and r.status in ('pendente', 'confirmada')
      and r.id is distinct from new.id
      and (r.data + r.hora) < v_fim
      and (r.data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio
  ) then
    raise exception 'Já existe uma reserva para esta mesa nesse horário.';
  end if;

  -- Capacidade máxima por intervalo, quando configurada no turno.
  if v_turno.capacidade_por_horario is not null then
    select coalesce(sum(r.pessoas), 0) into v_ocupadas
    from public.deliave_reservas r
    where r.data = new.data
      and r.status in ('pendente', 'confirmada')
      and r.id is distinct from new.id
      and (r.data + r.hora) < v_fim
      and (r.data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio;

    if v_ocupadas + new.pessoas > v_turno.capacidade_por_horario then
      raise exception 'Capacidade do horário excedida. Escolha outro horário.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists deliave_tg_reservas_conflito on public.deliave_reservas;
create trigger deliave_tg_reservas_conflito
  before insert or update on public.deliave_reservas
  for each row execute function public.deliave_verificar_conflito_reserva();

-- ---------------------------------------------------------------------------
-- 7. Funções públicas de reserva
-- ---------------------------------------------------------------------------

create or replace function public.deliave_upsert_cliente(
  p_nome text,
  p_telefone text,
  p_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_tel text;
  v_nome text;
begin
  v_nome := trim(coalesce(p_nome, ''));
  v_tel := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  if char_length(v_nome) < 2 or char_length(v_nome) > 120 then
    raise exception 'Informe o nome do cliente.';
  end if;
  if char_length(v_tel) < 8 or char_length(v_tel) > 15 then
    raise exception 'Informe um telefone válido com DDD.';
  end if;

  insert into public.deliave_clientes (nome, telefone, email)
  values (v_nome, v_tel, nullif(trim(coalesce(p_email, '')), ''))
  on conflict (telefone) do update
    set nome = excluded.nome,
        email = coalesce(excluded.email, public.deliave_clientes.email),
        updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.deliave_upsert_cliente(text, text, text) from public, anon, authenticated;

create or replace function public.deliave_horarios_disponiveis(p_data date, p_pessoas integer)
returns table (
  horario time,
  disponivel boolean,
  motivo text,
  mesas_disponiveis integer,
  capacidade_restante integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_cfg public.deliave_configuracoes%rowtype;
  v_dow integer;
  v_agora timestamp;
  v_turno record;
  v_slot timestamp;
  v_slot_fim timestamp;
  v_mesas integer;
  v_ocupadas integer;
  v_cap_restante integer;
  v_bloqueado boolean;
  v_fora_periodo boolean;
  v_encerrado boolean;
begin
  select * into v_cfg from public.deliave_configuracoes where id = 1;
  if not found or not v_cfg.reserva_ativa then
    return;
  end if;
  if p_data is null then
    return;
  end if;
  if p_pessoas is null or p_pessoas < 1 or p_pessoas > v_cfg.reserva_max_pessoas then
    return;
  end if;

  v_agora := (now() at time zone 'America/Bahia');
  v_dow := extract(dow from p_data)::integer;
  v_fora_periodo := p_data < v_agora::date or p_data > (v_agora::date + v_cfg.reserva_antecedencia_max_dias);

  for v_turno in
    select * from public.deliave_turnos_reserva t
    where t.dia_semana = v_dow and t.ativo
    order by t.abre
  loop
    v_slot := p_data + v_turno.abre;
    while v_slot + make_interval(mins => v_turno.duracao_min) <= p_data + v_turno.fecha loop
      v_slot_fim := v_slot + make_interval(mins => v_turno.duracao_min);

      v_encerrado := v_slot < v_agora + make_interval(mins => v_cfg.reserva_antecedencia_min);
      v_bloqueado := exists (
        select 1 from public.deliave_bloqueios b
        where b.data = p_data
          and b.mesa_id is null
          and (
            b.hora_inicio is null
            or ((p_data + b.hora_inicio) < v_slot_fim and (p_data + b.hora_fim) > v_slot)
          )
      );

      select count(*) into v_mesas
      from public.deliave_mesas m
      where m.ativa
        and not m.bloqueada
        and m.capacidade >= p_pessoas
        and not exists (
          select 1 from public.deliave_bloqueios b
          where b.data = p_data
            and b.mesa_id = m.id
            and (
              b.hora_inicio is null
              or ((p_data + b.hora_inicio) < v_slot_fim and (p_data + b.hora_fim) > v_slot)
            )
        )
        and not exists (
          select 1 from public.deliave_reservas r
          where r.mesa_id = m.id
            and r.data = p_data
            and r.status in ('pendente', 'confirmada')
            and (p_data + r.hora) < v_slot_fim
            and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_slot
        );

      v_cap_restante := null;
      if v_turno.capacidade_por_horario is not null then
        select coalesce(sum(r.pessoas), 0) into v_ocupadas
        from public.deliave_reservas r
        where r.data = p_data
          and r.status in ('pendente', 'confirmada')
          and (p_data + r.hora) < v_slot_fim
          and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_slot;
        v_cap_restante := v_turno.capacidade_por_horario - v_ocupadas;
      end if;

      horario := v_slot::time;
      mesas_disponiveis := v_mesas;
      capacidade_restante := v_cap_restante;
      disponivel := (
        not v_fora_periodo
        and not v_encerrado
        and not v_bloqueado
        and v_mesas > 0
        and (v_cap_restante is null or v_cap_restante >= p_pessoas)
      );
      motivo := case
        when v_fora_periodo then 'fora_do_periodo'
        when v_encerrado then 'encerrado'
        when v_bloqueado then 'bloqueado'
        when v_cap_restante is not null and v_cap_restante < p_pessoas then 'esgotado'
        when v_mesas = 0 then 'esgotado'
        else null
      end;
      return next;

      v_slot := v_slot + make_interval(mins => v_turno.intervalo_min);
    end loop;
  end loop;
end;
$$;

revoke all on function public.deliave_horarios_disponiveis(date, integer) from public;
grant execute on function public.deliave_horarios_disponiveis(date, integer) to anon, authenticated, service_role;

create or replace function public.deliave_criar_reserva(
  p_data date,
  p_hora time,
  p_pessoas integer,
  p_nome text,
  p_telefone text,
  p_email text default null,
  p_observacoes text default null
)
returns table (
  id uuid,
  codigo text,
  status text,
  data date,
  hora time,
  duracao_min integer,
  mesa_nome text,
  pessoas integer
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_cfg public.deliave_configuracoes%rowtype;
  v_nome text;
  v_tel text;
  v_obs text;
  v_email text;
  v_agora timestamp;
  v_dow integer;
  v_turno public.deliave_turnos_reserva%rowtype;
  v_inicio timestamp;
  v_fim timestamp;
  v_ocupadas integer;
  v_mesa public.deliave_mesas%rowtype;
  v_cliente_id uuid;
  v_status text;
  v_codigo text;
  v_id uuid;
  v_tentativa integer := 0;
begin
  select c.* into v_cfg from public.deliave_configuracoes c where c.id = 1;
  if not found or not v_cfg.reserva_ativa then
    raise exception 'As reservas estão desativadas neste momento.';
  end if;

  v_nome := trim(coalesce(p_nome, ''));
  v_tel := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_email := nullif(trim(coalesce(p_email, '')), '');
  v_obs := nullif(trim(coalesce(p_observacoes, '')), '');

  if char_length(v_nome) < 2 or char_length(v_nome) > 120 then
    raise exception 'Informe o nome completo.';
  end if;
  if char_length(v_tel) < 8 or char_length(v_tel) > 15 then
    raise exception 'Informe um telefone válido com DDD.';
  end if;
  if v_email is not null and char_length(v_email) > 160 then
    raise exception 'E-mail inválido.';
  end if;
  if v_obs is not null and char_length(v_obs) > 500 then
    raise exception 'As observações são longas demais.';
  end if;
  if p_data is null or p_hora is null then
    raise exception 'Informe a data e o horário da reserva.';
  end if;
  if p_pessoas is null or p_pessoas < 1 or p_pessoas > v_cfg.reserva_max_pessoas then
    raise exception 'Quantidade de pessoas inválida. O limite é %.', v_cfg.reserva_max_pessoas;
  end if;

  v_agora := (now() at time zone 'America/Bahia');
  if p_data < v_agora::date then
    raise exception 'Não é possível reservar para uma data passada.';
  end if;
  if p_data > (v_agora::date + v_cfg.reserva_antecedencia_max_dias) then
    raise exception 'Data fora do período de reservas.';
  end if;
  if p_data = v_agora::date
     and (p_data + p_hora) < v_agora + make_interval(mins => v_cfg.reserva_antecedencia_min) then
    raise exception 'Este horário está muito próximo. Escolha um horário com pelo menos % minutos de antecedência.', v_cfg.reserva_antecedencia_min;
  end if;

  -- Trava por data: impede reservas simultâneas de ocuparem a mesma mesa ou excederem a capacidade.
  perform pg_advisory_xact_lock(hashtext('deliave_reserva:' || p_data::text));

  v_dow := extract(dow from p_data)::integer;
  v_inicio := p_data + p_hora;

  select t.* into v_turno
  from public.deliave_turnos_reserva t
  where t.dia_semana = v_dow
    and t.ativo
    and t.abre <= p_hora
    and v_inicio + make_interval(mins => t.duracao_min) <= (p_data + t.fecha)
  order by t.abre
  limit 1;

  if not found then
    raise exception 'Horário indisponível. Escolha outro horário.';
  end if;

  v_fim := v_inicio + make_interval(mins => v_turno.duracao_min);
  if v_fim::date <> p_data then
    raise exception 'Horário indisponível.';
  end if;

  if exists (
    select 1 from public.deliave_bloqueios b
    where b.data = p_data
      and b.mesa_id is null
      and (
        b.hora_inicio is null
        or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
      )
  ) then
    raise exception 'Data ou horário bloqueado para reservas.';
  end if;

  if v_turno.capacidade_por_horario is not null then
    select coalesce(sum(r.pessoas), 0) into v_ocupadas
    from public.deliave_reservas r
    where r.data = p_data
      and r.status in ('pendente', 'confirmada')
      and (p_data + r.hora) < v_fim
      and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio;

    if v_ocupadas + p_pessoas > v_turno.capacidade_por_horario then
      raise exception 'Este horário está esgotado. Escolha outro horário.';
    end if;
  end if;

  select m.* into v_mesa
  from public.deliave_mesas m
  where m.ativa
    and not m.bloqueada
    and m.capacidade >= p_pessoas
    and not exists (
      select 1 from public.deliave_bloqueios b
      where b.data = p_data
        and b.mesa_id = m.id
        and (
          b.hora_inicio is null
          or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
        )
    )
    and not exists (
      select 1 from public.deliave_reservas r
      where r.mesa_id = m.id
        and r.data = p_data
        and r.status in ('pendente', 'confirmada')
        and (p_data + r.hora) < v_fim
        and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio
    )
  order by m.capacidade asc, m.nome asc
  limit 1;

  if not found then
    raise exception 'Não há mesas disponíveis para esse horário e quantidade de pessoas.';
  end if;

  v_cliente_id := public.deliave_upsert_cliente(v_nome, v_tel, v_email);
  v_status := case when v_cfg.reserva_confirmacao_automatica then 'confirmada' else 'pendente' end;

  loop
    v_tentativa := v_tentativa + 1;
    if v_tentativa > 10 then
      raise exception 'Não foi possível gerar o código da reserva. Tente novamente.';
    end if;
    v_codigo := public.deliave_gerar_codigo_reserva();
    begin
      insert into public.deliave_reservas (
        codigo, cliente_id, cliente_nome, cliente_telefone, cliente_email,
        data, hora, duracao_min, pessoas, mesa_id, status, observacoes, origem
      ) values (
        v_codigo, v_cliente_id, v_nome, v_tel, v_email,
        p_data, p_hora, v_turno.duracao_min, p_pessoas, v_mesa.id, v_status, v_obs, 'site'
      ) returning deliave_reservas.id into v_id;
      exit;
    exception when unique_violation then
      -- tenta outro código
    end;
  end loop;

  return query
    select v_id, v_codigo, v_status, p_data, p_hora, v_turno.duracao_min, v_mesa.nome, p_pessoas;
end;
$$;

revoke all on function public.deliave_criar_reserva(date, time, integer, text, text, text, text) from public;
grant execute on function public.deliave_criar_reserva(date, time, integer, text, text, text, text) to anon, authenticated, service_role;

create or replace function public.deliave_consultar_reserva(p_codigo text, p_telefone text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', r.id,
    'codigo', r.codigo,
    'status', r.status,
    'data', r.data,
    'hora', r.hora,
    'duracao_min', r.duracao_min,
    'pessoas', r.pessoas,
    'cliente_nome', r.cliente_nome,
    'observacoes', r.observacoes,
    'mesa_nome', m.nome,
    'mesa_capacidade', m.capacidade,
    'criado_em', r.created_at
  )
  from public.deliave_reservas r
  join public.deliave_mesas m on m.id = r.mesa_id
  where upper(r.codigo) = upper(trim(coalesce(p_codigo, '')))
    and r.cliente_telefone = regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')
  limit 1;
$$;

revoke all on function public.deliave_consultar_reserva(text, text) from public;
grant execute on function public.deliave_consultar_reserva(text, text) to anon, authenticated, service_role;

create or replace function public.deliave_admin_status_reserva(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.deliave_e_operacao() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_status not in ('pendente', 'confirmada', 'cancelada', 'concluida') then
    raise exception 'Status de reserva inválido.';
  end if;
  update public.deliave_reservas set status = p_status where id = p_id;
  if not found then
    raise exception 'Reserva não encontrada.';
  end if;
end;
$$;

revoke all on function public.deliave_admin_status_reserva(uuid, text) from public, anon;
grant execute on function public.deliave_admin_status_reserva(uuid, text) to authenticated, service_role;

create or replace function public.deliave_admin_reagendar_reserva(
  p_id uuid,
  p_data date,
  p_hora time,
  p_pessoas integer default null,
  p_mesa_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reserva public.deliave_reservas%rowtype;
  v_cfg public.deliave_configuracoes%rowtype;
  v_pessoas integer;
  v_agora timestamp;
  v_dow integer;
  v_turno public.deliave_turnos_reserva%rowtype;
  v_inicio timestamp;
  v_fim timestamp;
  v_mesa_id uuid;
begin
  if not public.deliave_e_operacao() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_data is null or p_hora is null then
    raise exception 'Informe a nova data e o novo horário.';
  end if;

  select * into v_cfg from public.deliave_configuracoes where id = 1;
  select * into v_reserva from public.deliave_reservas where id = p_id for update;
  if not found then
    raise exception 'Reserva não encontrada.';
  end if;
  if v_reserva.status in ('cancelada', 'concluida') then
    raise exception 'Reservas canceladas ou concluídas não podem ser reagendadas.';
  end if;

  v_pessoas := coalesce(p_pessoas, v_reserva.pessoas);
  if v_pessoas < 1 or v_pessoas > v_cfg.reserva_max_pessoas then
    raise exception 'Quantidade de pessoas inválida.';
  end if;

  v_agora := (now() at time zone 'America/Bahia');
  if p_data < v_agora::date then
    raise exception 'Não é possível reagendar para uma data passada.';
  end if;
  if p_data > (v_agora::date + v_cfg.reserva_antecedencia_max_dias) then
    raise exception 'Data fora do período de reservas.';
  end if;

  perform pg_advisory_xact_lock(hashtext('deliave_reserva:' || p_data::text));

  v_dow := extract(dow from p_data)::integer;
  v_inicio := p_data + p_hora;

  select t.* into v_turno
  from public.deliave_turnos_reserva t
  where t.dia_semana = v_dow
    and t.ativo
    and t.abre <= p_hora
    and v_inicio + make_interval(mins => t.duracao_min) <= (p_data + t.fecha)
  order by t.abre
  limit 1;
  if not found then
    raise exception 'Horário indisponível. Escolha outro horário.';
  end if;
  v_fim := v_inicio + make_interval(mins => v_turno.duracao_min);

  if p_mesa_id is not null then
    select m.id into v_mesa_id
    from public.deliave_mesas m
    where m.id = p_mesa_id and m.ativa and not m.bloqueada and m.capacidade >= v_pessoas;
    if not found then
      raise exception 'Mesa inválida para a quantidade de pessoas.';
    end if;
  else
    select m.id into v_mesa_id
    from public.deliave_mesas m
    where m.ativa
      and not m.bloqueada
      and m.capacidade >= v_pessoas
      and not exists (
        select 1 from public.deliave_bloqueios b
        where b.data = p_data
          and b.mesa_id = m.id
          and (
            b.hora_inicio is null
            or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
          )
      )
      and not exists (
        select 1 from public.deliave_reservas r
        where r.mesa_id = m.id
          and r.id <> p_id
          and r.data = p_data
          and r.status in ('pendente', 'confirmada')
          and (p_data + r.hora) < v_fim
          and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio
      )
    order by case when m.id = v_reserva.mesa_id then 0 else 1 end, m.capacidade asc, m.nome asc
    limit 1;
    if not found then
      raise exception 'Não há mesas disponíveis para esse horário e quantidade de pessoas.';
    end if;
  end if;

  update public.deliave_reservas
  set data = p_data,
      hora = p_hora,
      duracao_min = v_turno.duracao_min,
      pessoas = v_pessoas,
      mesa_id = v_mesa_id,
      origem = case when origem = 'site' then 'admin' else origem end
  where id = p_id;
end;
$$;

revoke all on function public.deliave_admin_reagendar_reserva(uuid, date, time, integer, uuid) from public, anon;
grant execute on function public.deliave_admin_reagendar_reserva(uuid, date, time, integer, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Mapa de mesas
-- ---------------------------------------------------------------------------

create or replace function public.deliave_mapa_mesas()
returns table (
  id uuid,
  nome text,
  capacidade integer,
  area text,
  posicao_x numeric,
  posicao_y numeric,
  ativa boolean,
  bloqueada boolean,
  motivo_bloqueio text,
  status text,
  reserva_id uuid,
  reserva_codigo text,
  reserva_hora time,
  reserva_cliente text,
  reserva_pessoas integer,
  reserva_status text,
  comanda_id uuid,
  comanda_numero bigint,
  comanda_total numeric,
  comanda_aberta_em timestamptz,
  comanda_garcom text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with agora as (
    select
      (now() at time zone 'America/Bahia') as ts,
      (now() at time zone 'America/Bahia')::date as dia,
      (now() at time zone 'America/Bahia')::time as hora
  ),
  abertas as (
    select c.* from public.deliave_comandas c where c.status = 'aberta'
  ),
  reservas_ativas as (
    select distinct on (r.mesa_id) r.*
    from public.deliave_reservas r, agora a
    where r.data = a.dia
      and r.status in ('pendente', 'confirmada')
      and (r.data + r.hora) <= a.ts + interval '3 hours'
      and (r.data + r.hora + make_interval(mins => r.duracao_min)) > a.ts
    order by r.mesa_id, (r.data + r.hora) asc
  ),
  bloqueios_hoje as (
    select b.*
    from public.deliave_bloqueios b, agora a
    where b.data = a.dia
      and (b.hora_inicio is null or (a.hora >= b.hora_inicio and a.hora < b.hora_fim))
  )
  select
    m.id,
    m.nome,
    m.capacidade,
    m.area,
    m.posicao_x,
    m.posicao_y,
    m.ativa,
    (m.bloqueada or exists (select 1 from bloqueios_hoje b where b.mesa_id is null)) as bloqueada,
    coalesce(
      m.motivo_bloqueio,
      (select b.motivo from bloqueios_hoje b where b.mesa_id = m.id or b.mesa_id is null limit 1)
    ) as motivo_bloqueio,
    case
      when ca.id is not null then 'ocupada'
      when m.bloqueada or exists (
        select 1 from bloqueios_hoje b where b.mesa_id is null or b.mesa_id = m.id
      ) then 'bloqueada'
      when ra.id is not null then 'reservada'
      else 'livre'
    end as status,
    ra.id,
    ra.codigo,
    ra.hora,
    ra.cliente_nome,
    ra.pessoas,
    ra.status,
    ca.id,
    ca.numero,
    ca.total,
    ca.aberta_em,
    (select p.nome from public.deliave_perfis p where p.id = ca.garcom_id)
  from public.deliave_mesas m
  left join abertas ca on ca.mesa_id = m.id
  left join reservas_ativas ra on ra.mesa_id = m.id
  where public.deliave_e_equipe()
  order by m.nome;
$$;

revoke all on function public.deliave_mapa_mesas() from public, anon;
grant execute on function public.deliave_mapa_mesas() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9. Comandas, pedidos internos, cozinha e fechamento
-- ---------------------------------------------------------------------------

create or replace function public.deliave_abrir_comanda(
  p_mesa_id uuid,
  p_cliente_nome text default null,
  p_observacoes text default null
)
returns table (
  id uuid,
  numero bigint,
  mesa_id uuid,
  mesa_nome text,
  status text,
  aberta_em timestamptz
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_mesa public.deliave_mesas%rowtype;
  v_id uuid;
  v_numero bigint;
  v_aberta_em timestamptz;
  v_reserva_id uuid;
  v_obs text;
begin
  if not public.deliave_e_operacao() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select m.* into v_mesa from public.deliave_mesas m where m.id = p_mesa_id for update;
  if not found or not v_mesa.ativa then
    raise exception 'Mesa não encontrada ou inativa.';
  end if;
  if v_mesa.bloqueada then
    raise exception 'Esta mesa está bloqueada.';
  end if;
  if exists (
    select 1 from public.deliave_comandas c
    where c.mesa_id = p_mesa_id and c.status = 'aberta'
  ) then
    raise exception 'Esta mesa já possui uma comanda aberta.';
  end if;

  v_obs := nullif(trim(coalesce(p_observacoes, '')), '');
  if v_obs is not null and char_length(v_obs) > 1000 then
    raise exception 'As observações são longas demais.';
  end if;

  select r.id into v_reserva_id
  from public.deliave_reservas r
  where r.mesa_id = p_mesa_id
    and r.data = (now() at time zone 'America/Bahia')::date
    and r.status in ('pendente', 'confirmada')
    and (r.data + r.hora + make_interval(mins => r.duracao_min)) > (now() at time zone 'America/Bahia')
  order by (r.data + r.hora)
  limit 1;

  insert into public.deliave_comandas (mesa_id, reserva_id, garcom_id, cliente_nome, observacoes)
  values (
    p_mesa_id,
    v_reserva_id,
    auth.uid(),
    nullif(trim(coalesce(p_cliente_nome, '')), ''),
    v_obs
  )
  returning deliave_comandas.id, deliave_comandas.numero, deliave_comandas.aberta_em
    into v_id, v_numero, v_aberta_em;

  return query
    select v_id, v_numero, p_mesa_id, v_mesa.nome, 'aberta'::text, v_aberta_em;
end;
$$;

revoke all on function public.deliave_abrir_comanda(uuid, text, text) from public, anon;
grant execute on function public.deliave_abrir_comanda(uuid, text, text) to authenticated, service_role;

create or replace function public.deliave_recalcular_comanda(p_comanda_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.deliave_comandas c
  set subtotal = coalesce((
        select sum(p.subtotal)
        from public.deliave_pedidos p
        where p.comanda_id = c.id and p.status <> 'cancelado'
      ), 0),
      total = greatest(0, coalesce((
        select sum(p.total)
        from public.deliave_pedidos p
        where p.comanda_id = c.id and p.status <> 'cancelado'
      ), 0) - c.desconto)
  where c.id = p_comanda_id and c.status = 'aberta';
$$;

revoke all on function public.deliave_recalcular_comanda(uuid) from public, anon, authenticated, service_role;

create or replace function public.deliave_enviar_pedido_comanda(
  p_comanda_id uuid,
  p_itens jsonb,
  p_observacoes text default null
)
returns table (
  pedido_id uuid,
  numero bigint,
  total numeric
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_comanda public.deliave_comandas%rowtype;
  v_mesa public.deliave_mesas%rowtype;
  v_pedido_id uuid;
  v_numero bigint;
  v_item jsonb;
  v_qtd integer;
  v_produto public.deliave_produtos%rowtype;
  v_combo public.deliave_combos%rowtype;
  v_addon_ids uuid[];
  v_addons jsonb;
  v_soma_adicionais numeric;
  v_preco_unitario numeric;
  v_subtotal numeric := 0;
  v_obs text;
  v_ponto text;
  v_item_obs text;
  v_nome_cliente text;
  v_grupo record;
  v_grupo_qtd integer;
  v_qtd_adicionais integer;
begin
  if not public.deliave_e_operacao() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select * into v_comanda from public.deliave_comandas where id = p_comanda_id for update;
  if not found then
    raise exception 'Comanda não encontrada.';
  end if;
  if v_comanda.status <> 'aberta' then
    raise exception 'Esta comanda não está aberta.';
  end if;

  select * into v_mesa from public.deliave_mesas where id = v_comanda.mesa_id;
  if not found then
    raise exception 'Mesa da comanda não encontrada.';
  end if;

  v_obs := nullif(trim(coalesce(p_observacoes, '')), '');
  if v_obs is not null and char_length(v_obs) > 1000 then
    raise exception 'As observações são longas demais.';
  end if;

  if p_itens is null or jsonb_typeof(p_itens) <> 'array'
     or jsonb_array_length(p_itens) < 1 or jsonb_array_length(p_itens) > 50 then
    raise exception 'Informe ao menos um item para enviar à cozinha.';
  end if;

  v_nome_cliente := coalesce(nullif(trim(v_comanda.cliente_nome), ''), 'Mesa ' || v_mesa.nome);

  insert into public.deliave_pedidos (
    cliente_nome, cliente_telefone, modalidade, forma_pagamento,
    status, status_pagamento, subtotal, taxa_entrega, desconto, total,
    observacoes, origem, comanda_id, mesa_id, garcom_id
  ) values (
    left(v_nome_cliente, 120), '0000000000', 'mesa', 'dinheiro',
    'novo', 'pendente', 0, 0, 0, 0,
    v_obs, 'garcom', v_comanda.id, v_comanda.mesa_id, auth.uid()
  )
  returning deliave_pedidos.id, deliave_pedidos.numero into v_pedido_id, v_numero;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_qtd := coalesce((v_item->>'quantidade')::integer, 0);
    if v_qtd < 1 or v_qtd > 50 then
      raise exception 'Quantidade inválida em um dos itens.';
    end if;

    v_ponto := nullif(trim(coalesce(v_item->>'ponto_carne', '')), '');
    if v_ponto is not null and v_ponto not in (
      'mal_passado', 'ao_ponto_para_malpassado', 'ao_ponto',
      'ao_ponto_para_bem_passado', 'bem_passado'
    ) then
      raise exception 'Ponto da carne inválido.';
    end if;

    v_item_obs := left(nullif(trim(coalesce(v_item->>'observacao', '')), ''), 200);

    v_addons := '[]'::jsonb;
    v_addon_ids := '{}'::uuid[];
    v_soma_adicionais := 0;

    if nullif(v_item->>'produto_id', '') is not null then
      select p.* into v_produto
      from public.deliave_produtos p
      join public.deliave_categorias c on c.id = p.categoria_id
      where p.id = (v_item->>'produto_id')::uuid
        and p.ativo
        and c.ativo;
      if not found then
        raise exception 'Um dos produtos não está mais disponível.';
      end if;
      if not v_produto.disponivel then
        raise exception 'O produto % está esgotado.', v_produto.nome;
      end if;

      select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_addon_ids
      from jsonb_array_elements_text(coalesce(v_item->'adicionais', '[]'::jsonb)) x;

      v_qtd_adicionais := cardinality(v_addon_ids);
      if v_qtd_adicionais > 20 then
        raise exception 'Adicionais demais em um dos itens.';
      end if;
      if v_qtd_adicionais < v_produto.min_adicionais then
        raise exception 'Escolha os adicionais obrigatórios de %.', v_produto.nome;
      end if;
      if v_qtd_adicionais > v_produto.max_adicionais then
        raise exception 'Adicionais demais em %.', v_produto.nome;
      end if;

      select count(*) into v_grupo_qtd
      from public.deliave_adicionais a
      where a.id = any(v_addon_ids)
        and a.produto_id = v_produto.id
        and a.disponivel;
      if v_grupo_qtd <> v_qtd_adicionais then
        raise exception 'Um dos adicionais não está mais disponível.';
      end if;

      for v_grupo in
        select a.grupo, max(a.min_qtd) as min_qtd, max(a.max_qtd) as max_qtd,
               bool_or(a.obrigatorio) as obrigatorio
        from public.deliave_adicionais a
        where a.produto_id = v_produto.id and a.disponivel
        group by a.grupo
      loop
        select count(*) into v_grupo_qtd
        from public.deliave_adicionais a
        where a.produto_id = v_produto.id
          and a.disponivel
          and a.grupo = v_grupo.grupo
          and a.id = any(v_addon_ids);
        if (v_grupo.obrigatorio and v_grupo_qtd = 0) or v_grupo_qtd < v_grupo.min_qtd then
          raise exception 'Escolha ao menos % opção(ões) do grupo %.',
            greatest(v_grupo.min_qtd, case when v_grupo.obrigatorio then 1 else 0 end),
            v_grupo.grupo;
        end if;
        if v_grupo_qtd > v_grupo.max_qtd then
          raise exception 'Escolha no máximo % opção(ões) do grupo %.', v_grupo.max_qtd, v_grupo.grupo;
        end if;
      end loop;

      select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'preco', a.preco) order by a.ordem), '[]'::jsonb),
             coalesce(sum(a.preco), 0)
        into v_addons, v_soma_adicionais
      from public.deliave_adicionais a
      where a.id = any(v_addon_ids)
        and a.produto_id = v_produto.id
        and a.disponivel;

      v_preco_unitario := coalesce(v_produto.preco_promocional, v_produto.preco) + v_soma_adicionais;

      insert into public.deliave_itens_pedido
        (pedido_id, produto_id, nome, preco_unitario, quantidade, adicionais, observacao, ponto_carne)
      values
        (v_pedido_id, v_produto.id, v_produto.nome, v_preco_unitario, v_qtd, v_addons, v_item_obs, v_ponto);

    elsif nullif(v_item->>'combo_id', '') is not null then
      select c.* into v_combo
      from public.deliave_combos c
      where c.id = (v_item->>'combo_id')::uuid and c.ativo;
      if not found then
        raise exception 'Um dos combos não está mais disponível.';
      end if;
      if not v_combo.disponivel then
        raise exception 'O combo % está esgotado.', v_combo.nome;
      end if;
      if not exists (
        select 1 from public.deliave_combo_itens ci where ci.combo_id = v_combo.id
      ) then
        raise exception 'O combo % está indisponível.', v_combo.nome;
      end if;
      if exists (
        select 1
        from public.deliave_combo_itens ci
        join public.deliave_produtos p on p.id = ci.produto_id
        join public.deliave_categorias cat on cat.id = p.categoria_id
        where ci.combo_id = v_combo.id
          and (not p.ativo or not p.disponivel or not cat.ativo)
      ) then
        raise exception 'O combo % possui um item indisponível.', v_combo.nome;
      end if;

      v_preco_unitario := v_combo.preco;
      insert into public.deliave_itens_pedido
        (pedido_id, combo_id, nome, preco_unitario, quantidade, adicionais, observacao, ponto_carne)
      values
        (v_pedido_id, v_combo.id, v_combo.nome, v_preco_unitario, v_qtd, '[]'::jsonb, v_item_obs, v_ponto);
    else
      raise exception 'Item inválido no pedido.';
    end if;

    v_subtotal := v_subtotal + (v_preco_unitario * v_qtd);
  end loop;

  v_subtotal := round(v_subtotal, 2);
  update public.deliave_pedidos
  set subtotal = v_subtotal, total = v_subtotal
  where id = v_pedido_id;

  perform public.deliave_recalcular_comanda(v_comanda.id);

  return query select v_pedido_id, v_numero, v_subtotal;
end;
$$;

revoke all on function public.deliave_enviar_pedido_comanda(uuid, jsonb, text) from public, anon;
grant execute on function public.deliave_enviar_pedido_comanda(uuid, jsonb, text) to authenticated, service_role;

create or replace function public.deliave_atualizar_status_pedido(p_pedido_id uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido public.deliave_pedidos%rowtype;
  v_cozinha boolean := public.deliave_e_cozinha();
  v_operacao boolean := public.deliave_e_operacao();
  v_valido boolean := false;
begin
  if not (v_cozinha or v_operacao) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select * into v_pedido from public.deliave_pedidos where id = p_pedido_id for update;
  if not found then
    raise exception 'Pedido não encontrado.';
  end if;

  if p_status not in ('novo', 'em_preparo', 'pronto', 'saiu_entrega', 'entregue', 'retirado', 'cancelado') then
    raise exception 'Status inválido.';
  end if;

  if v_pedido.status::text = p_status then
    return;
  end if;

  if p_status = 'em_preparo' and v_pedido.status = 'novo' then
    v_valido := true;
  elsif p_status = 'pronto' and v_pedido.status = 'em_preparo' then
    v_valido := true;
  elsif p_status = 'entregue' and v_pedido.status in ('pronto', 'saiu_entrega') then
    v_valido := v_operacao;
  elsif p_status = 'retirado' and v_pedido.status = 'pronto' then
    v_valido := v_operacao;
  elsif p_status = 'saiu_entrega' and v_pedido.status = 'pronto' then
    v_valido := v_operacao;
  elsif p_status = 'cancelado' and v_pedido.status not in ('entregue', 'retirado', 'cancelado') then
    v_valido := v_operacao and public.deliave_e_admin();
  end if;

  if not v_valido then
    raise exception 'Transição de status não permitida para o seu perfil.';
  end if;

  update public.deliave_pedidos set status = p_status::public.deliave_status_pedido where id = p_pedido_id;

  if v_pedido.comanda_id is not null then
    perform public.deliave_recalcular_comanda(v_pedido.comanda_id);
  end if;
end;
$$;

revoke all on function public.deliave_atualizar_status_pedido(uuid, text) from public, anon;
grant execute on function public.deliave_atualizar_status_pedido(uuid, text) to authenticated, service_role;

create or replace function public.deliave_fechar_comanda(
  p_comanda_id uuid,
  p_forma_pagamento text default 'dinheiro',
  p_desconto numeric default 0,
  p_observacoes text default null
)
returns table (
  comanda_id uuid,
  subtotal numeric,
  desconto numeric,
  total numeric
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_comanda public.deliave_comandas%rowtype;
  v_abertos integer;
  v_subtotal numeric := 0;
  v_desconto numeric := 0;
  v_total numeric := 0;
  v_pagamento_id uuid;
  v_tipo text;
  v_obs text;
begin
  if not public.deliave_e_operacao() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select * into v_comanda from public.deliave_comandas where id = p_comanda_id for update;
  if not found then
    raise exception 'Comanda não encontrada.';
  end if;
  if v_comanda.status <> 'aberta' then
    raise exception 'Esta comanda não está aberta.';
  end if;

  if p_forma_pagamento is null or p_forma_pagamento not in ('dinheiro', 'pix', 'cartao', 'transferencia') then
    raise exception 'Forma de pagamento inválida.';
  end if;

  select count(*) into v_abertos
  from public.deliave_pedidos p
  where p.comanda_id = p_comanda_id
    and p.status in ('novo', 'em_preparo', 'pronto', 'saiu_entrega');
  if v_abertos > 0 then
    raise exception 'Ainda há pedidos em preparação nesta comanda.';
  end if;

  select coalesce(sum(p.total), 0) into v_subtotal
  from public.deliave_pedidos p
  where p.comanda_id = p_comanda_id and p.status <> 'cancelado';
  v_subtotal := round(v_subtotal, 2);

  v_desconto := least(greatest(coalesce(p_desconto, 0), 0), v_subtotal);
  v_desconto := round(v_desconto, 2);
  v_total := round(v_subtotal - v_desconto, 2);
  v_obs := nullif(trim(coalesce(p_observacoes, '')), '');
  if v_obs is not null and char_length(v_obs) > 1000 then
    raise exception 'As observações são longas demais.';
  end if;

  update public.deliave_comandas
  set status = 'fechada',
      fechada_em = now(),
      subtotal = v_subtotal,
      desconto = v_desconto,
      total = v_total,
      forma_pagamento = p_forma_pagamento,
      observacoes = coalesce(v_obs, observacoes)
  where id = p_comanda_id;

  v_tipo := case when p_forma_pagamento in ('pix', 'cartao') then p_forma_pagamento else 'online' end;

  insert into public.deliave_pagamentos (
    pedido_id, comanda_id, provedor, ambiente, tipo, status, metodo, valor, moeda,
    gateway_external_reference, idempotency_key, origem, forma_pagamento,
    aprovado_em, sincronizado_em
  ) values (
    null, p_comanda_id, 'manual', 'producao', v_tipo, 'aprovado', p_forma_pagamento, v_total, 'BRL',
    'comanda:' || p_comanda_id::text, 'comanda:' || p_comanda_id::text, 'comanda', p_forma_pagamento,
    now(), now()
  ) returning id into v_pagamento_id;

  insert into public.deliave_pagamento_eventos (
    pagamento_id, pedido_id, comanda_id, origem, evento, status_anterior, status_novo, detalhe
  ) values (
    v_pagamento_id, null, p_comanda_id, 'admin', 'comanda_fechada', null, 'aprovado',
    jsonb_build_object('forma_pagamento', p_forma_pagamento, 'subtotal', v_subtotal, 'desconto', v_desconto, 'total', v_total)
  );

  return query select p_comanda_id, v_subtotal, v_desconto, v_total;
end;
$$;

revoke all on function public.deliave_fechar_comanda(uuid, text, numeric, text) from public, anon;
grant execute on function public.deliave_fechar_comanda(uuid, text, numeric, text) to authenticated, service_role;

create or replace function public.deliave_cancelar_comanda(p_comanda_id uuid, p_motivo text default null)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_comanda public.deliave_comandas%rowtype;
  v_obs text;
begin
  if not public.deliave_e_admin() then
    raise exception 'Apenas administrador ou gerente pode cancelar comandas.' using errcode = '42501';
  end if;

  select * into v_comanda from public.deliave_comandas where id = p_comanda_id for update;
  if not found then
    raise exception 'Comanda não encontrada.';
  end if;
  if v_comanda.status <> 'aberta' then
    raise exception 'Apenas comandas abertas podem ser canceladas.';
  end if;

  v_obs := nullif(trim(coalesce(p_motivo, '')), '');

  update public.deliave_pedidos
  set status = 'cancelado'
  where comanda_id = p_comanda_id
    and status not in ('entregue', 'retirado', 'cancelado');

  update public.deliave_comandas
  set status = 'cancelada',
      fechada_em = now(),
      subtotal = 0,
      desconto = 0,
      total = 0,
      observacoes = coalesce(v_obs, observacoes)
  where id = p_comanda_id;
end;
$$;

revoke all on function public.deliave_cancelar_comanda(uuid, text) from public, anon;
grant execute on function public.deliave_cancelar_comanda(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10. RLS das novas tabelas e permissões operacionais
-- ---------------------------------------------------------------------------

alter table public.deliave_clientes enable row level security;
alter table public.deliave_funcionarios enable row level security;
alter table public.deliave_mesas enable row level security;
alter table public.deliave_turnos_reserva enable row level security;
alter table public.deliave_bloqueios enable row level security;
alter table public.deliave_reservas enable row level security;
alter table public.deliave_comandas enable row level security;

drop policy if exists "deliave_clientes_operacao_all" on public.deliave_clientes;
create policy "deliave_clientes_operacao_all" on public.deliave_clientes
for all to authenticated using (public.deliave_e_operacao()) with check (public.deliave_e_operacao());

drop policy if exists "deliave_funcionarios_admin_all" on public.deliave_funcionarios;
create policy "deliave_funcionarios_admin_all" on public.deliave_funcionarios
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());

drop policy if exists "deliave_funcionarios_select_proprio" on public.deliave_funcionarios;
create policy "deliave_funcionarios_select_proprio" on public.deliave_funcionarios
for select to authenticated using (usuario_id = auth.uid() or public.deliave_e_admin() or public.deliave_e_equipe());

drop policy if exists "deliave_mesas_equipe_select" on public.deliave_mesas;
create policy "deliave_mesas_equipe_select" on public.deliave_mesas
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_mesas_admin_all" on public.deliave_mesas;
create policy "deliave_mesas_admin_all" on public.deliave_mesas
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());

drop policy if exists "deliave_turnos_equipe_select" on public.deliave_turnos_reserva;
create policy "deliave_turnos_equipe_select" on public.deliave_turnos_reserva
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_turnos_admin_all" on public.deliave_turnos_reserva;
create policy "deliave_turnos_admin_all" on public.deliave_turnos_reserva
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());

drop policy if exists "deliave_bloqueios_equipe_select" on public.deliave_bloqueios;
create policy "deliave_bloqueios_equipe_select" on public.deliave_bloqueios
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_bloqueios_admin_all" on public.deliave_bloqueios;
create policy "deliave_bloqueios_admin_all" on public.deliave_bloqueios
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());

drop policy if exists "deliave_reservas_operacao_select" on public.deliave_reservas;
create policy "deliave_reservas_operacao_select" on public.deliave_reservas
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_reservas_operacao_insert" on public.deliave_reservas;
create policy "deliave_reservas_operacao_insert" on public.deliave_reservas
for insert to authenticated with check (public.deliave_e_operacao());

drop policy if exists "deliave_reservas_operacao_update" on public.deliave_reservas;
create policy "deliave_reservas_operacao_update" on public.deliave_reservas
for update to authenticated using (public.deliave_e_operacao()) with check (public.deliave_e_operacao());

drop policy if exists "deliave_reservas_admin_delete" on public.deliave_reservas;
create policy "deliave_reservas_admin_delete" on public.deliave_reservas
for delete to authenticated using (public.deliave_e_admin());

drop policy if exists "deliave_comandas_equipe_select" on public.deliave_comandas;
create policy "deliave_comandas_equipe_select" on public.deliave_comandas
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_comandas_operacao_all" on public.deliave_comandas;
create policy "deliave_comandas_operacao_all" on public.deliave_comandas
for all to authenticated using (public.deliave_e_operacao()) with check (public.deliave_e_operacao());

drop policy if exists "deliave_pedidos_operacao_all" on public.deliave_pedidos;
create policy "deliave_pedidos_operacao_all" on public.deliave_pedidos
for all to authenticated using (public.deliave_e_operacao()) with check (public.deliave_e_operacao());

drop policy if exists "deliave_pedidos_cozinha_select" on public.deliave_pedidos;
create policy "deliave_pedidos_cozinha_select" on public.deliave_pedidos
for select to authenticated using (public.deliave_e_cozinha());

drop policy if exists "deliave_itens_operacao_all" on public.deliave_itens_pedido;
create policy "deliave_itens_operacao_all" on public.deliave_itens_pedido
for all to authenticated using (public.deliave_e_operacao()) with check (public.deliave_e_operacao());

drop policy if exists "deliave_itens_cozinha_select" on public.deliave_itens_pedido;
create policy "deliave_itens_cozinha_select" on public.deliave_itens_pedido
for select to authenticated using (public.deliave_e_cozinha());

drop policy if exists "deliave_historico_cozinha_select" on public.deliave_historico_pedidos;
create policy "deliave_historico_cozinha_select" on public.deliave_historico_pedidos
for select to authenticated using (public.deliave_e_cozinha());

drop policy if exists "deliave_historico_operacao_select" on public.deliave_historico_pedidos;
create policy "deliave_historico_operacao_select" on public.deliave_historico_pedidos
for select to authenticated using (public.deliave_e_operacao());

drop policy if exists "deliave_pagamentos_operacao_select" on public.deliave_pagamentos;
create policy "deliave_pagamentos_operacao_select" on public.deliave_pagamentos
for select to authenticated using (public.deliave_e_operacao());

drop policy if exists "deliave_pagamento_eventos_operacao_select" on public.deliave_pagamento_eventos;
create policy "deliave_pagamento_eventos_operacao_select" on public.deliave_pagamento_eventos
for select to authenticated using (public.deliave_e_operacao());

grant select, insert, update, delete on table
  public.deliave_clientes,
  public.deliave_funcionarios,
  public.deliave_mesas,
  public.deliave_turnos_reserva,
  public.deliave_bloqueios,
  public.deliave_reservas,
  public.deliave_comandas
to authenticated;

grant usage, select on sequence public.deliave_comandas_numero_seq to authenticated, service_role;

grant all on table
  public.deliave_clientes,
  public.deliave_funcionarios,
  public.deliave_mesas,
  public.deliave_turnos_reserva,
  public.deliave_bloqueios,
  public.deliave_reservas,
  public.deliave_comandas
to service_role;

-- ---------------------------------------------------------------------------
-- 11. Realtime para mapa de mesas, reservas, comandas e cozinha
-- ---------------------------------------------------------------------------

do $$
declare
  v_tabela text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_tabela in array array[
      'deliave_mesas',
      'deliave_reservas',
      'deliave_comandas',
      'deliave_pedidos',
      'deliave_itens_pedido',
      'deliave_clientes',
      'deliave_bloqueios'
    ]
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

-- ---------------------------------------------------------------------------
-- 12. Configuração inicial Deliave (turnos de reserva e textos)
-- ---------------------------------------------------------------------------

insert into public.deliave_turnos_reserva (nome, dia_semana, abre, fecha, intervalo_min, duracao_min, capacidade_por_horario, ativo)
select 'Almoço', d, '12:00', '15:00', 30, 90, null, true
from generate_series(0, 6) as d
where d in (0, 2, 3, 4, 5, 6)
  and not exists (
    select 1 from public.deliave_turnos_reserva t
    where t.dia_semana = d and t.abre = '12:00' and t.fecha = '15:00'
  );

insert into public.deliave_turnos_reserva (nome, dia_semana, abre, fecha, intervalo_min, duracao_min, capacidade_por_horario, ativo)
select 'Jantar', d, '18:00', '23:00', 30, 90, null, true
from generate_series(0, 6) as d
where d in (2, 3, 4, 5, 6)
  and not exists (
    select 1 from public.deliave_turnos_reserva t
    where t.dia_semana = d and t.abre = '18:00' and t.fecha = '23:00'
  );

update public.deliave_configuracoes
set nome_estabelecimento = 'DELIAVE EXPERIENCE',
    descricao = 'Steakhouse, parrilla e American BBQ em Barreiras, Bahia.',
    cidade = coalesce(cidade, 'Barreiras'),
    estado = coalesce(estado, 'BA'),
    cor_primaria = '#B18A4A',
    cor_secundaria = '#70452F',
    cor_destaque = '#B18A4A',
    cor_fundo = '#171715',
    cor_texto = '#E9DFC9',
    tipografia = 'bebas_figtree',
    rodape = 'DELIAVE EXPERIENCE • Steakhouse, Parrilla & American BBQ'
where id = 1;

notify pgrst, 'reload schema';
