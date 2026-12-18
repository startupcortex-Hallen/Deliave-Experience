-- DELIAVE EXPERIENCE — modo CRM (inspirado em CRM moderno, 100% em português).
-- Todas as tabelas, funções, políticas e índices usam o prefixo deliave_crm_.
-- Não remove nem altera objetos existentes do projeto.

create table if not exists public.deliave_crm_etapas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (char_length(trim(nome)) between 2 and 60),
  cor text not null default '#B18A4A' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  ordem integer not null default 0,
  tipo text not null default 'aberto' check (tipo in ('aberto', 'ganho', 'perdido')),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_crm_negocios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(trim(titulo)) between 2 and 140),
  cliente_id uuid references public.deliave_clientes(id) on delete set null,
  contato_nome text,
  contato_telefone text,
  contato_email text check (contato_email is null or char_length(contato_email) <= 160),
  etapa_id uuid not null references public.deliave_crm_etapas(id) on delete restrict,
  valor numeric(12, 2) not null default 0 check (valor >= 0),
  probabilidade integer not null default 0 check (probabilidade between 0 and 100),
  origem text not null default 'outro' check (origem in ('site', 'reserva', 'whatsapp', 'indicacao', 'presencial', 'outro')),
  responsavel_id uuid references auth.users(id) on delete set null,
  proxima_acao_em timestamptz,
  observacoes text check (observacoes is null or char_length(observacoes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_crm_atividades (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(trim(titulo)) between 2 and 140),
  tipo text not null default 'tarefa' check (tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'visita', 'tarefa')),
  descricao text check (descricao is null or char_length(descricao) <= 2000),
  cliente_id uuid references public.deliave_clientes(id) on delete cascade,
  negocio_id uuid references public.deliave_crm_negocios(id) on delete cascade,
  responsavel_id uuid references auth.users(id) on delete set null,
  data_hora timestamptz,
  concluida boolean not null default false,
  concluida_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_crm_notas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.deliave_clientes(id) on delete cascade,
  negocio_id uuid references public.deliave_crm_negocios(id) on delete cascade,
  conteudo text not null check (char_length(trim(conteudo)) between 1 and 4000),
  autor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (cliente_id is not null or negocio_id is not null)
);

create table if not exists public.deliave_crm_etiquetas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (char_length(trim(nome)) between 1 and 40),
  cor text not null default '#B18A4A' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.deliave_crm_contato_etiquetas (
  cliente_id uuid not null references public.deliave_clientes(id) on delete cascade,
  etiqueta_id uuid not null references public.deliave_crm_etiquetas(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (cliente_id, etiqueta_id)
);

create index if not exists deliave_crm_negocios_etapa_idx on public.deliave_crm_negocios (etapa_id, updated_at desc);
create index if not exists deliave_crm_negocios_cliente_idx on public.deliave_crm_negocios (cliente_id);
create index if not exists deliave_crm_negocios_proxima_idx on public.deliave_crm_negocios (proxima_acao_em);
create index if not exists deliave_crm_atividades_pendentes_idx on public.deliave_crm_atividades (concluida, data_hora);
create index if not exists deliave_crm_atividades_cliente_idx on public.deliave_crm_atividades (cliente_id);
create index if not exists deliave_crm_atividades_negocio_idx on public.deliave_crm_atividades (negocio_id);
create index if not exists deliave_crm_notas_cliente_idx on public.deliave_crm_notas (cliente_id, created_at desc);
create index if not exists deliave_crm_notas_negocio_idx on public.deliave_crm_notas (negocio_id, created_at desc);
create index if not exists deliave_crm_etiquetas_nome_idx on public.deliave_crm_etiquetas (lower(nome));

drop trigger if exists deliave_crm_tg_etapas_updated on public.deliave_crm_etapas;
create trigger deliave_crm_tg_etapas_updated
  before update on public.deliave_crm_etapas
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_crm_tg_negocios_updated on public.deliave_crm_negocios;
create trigger deliave_crm_tg_negocios_updated
  before update on public.deliave_crm_negocios
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_crm_tg_atividades_updated on public.deliave_crm_atividades;
create trigger deliave_crm_tg_atividades_updated
  before update on public.deliave_crm_atividades
  for each row execute function public.deliave_set_updated_at();

-- ---------------------------------------------------------------------------
-- Etapas iniciais do funil (editáveis em CRM > Configurações)
-- ---------------------------------------------------------------------------

insert into public.deliave_crm_etapas (nome, cor, ordem, tipo, ativo)
values
  ('Novo contato', '#B18A4A', 0, 'aberto', true),
  ('Qualificação', '#70452F', 1, 'aberto', true),
  ('Proposta enviada', '#C9A35F', 2, 'aberto', true),
  ('Negociação', '#8C6B3F', 3, 'aberto', true),
  ('Ganho', '#2F9B6B', 4, 'ganho', true),
  ('Perdido', '#C94A3A', 5, 'perdido', true)
on conflict (nome) do nothing;

-- ---------------------------------------------------------------------------
-- Permissões e RLS (somente administrador e gerente)
-- ---------------------------------------------------------------------------

alter table public.deliave_crm_etapas enable row level security;
alter table public.deliave_crm_negocios enable row level security;
alter table public.deliave_crm_atividades enable row level security;
alter table public.deliave_crm_notas enable row level security;
alter table public.deliave_crm_etiquetas enable row level security;
alter table public.deliave_crm_contato_etiquetas enable row level security;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array[
    'deliave_crm_etapas',
    'deliave_crm_negocios',
    'deliave_crm_atividades',
    'deliave_crm_notas',
    'deliave_crm_etiquetas',
    'deliave_crm_contato_etiquetas'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_admin_all', v_tabela);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin())',
      v_tabela || '_admin_all',
      v_tabela
    );
  end loop;
end;
$$;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array[
    'deliave_crm_etapas',
    'deliave_crm_negocios',
    'deliave_crm_atividades',
    'deliave_crm_notas',
    'deliave_crm_etiquetas',
    'deliave_crm_contato_etiquetas'
  ]
  loop
    execute format('revoke all on table public.%I from public, anon', v_tabela);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', v_tabela);
    execute format('grant all on table public.%I to service_role', v_tabela);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard do CRM + operação da casa (controle total para o ADM)
-- ---------------------------------------------------------------------------

create or replace function public.deliave_crm_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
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
      select count(*) from public.deliave_reservas
      where data = v_hoje and status <> 'cancelada'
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
    'tarefas_pendentes', (
      select count(*) from public.deliave_crm_atividades where not concluida
    ),
    'tarefas_atrasadas', (
      select count(*) from public.deliave_crm_atividades
      where not concluida and data_hora is not null and data_hora < now()
    ),
    'notas_total', (select count(*) from public.deliave_crm_notas)
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.deliave_crm_dashboard() from public, anon;
grant execute on function public.deliave_crm_dashboard() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime para o CRM
-- ---------------------------------------------------------------------------

do $$
declare
  v_tabela text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_tabela in array array[
      'deliave_crm_etapas',
      'deliave_crm_negocios',
      'deliave_crm_atividades',
      'deliave_crm_notas',
      'deliave_crm_etiquetas',
      'deliave_crm_contato_etiquetas'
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

notify pgrst, 'reload schema';
