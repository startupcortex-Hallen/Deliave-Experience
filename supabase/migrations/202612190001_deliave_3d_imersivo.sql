-- DELIAVE EXPERIENCE — Fase 3D imersiva
-- Salão 3D (setores, elementos e geometria das mesas), cardápio 3D/AR e reserva por mesa específica.
-- Migration incremental: preserva tabelas, identificadores e regras existentes de mesas/reservas.
--
-- Rollback (manual, quando necessário):
--   drop function if exists public.deliave_criar_reserva_mesa(date, time, uuid, integer, text, text, text, text);
--   drop function if exists public.deliave_admin_gerar_layout_inicial();
--   drop function if exists public.deliave_admin_salvar_salao(jsonb);
--   drop function if exists public.deliave_admin_salao_snapshot();
--   drop function if exists public.deliave_salao_publico(date, time, integer);
--   drop table if exists public.deliave_salao_elementos;
--   drop table if exists public.deliave_salao_setores;
--   alter table public.deliave_mesas drop column if exists formato, drop column if exists capacidade_min,
--     drop column if exists largura, drop column if exists profundidade, drop column if exists altura,
--     drop column if exists rotacao, drop column if exists observacoes, drop column if exists setor_id,
--     drop column if exists versao;
--   alter table public.deliave_produtos drop column if exists modelo_3d_glb_url, ...;
--   alter table public.deliave_configuracoes drop column if exists mapa_3d_ativo,
--     drop column if exists mapa_3d_layout_demonstrativo;
--   delete from storage.buckets where id = 'deliave-modelos-3d';

-- ---------------------------------------------------------------------------
-- 1. Setores e elementos do salão
-- ---------------------------------------------------------------------------

create table if not exists public.deliave_salao_setores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 60),
  cor text not null default '#B18A4A' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  descricao text check (descricao is null or char_length(descricao) <= 240),
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_salao_elementos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in (
    'sofa', 'lounge', 'cadeira', 'banco', 'balcao', 'bar', 'palco',
    'planta', 'parede', 'porta', 'janela', 'divisoria'
  )),
  nome text check (nome is null or char_length(trim(nome)) <= 80),
  setor_id uuid references public.deliave_salao_setores(id) on delete set null,
  posicao_x numeric(8, 2) not null default 0 check (posicao_x between -100 and 100),
  posicao_y numeric(8, 2) not null default 0 check (posicao_y between -100 and 100),
  rotacao numeric(6, 2) not null default 0 check (rotacao between -360 and 360),
  largura numeric(6, 2) not null default 1 check (largura between 0.05 and 100),
  profundidade numeric(6, 2) not null default 1 check (profundidade between 0.05 and 100),
  altura numeric(6, 2) not null default 1 check (altura between 0.05 and 100),
  cor text check (cor is null or cor ~ '^#[0-9A-Fa-f]{6}$'),
  ativo boolean not null default true,
  ordem integer not null default 0,
  versao integer not null default 1 check (versao >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deliave_salao_setores_ordem_idx
  on public.deliave_salao_setores (ordem, nome);
create index if not exists deliave_salao_elementos_setor_idx
  on public.deliave_salao_elementos (setor_id, tipo);
create index if not exists deliave_salao_elementos_ativa_idx
  on public.deliave_salao_elementos (ativo, ordem);

-- ---------------------------------------------------------------------------
-- 2. Geometria e metadados das mesas (sem duplicar a tabela existente)
-- ---------------------------------------------------------------------------

alter table public.deliave_mesas
  add column if not exists formato text not null default 'quadrada',
  add column if not exists capacidade_min integer not null default 1,
  add column if not exists largura numeric(6, 2) not null default 1.20,
  add column if not exists profundidade numeric(6, 2) not null default 1.20,
  add column if not exists altura numeric(6, 2) not null default 0.76,
  add column if not exists rotacao numeric(6, 2) not null default 0,
  add column if not exists observacoes text,
  add column if not exists setor_id uuid references public.deliave_salao_setores(id) on delete set null,
  add column if not exists versao integer not null default 1;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_mesas_formato_check'
      and conrelid = 'public.deliave_mesas'::regclass
  ) then
    alter table public.deliave_mesas
      add constraint deliave_mesas_formato_check
      check (formato in ('redonda', 'quadrada', 'retangular', 'bistro', 'vip'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_mesas_capacidade_min_check'
      and conrelid = 'public.deliave_mesas'::regclass
  ) then
    alter table public.deliave_mesas
      add constraint deliave_mesas_capacidade_min_check
      check (capacidade_min >= 1 and capacidade_min <= capacidade);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_mesas_dimensoes_check'
      and conrelid = 'public.deliave_mesas'::regclass
  ) then
    alter table public.deliave_mesas
      add constraint deliave_mesas_dimensoes_check
      check (
        largura between 0.1 and 50
        and profundidade between 0.1 and 50
        and altura between 0.1 and 20
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_mesas_rotacao_check'
      and conrelid = 'public.deliave_mesas'::regclass
  ) then
    alter table public.deliave_mesas
      add constraint deliave_mesas_rotacao_check
      check (rotacao between -360 and 360);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_mesas_observacoes_check'
      and conrelid = 'public.deliave_mesas'::regclass
  ) then
    alter table public.deliave_mesas
      add constraint deliave_mesas_observacoes_check
      check (observacoes is null or char_length(observacoes) <= 500);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_mesas_versao_check'
      and conrelid = 'public.deliave_mesas'::regclass
  ) then
    alter table public.deliave_mesas
      add constraint deliave_mesas_versao_check
      check (versao >= 1);
  end if;
end;
$$;

create index if not exists deliave_mesas_setor_idx on public.deliave_mesas (setor_id, ativa);
create index if not exists deliave_mesas_formato_idx on public.deliave_mesas (formato);

-- ---------------------------------------------------------------------------
-- 3. Setores iniciais configuráveis (não cria mesas nem reservas)
-- ---------------------------------------------------------------------------

insert into public.deliave_salao_setores (nome, slug, cor, descricao, ordem, ativo)
values
  ('Salão Principal', 'salao-principal', '#B18A4A', 'Ambiente principal da casa.', 0, true),
  ('Varanda', 'varanda', '#70452F', 'Área externa coberta.', 1, true),
  ('VIP', 'vip', '#E9DFC9', 'Área reservada para experiências especiais.', 2, true)
on conflict (slug) do nothing;

update public.deliave_mesas m
set setor_id = s.id
from public.deliave_salao_setores s
where m.setor_id is null
  and m.area is not null
  and lower(trim(m.area)) = lower(s.nome);

-- ---------------------------------------------------------------------------
-- 4. Configuração de publicação do mapa 3D
-- ---------------------------------------------------------------------------

alter table public.deliave_configuracoes
  add column if not exists mapa_3d_ativo boolean not null default false,
  add column if not exists mapa_3d_layout_demonstrativo boolean not null default true;

-- ---------------------------------------------------------------------------
-- 5. Experiência 3D e realidade aumentada nos produtos
-- ---------------------------------------------------------------------------

alter table public.deliave_produtos
  add column if not exists modelo_3d_glb_url text,
  add column if not exists modelo_3d_usdz_url text,
  add column if not exists largura_real_cm numeric(8, 2),
  add column if not exists altura_real_cm numeric(8, 2),
  add column if not exists profundidade_real_cm numeric(8, 2),
  add column if not exists escala_3d numeric(8, 3) not null default 1,
  add column if not exists hotspots_json jsonb not null default '[]'::jsonb,
  add column if not exists modelo_3d_ativo boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_produtos_modelo3d_urls_check'
      and conrelid = 'public.deliave_produtos'::regclass
  ) then
    alter table public.deliave_produtos
      add constraint deliave_produtos_modelo3d_urls_check
      check (
        (modelo_3d_glb_url is null or char_length(modelo_3d_glb_url) <= 1000)
        and (modelo_3d_usdz_url is null or char_length(modelo_3d_usdz_url) <= 1000)
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_produtos_modelo3d_dimensoes_check'
      and conrelid = 'public.deliave_produtos'::regclass
  ) then
    alter table public.deliave_produtos
      add constraint deliave_produtos_modelo3d_dimensoes_check
      check (
        (largura_real_cm is null or largura_real_cm between 0.1 and 2000)
        and (altura_real_cm is null or altura_real_cm between 0.1 and 2000)
        and (profundidade_real_cm is null or profundidade_real_cm between 0.1 and 2000)
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_produtos_modelo3d_escala_check'
      and conrelid = 'public.deliave_produtos'::regclass
  ) then
    alter table public.deliave_produtos
      add constraint deliave_produtos_modelo3d_escala_check
      check (escala_3d between 0.01 and 100);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_produtos_hotspots_check'
      and conrelid = 'public.deliave_produtos'::regclass
  ) then
    alter table public.deliave_produtos
      add constraint deliave_produtos_hotspots_check
      check (jsonb_typeof(hotspots_json) = 'array' and jsonb_array_length(hotspots_json) <= 50);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'deliave_produtos_modelo3d_ativo_check'
      and conrelid = 'public.deliave_produtos'::regclass
  ) then
    alter table public.deliave_produtos
      add constraint deliave_produtos_modelo3d_ativo_check
      check (
        not modelo_3d_ativo
        or modelo_3d_glb_url is not null
        or modelo_3d_usdz_url is not null
      );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Triggers de atualização dos novos objetos
-- ---------------------------------------------------------------------------

drop trigger if exists deliave_tg_salao_setores_updated on public.deliave_salao_setores;
create trigger deliave_tg_salao_setores_updated
  before update on public.deliave_salao_setores
  for each row execute function public.deliave_set_updated_at();

drop trigger if exists deliave_tg_salao_elementos_updated on public.deliave_salao_elementos;
create trigger deliave_tg_salao_elementos_updated
  before update on public.deliave_salao_elementos
  for each row execute function public.deliave_set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. RLS: clientes nunca leem tabelas-base do salão; equipe lê; gestão edita.
--    O cliente usa apenas a RPC pública com dados mínimos e status calculado.
-- ---------------------------------------------------------------------------

alter table public.deliave_salao_setores enable row level security;
alter table public.deliave_salao_elementos enable row level security;

drop policy if exists "deliave_salao_setores_equipe_select" on public.deliave_salao_setores;
create policy "deliave_salao_setores_equipe_select" on public.deliave_salao_setores
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_salao_setores_admin_all" on public.deliave_salao_setores;
create policy "deliave_salao_setores_admin_all" on public.deliave_salao_setores
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());

drop policy if exists "deliave_salao_elementos_equipe_select" on public.deliave_salao_elementos;
create policy "deliave_salao_elementos_equipe_select" on public.deliave_salao_elementos
for select to authenticated using (public.deliave_e_equipe());

drop policy if exists "deliave_salao_elementos_admin_all" on public.deliave_salao_elementos;
create policy "deliave_salao_elementos_admin_all" on public.deliave_salao_elementos
for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin());

grant select, insert, update, delete on table
  public.deliave_salao_setores,
  public.deliave_salao_elementos
to authenticated;

grant all on table
  public.deliave_salao_setores,
  public.deliave_salao_elementos
to service_role;

-- ---------------------------------------------------------------------------
-- 8. Storage dos modelos 3D (GLB/USDZ)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'deliave-modelos-3d',
  'deliave-modelos-3d',
  true,
  26214400,
  array['model/gltf-binary', 'model/vnd.usdz+zip']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "deliave_modelos3d_public_read" on storage.objects;
create policy "deliave_modelos3d_public_read" on storage.objects
for select to anon, authenticated using (bucket_id = 'deliave-modelos-3d');

drop policy if exists "deliave_modelos3d_admin_insert" on storage.objects;
create policy "deliave_modelos3d_admin_insert" on storage.objects
for insert to authenticated with check (
  bucket_id = 'deliave-modelos-3d'
  and public.deliave_e_admin()
  and (storage.foldername(name))[1] = 'produtos'
  and (lower(name) like '%.glb' or lower(name) like '%.usdz')
);

drop policy if exists "deliave_modelos3d_admin_update" on storage.objects;
create policy "deliave_modelos3d_admin_update" on storage.objects
for update to authenticated using (
  bucket_id = 'deliave-modelos-3d'
  and public.deliave_e_admin()
  and (storage.foldername(name))[1] = 'produtos'
  and (lower(name) like '%.glb' or lower(name) like '%.usdz')
) with check (
  bucket_id = 'deliave-modelos-3d'
  and public.deliave_e_admin()
  and (storage.foldername(name))[1] = 'produtos'
  and (lower(name) like '%.glb' or lower(name) like '%.usdz')
);

drop policy if exists "deliave_modelos3d_admin_delete" on storage.objects;
create policy "deliave_modelos3d_admin_delete" on storage.objects
for delete to authenticated using (
  bucket_id = 'deliave-modelos-3d'
  and public.deliave_e_admin()
  and (storage.foldername(name))[1] = 'produtos'
  and (lower(name) like '%.glb' or lower(name) like '%.usdz')
);

-- ---------------------------------------------------------------------------
-- 9. RPC pública do salão: somente dados necessários + disponibilidade real
-- ---------------------------------------------------------------------------

create or replace function public.deliave_salao_publico(
  p_data date default null,
  p_hora time default null,
  p_pessoas integer default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_cfg public.deliave_configuracoes%rowtype;
  v_consulta boolean := (p_data is not null and p_hora is not null);
  v_valido boolean := false;
  v_motivo_base text := null;
  v_turno public.deliave_turnos_reserva%rowtype;
  v_inicio timestamp;
  v_fim timestamp;
  v_duracao integer;
  v_agora timestamp := (now() at time zone 'America/Bahia');
  v_cap_ok boolean := true;
  v_ocupadas integer := 0;
  v_setores jsonb;
  v_mesas jsonb;
  v_elementos jsonb;
begin
  select * into v_cfg from public.deliave_configuracoes where id = 1;
  if not found or not coalesce(v_cfg.mapa_3d_ativo, false) then
    return jsonb_build_object(
      'publicado', false,
      'demonstrativo', coalesce(v_cfg.mapa_3d_layout_demonstrativo, true),
      'data', p_data,
      'hora', p_hora,
      'pessoas', p_pessoas,
      'duracao_min', null,
      'turno_encontrado', false,
      'setores', '[]'::jsonb,
      'mesas', '[]'::jsonb,
      'elementos', '[]'::jsonb
    );
  end if;

  if v_consulta then
    v_inicio := p_data + p_hora;
    if p_data < v_agora::date
       or p_data > (v_agora::date + v_cfg.reserva_antecedencia_max_dias) then
      v_motivo_base := 'fora_do_periodo';
    elsif p_data = v_agora::date
      and v_inicio < v_agora + make_interval(mins => v_cfg.reserva_antecedencia_min) then
      v_motivo_base := 'muito_proximo';
    elsif not v_cfg.reserva_ativa then
      v_motivo_base := 'reservas_desativadas';
    elsif p_pessoas is null or p_pessoas < 1 or p_pessoas > v_cfg.reserva_max_pessoas then
      v_motivo_base := 'pessoas_invalido';
    else
      select t.* into v_turno
      from public.deliave_turnos_reserva t
      where t.dia_semana = extract(dow from p_data)::integer
        and t.ativo
        and t.abre <= p_hora
        and v_inicio + make_interval(mins => t.duracao_min) <= (p_data + t.fecha)
      order by t.abre
      limit 1;

      if found then
        v_duracao := v_turno.duracao_min;
        v_fim := v_inicio + make_interval(mins => v_duracao);
        v_valido := v_fim::date = p_data;
      end if;

      if not v_valido then
        v_motivo_base := 'fora_do_turno';
      elsif exists (
        select 1 from public.deliave_bloqueios b
        where b.data = p_data
          and b.mesa_id is null
          and (
            b.hora_inicio is null
            or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
          )
      ) then
        v_motivo_base := 'bloqueado';
      else
        v_valido := true;
        if v_turno.capacidade_por_horario is not null then
          select coalesce(sum(r.pessoas), 0) into v_ocupadas
          from public.deliave_reservas r
          where r.data = p_data
            and r.status in ('pendente', 'confirmada')
            and (p_data + r.hora) < v_fim
            and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio;
          v_cap_ok := (v_ocupadas + coalesce(p_pessoas, 0)) <= v_turno.capacidade_por_horario;
          if not v_cap_ok then
            v_motivo_base := 'horario_esgotado';
          end if;
        end if;
      end if;
    end if;
  end if;

  v_setores := coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id,
      'nome', s.nome,
      'slug', s.slug,
      'cor', s.cor,
      'descricao', s.descricao,
      'ordem', s.ordem
    ) order by s.ordem, s.nome)
    from public.deliave_salao_setores s
    where s.ativo
  ), '[]'::jsonb);

  v_elementos := coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id,
      'tipo', e.tipo,
      'nome', e.nome,
      'setor_id', e.setor_id,
      'posicao_x', e.posicao_x,
      'posicao_y', e.posicao_y,
      'rotacao', e.rotacao,
      'largura', e.largura,
      'profundidade', e.profundidade,
      'altura', e.altura,
      'cor', e.cor,
      'ordem', e.ordem
    ) order by e.ordem, e.tipo, e.nome)
    from public.deliave_salao_elementos e
    where e.ativo
  ), '[]'::jsonb);

  v_mesas := coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id,
      'nome', m.nome,
      'capacidade', m.capacidade,
      'capacidade_min', m.capacidade_min,
      'setor_id', m.setor_id,
      'formato', m.formato,
      'posicao_x', m.posicao_x,
      'posicao_y', m.posicao_y,
      'rotacao', m.rotacao,
      'largura', m.largura,
      'profundidade', m.profundidade,
      'altura', m.altura,
      'status', case
        when v_consulta and v_motivo_base is not null then
          case when v_motivo_base = 'bloqueado' then 'bloqueada' else 'indisponivel' end
        when m.bloqueada then 'bloqueada'
        when not v_consulta then 'disponivel'
        when exists (
          select 1 from public.deliave_bloqueios b
          where b.data = p_data
            and b.mesa_id = m.id
            and (
              b.hora_inicio is null
              or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
            )
        ) then 'bloqueada'
        when p_pessoas is not null and (m.capacidade < p_pessoas or m.capacidade_min > p_pessoas)
          then 'capacidade_incompativel'
        when exists (
          select 1 from public.deliave_reservas r
          where r.mesa_id = m.id
            and r.data = p_data
            and r.status in ('pendente', 'confirmada')
            and (p_data + r.hora) < v_fim
            and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio
        ) then 'indisponivel'
        else 'disponivel'
      end,
      'motivo', case
        when v_consulta and v_motivo_base is not null then v_motivo_base
        when m.bloqueada then 'mesa_bloqueada'
        when not v_consulta then null
        when exists (
          select 1 from public.deliave_bloqueios b
          where b.data = p_data
            and b.mesa_id = m.id
            and (
              b.hora_inicio is null
              or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
            )
        ) then 'bloqueio_mesa'
        when p_pessoas is not null and m.capacidade < p_pessoas then 'capacidade_excedida'
        when p_pessoas is not null and m.capacidade_min > p_pessoas then 'capacidade_minima'
        when exists (
          select 1 from public.deliave_reservas r
          where r.mesa_id = m.id
            and r.data = p_data
            and r.status in ('pendente', 'confirmada')
            and (p_data + r.hora) < v_fim
            and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio
        ) then 'reservada'
        else null
      end
    ) order by m.nome)
    from public.deliave_mesas m
    where m.ativa
  ), '[]'::jsonb);

  return jsonb_build_object(
    'publicado', true,
    'demonstrativo', coalesce(v_cfg.mapa_3d_layout_demonstrativo, true),
    'data', p_data,
    'hora', p_hora,
    'pessoas', p_pessoas,
    'duracao_min', v_duracao,
    'turno_encontrado', case when v_consulta then v_valido else null end,
    'motivo', v_motivo_base,
    'setores', v_setores,
    'mesas', v_mesas,
    'elementos', v_elementos
  );
end;
$$;

revoke all on function public.deliave_salao_publico(date, time, integer) from public;
grant execute on function public.deliave_salao_publico(date, time, integer)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10. Snapshot administrativo do salão
-- ---------------------------------------------------------------------------

create or replace function public.deliave_admin_salao_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_cfg public.deliave_configuracoes%rowtype;
begin
  if not public.deliave_e_equipe() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select * into v_cfg from public.deliave_configuracoes where id = 1;

  return jsonb_build_object(
    'setores', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.ordem, s.nome)
      from public.deliave_salao_setores s
    ), '[]'::jsonb),
    'mesas', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.nome)
      from public.deliave_mesas m
    ), '[]'::jsonb),
    'elementos', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.ordem, e.tipo, e.nome)
      from public.deliave_salao_elementos e
    ), '[]'::jsonb),
    'config', jsonb_build_object(
      'mapa_3d_ativo', coalesce(v_cfg.mapa_3d_ativo, false),
      'mapa_3d_layout_demonstrativo', coalesce(v_cfg.mapa_3d_layout_demonstrativo, true)
    )
  );
end;
$$;

revoke all on function public.deliave_admin_salao_snapshot() from public, anon;
grant execute on function public.deliave_admin_salao_snapshot() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 11. Salvamento atômico do salão (admin/gerente) com controle de concorrência
-- ---------------------------------------------------------------------------

create or replace function public.deliave_admin_salvar_salao(p_dados jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_id uuid;
  v_versao integer;
  v_nome text;
  v_slug text;
  v_cor text;
  v_descricao text;
  v_ordem integer;
  v_ativo boolean;
  v_formato text;
  v_setor_id uuid;
  v_area text;
  v_num numeric;
  v_tipo text;
  v_existente public.deliave_salao_setores%rowtype;
  v_mesa public.deliave_mesas%rowtype;
  v_elemento public.deliave_salao_elementos%rowtype;
  v_conflito constant text := 'O salão foi alterado por outro usuário. Recarregue o layout antes de salvar novamente.';
begin
  if not public.deliave_e_admin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' then
    raise exception 'Dados do salão inválidos.';
  end if;

  perform pg_advisory_xact_lock(hashtext('deliave_salao_layout'));

  -- Configuração de publicação (opcional no payload).
  if p_dados ? 'config' then
    update public.deliave_configuracoes
    set mapa_3d_ativo = case
          when p_dados->'config' ? 'mapa_3d_ativo'
            then (p_dados->'config'->>'mapa_3d_ativo')::boolean
          else mapa_3d_ativo
        end,
        mapa_3d_layout_demonstrativo = case
          when p_dados->'config' ? 'mapa_3d_layout_demonstrativo'
            then (p_dados->'config'->>'mapa_3d_layout_demonstrativo')::boolean
          else mapa_3d_layout_demonstrativo
        end
    where id = 1;
  end if;

  -- Setores.
  if p_dados ? 'setores' and jsonb_typeof(p_dados->'setores') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'setores') loop
      v_id := coalesce(nullif(v_item->>'id', '')::uuid, gen_random_uuid());
      v_nome := trim(coalesce(v_item->>'nome', ''));
      if char_length(v_nome) < 1 or char_length(v_nome) > 60 then
        raise exception 'Nome de setor inválido.';
      end if;
      v_slug := lower(trim(coalesce(v_item->>'slug', '')));
      if v_slug = '' then
        v_slug := translate(lower(v_nome),
          'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
          'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC');
        v_slug := trim(both '-' from regexp_replace(v_slug, '[^a-z0-9]+', '-', 'g'));
      end if;
      if v_slug = '' or v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or char_length(v_slug) > 60 then
        v_slug := 'setor-' || substr(v_id::text, 1, 8);
      end if;
      v_cor := coalesce(nullif(trim(v_item->>'cor'), ''), '#B18A4A');
      if v_cor !~ '^#[0-9A-Fa-f]{6}$' then
        raise exception 'Cor inválida no setor "%".', v_nome;
      end if;
      v_descricao := nullif(trim(coalesce(v_item->>'descricao', '')), '');
      if v_descricao is not null and char_length(v_descricao) > 240 then
        raise exception 'Descrição longa demais no setor "%".', v_nome;
      end if;
      v_ordem := coalesce((v_item->>'ordem')::integer, 0);
      v_ativo := coalesce((v_item->>'ativo')::boolean, true);

      begin
        insert into public.deliave_salao_setores (id, nome, slug, cor, descricao, ordem, ativo)
        values (v_id, v_nome, v_slug, v_cor, v_descricao, v_ordem, v_ativo)
        on conflict (id) do update
          set nome = excluded.nome,
              slug = excluded.slug,
              cor = excluded.cor,
              descricao = excluded.descricao,
              ordem = excluded.ordem,
              ativo = excluded.ativo;
      exception when unique_violation then
        raise exception 'Já existe um setor com o identificador "%".', v_slug;
      end;
    end loop;
  end if;

  -- Elementos do salão.
  if p_dados ? 'elementos' and jsonb_typeof(p_dados->'elementos') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'elementos') loop
      v_id := coalesce(nullif(v_item->>'id', '')::uuid, gen_random_uuid());
      v_tipo := trim(coalesce(v_item->>'tipo', ''));
      if v_tipo is null or v_tipo not in (
        'sofa', 'lounge', 'cadeira', 'banco', 'balcao', 'bar', 'palco',
        'planta', 'parede', 'porta', 'janela', 'divisoria'
      ) then
        raise exception 'Tipo de elemento inválido: "%".', coalesce(v_tipo, '');
      end if;
      v_nome := nullif(trim(coalesce(v_item->>'nome', '')), '');
      if v_nome is not null and char_length(v_nome) > 80 then
        raise exception 'Nome de elemento longo demais.';
      end if;
      v_setor_id := nullif(v_item->>'setor_id', '')::uuid;
      v_cor := nullif(trim(coalesce(v_item->>'cor', '')), '');
      if v_cor is not null and v_cor !~ '^#[0-9A-Fa-f]{6}$' then
        raise exception 'Cor inválida no elemento "%".', coalesce(v_nome, v_tipo);
      end if;
      v_ordem := coalesce((v_item->>'ordem')::integer, 0);
      v_ativo := coalesce((v_item->>'ativo')::boolean, true);
      v_versao := coalesce((v_item->>'versao')::integer, 0);
      if coalesce((v_item->>'posicao_x')::numeric, 0) not between -100 and 100
         or coalesce((v_item->>'posicao_y')::numeric, 0) not between -100 and 100 then
        raise exception 'Posição fora dos limites no elemento "%".', coalesce(v_nome, v_tipo);
      end if;

      if exists (select 1 from public.deliave_salao_elementos where id = v_id) then
        select * into v_elemento from public.deliave_salao_elementos where id = v_id for update;
        if v_versao <= 0 or v_elemento.versao <> v_versao then
          raise exception '%', v_conflito using errcode = '40001';
        end if;
        update public.deliave_salao_elementos
        set tipo = v_tipo,
            nome = v_nome,
            setor_id = v_setor_id,
            posicao_x = coalesce((v_item->>'posicao_x')::numeric, 0),
            posicao_y = coalesce((v_item->>'posicao_y')::numeric, 0),
            rotacao = coalesce((v_item->>'rotacao')::numeric, 0),
            largura = coalesce((v_item->>'largura')::numeric, 1),
            profundidade = coalesce((v_item->>'profundidade')::numeric, 1),
            altura = coalesce((v_item->>'altura')::numeric, 1),
            cor = v_cor,
            ativo = v_ativo,
            ordem = v_ordem,
            versao = versao + 1
        where id = v_id;
      else
        insert into public.deliave_salao_elementos (
          id, tipo, nome, setor_id, posicao_x, posicao_y, rotacao,
          largura, profundidade, altura, cor, ativo, ordem, versao
        ) values (
          v_id, v_tipo, v_nome, v_setor_id,
          coalesce((v_item->>'posicao_x')::numeric, 0),
          coalesce((v_item->>'posicao_y')::numeric, 0),
          coalesce((v_item->>'rotacao')::numeric, 0),
          coalesce((v_item->>'largura')::numeric, 1),
          coalesce((v_item->>'profundidade')::numeric, 1),
          coalesce((v_item->>'altura')::numeric, 1),
          v_cor, v_ativo, v_ordem, 1
        );
      end if;
    end loop;
  end if;

  -- Mesas (mesma tabela deliave_mesas; nenhuma tabela duplicada).
  if p_dados ? 'mesas' and jsonb_typeof(p_dados->'mesas') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'mesas') loop
      v_id := coalesce(nullif(v_item->>'id', '')::uuid, gen_random_uuid());
      v_nome := trim(coalesce(v_item->>'nome', ''));
      if char_length(v_nome) < 1 or char_length(v_nome) > 40 then
        raise exception 'Nome de mesa inválido.';
      end if;
      v_formato := coalesce(nullif(trim(v_item->>'formato'), ''), 'quadrada');
      if v_formato not in ('redonda', 'quadrada', 'retangular', 'bistro', 'vip') then
        raise exception 'Formato inválido para a mesa "%".', v_nome;
      end if;
      v_setor_id := nullif(v_item->>'setor_id', '')::uuid;
      v_num := coalesce((v_item->>'capacidade')::numeric, 4);
      if v_num < 1 or v_num > 50 then
        raise exception 'Capacidade inválida para a mesa "%".', v_nome;
      end if;
      if coalesce((v_item->>'posicao_x')::numeric, 0) not between -100 and 100
         or coalesce((v_item->>'posicao_y')::numeric, 0) not between -100 and 100 then
        raise exception 'Posição fora dos limites na mesa "%".', v_nome;
      end if;
      v_versao := coalesce((v_item->>'versao')::integer, 0);

      if exists (
        select 1 from public.deliave_mesas m
        where lower(trim(m.nome)) = lower(v_nome) and m.id <> v_id
      ) then
        raise exception 'Já existe uma mesa chamada "%".', v_nome;
      end if;

      if exists (select 1 from public.deliave_mesas where id = v_id) then
        select * into v_mesa from public.deliave_mesas where id = v_id for update;
        if v_versao <= 0 or v_mesa.versao <> v_versao then
          raise exception '%', v_conflito using errcode = '40001';
        end if;
        update public.deliave_mesas
        set nome = v_nome,
            capacidade = v_num::integer,
            capacidade_min = coalesce((v_item->>'capacidade_min')::integer, 1),
            formato = v_formato,
            setor_id = v_setor_id,
            area = coalesce(
              nullif(trim(coalesce(v_item->>'area', '')), ''),
              (select s.nome from public.deliave_salao_setores s where s.id = v_setor_id)
            ),
            posicao_x = coalesce((v_item->>'posicao_x')::numeric, v_mesa.posicao_x),
            posicao_y = coalesce((v_item->>'posicao_y')::numeric, v_mesa.posicao_y),
            rotacao = coalesce((v_item->>'rotacao')::numeric, 0),
            largura = coalesce((v_item->>'largura')::numeric, v_mesa.largura),
            profundidade = coalesce((v_item->>'profundidade')::numeric, v_mesa.profundidade),
            altura = coalesce((v_item->>'altura')::numeric, v_mesa.altura),
            bloqueada = coalesce((v_item->>'bloqueada')::boolean, v_mesa.bloqueada),
            motivo_bloqueio = case
              when v_item ? 'motivo_bloqueio'
                then nullif(trim(coalesce(v_item->>'motivo_bloqueio', '')), '')
              else v_mesa.motivo_bloqueio
            end,
            ativa = coalesce((v_item->>'ativa')::boolean, v_mesa.ativa),
            observacoes = case
              when v_item ? 'observacoes'
                then nullif(trim(coalesce(v_item->>'observacoes', '')), '')
              else v_mesa.observacoes
            end,
            versao = versao + 1
        where id = v_id;
      else
        insert into public.deliave_mesas (
          id, nome, capacidade, capacidade_min, formato, setor_id, area,
          posicao_x, posicao_y, rotacao, largura, profundidade, altura,
          bloqueada, motivo_bloqueio, ativa, observacoes, versao
        ) values (
          v_id, v_nome, v_num::integer,
          coalesce((v_item->>'capacidade_min')::integer, 1),
          v_formato, v_setor_id,
          coalesce(
            nullif(trim(coalesce(v_item->>'area', '')), ''),
            (select s.nome from public.deliave_salao_setores s where s.id = v_setor_id)
          ),
          coalesce((v_item->>'posicao_x')::numeric, 0),
          coalesce((v_item->>'posicao_y')::numeric, 0),
          coalesce((v_item->>'rotacao')::numeric, 0),
          coalesce((v_item->>'largura')::numeric, 1.2),
          coalesce((v_item->>'profundidade')::numeric, 1.2),
          coalesce((v_item->>'altura')::numeric, 0.76),
          coalesce((v_item->>'bloqueada')::boolean, false),
          nullif(trim(coalesce(v_item->>'motivo_bloqueio', '')), ''),
          coalesce((v_item->>'ativa')::boolean, true),
          nullif(trim(coalesce(v_item->>'observacoes', '')), ''),
          1
        );
      end if;
    end loop;
  end if;

  -- Remoções (após upserts; validadas para não quebrar histórico).
  if p_dados ? 'remover_elementos' and jsonb_typeof(p_dados->'remover_elementos') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'remover_elementos') loop
      delete from public.deliave_salao_elementos where id = (v_item #>> '{}')::uuid;
    end loop;
  end if;

  if p_dados ? 'remover_mesas' and jsonb_typeof(p_dados->'remover_mesas') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'remover_mesas') loop
      v_id := (v_item #>> '{}')::uuid;
      select * into v_mesa from public.deliave_mesas where id = v_id;
      if found then
        if exists (select 1 from public.deliave_reservas r where r.mesa_id = v_id)
           or exists (select 1 from public.deliave_comandas c where c.mesa_id = v_id) then
          raise exception 'A mesa "%" possui histórico de reservas ou comandas e não pode ser excluída. Desative-a em vez de excluir.', v_mesa.nome;
        end if;
        delete from public.deliave_mesas where id = v_id;
      end if;
    end loop;
  end if;

  if p_dados ? 'remover_setores' and jsonb_typeof(p_dados->'remover_setores') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'remover_setores') loop
      delete from public.deliave_salao_setores where id = (v_item #>> '{}')::uuid;
    end loop;
  end if;

  return public.deliave_admin_salao_snapshot();
end;
$$;

revoke all on function public.deliave_admin_salvar_salao(jsonb) from public, anon;
grant execute on function public.deliave_admin_salvar_salao(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 12. Layout inicial demonstrativo e editável (não cria reservas nem altera turnos)
-- ---------------------------------------------------------------------------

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

  -- Estrutura arquitetônica demonstrativa (paredes com vãos para portas/janelas).
  insert into public.deliave_salao_elementos
    (tipo, nome, setor_id, posicao_x, posicao_y, rotacao, largura, profundidade, altura, cor, ativo, ordem)
  values
    ('parede', 'Parede frontal esquerda', v_salao, 3.05, 0.00, 0, 6.10, 0.14, 2.80, null, true, 0),
    ('parede', 'Parede frontal varanda', v_varanda, 9.65, 0.00, 0, 4.70, 0.14, 2.80, null, true, 1),
    ('parede', 'Parede frontal canto', v_varanda, 14.80, 0.00, 0, 2.40, 0.14, 2.80, null, true, 2),
    ('porta', 'Porta de entrada', v_salao, 6.70, 0.00, 0, 1.20, 0.14, 2.20, null, true, 3),
    ('janela', 'Janela varanda', v_varanda, 12.80, 0.00, 0, 1.60, 0.14, 1.40, null, true, 4),
    ('parede', 'Parede fundo 1', v_salao, 0.90, 10.00, 0, 1.80, 0.14, 2.80, null, true, 5),
    ('janela', 'Janela fundo 1', v_salao, 2.60, 10.00, 0, 1.60, 0.14, 1.40, null, true, 6),
    ('parede', 'Parede fundo 2', v_salao, 4.70, 10.00, 0, 2.60, 0.14, 2.80, null, true, 7),
    ('janela', 'Janela fundo 2', v_salao, 6.80, 10.00, 0, 1.60, 0.14, 1.40, null, true, 8),
    ('parede', 'Parede fundo 3', v_salao, 9.90, 10.00, 0, 4.60, 0.14, 2.80, null, true, 9),
    ('janela', 'Janela fundo 3', v_vip, 13.00, 10.00, 0, 1.60, 0.14, 1.40, null, true, 10),
    ('parede', 'Parede fundo 4', v_vip, 14.90, 10.00, 0, 2.20, 0.14, 2.80, null, true, 11),
    ('parede', 'Parede lateral esquerda 1', v_salao, 0.00, 2.10, 90, 4.20, 0.14, 2.80, null, true, 12),
    ('janela', 'Janela lateral esquerda', v_salao, 0.00, 5.00, 90, 1.60, 0.14, 1.40, null, true, 13),
    ('parede', 'Parede lateral esquerda 2', v_salao, 0.00, 7.90, 90, 4.20, 0.14, 2.80, null, true, 14),
    ('parede', 'Parede lateral direita 1', v_varanda, 16.00, 1.00, 90, 2.00, 0.14, 2.80, null, true, 15),
    ('janela', 'Janela lateral direita', v_varanda, 16.00, 2.80, 90, 1.60, 0.14, 1.40, null, true, 16),
    ('parede', 'Parede lateral direita 2', v_vip, 16.00, 6.80, 90, 6.40, 0.14, 2.80, null, true, 17),
    ('divisoria', 'Divisória salão 1', v_salao, 10.00, 1.00, 90, 2.00, 0.12, 2.50, null, true, 18),
    ('divisoria', 'Divisória salão 2', v_salao, 10.00, 4.10, 90, 1.80, 0.12, 2.50, null, true, 19),
    ('divisoria', 'Divisória salão 3', v_vip, 10.00, 6.00, 90, 2.00, 0.12, 2.50, null, true, 20),
    ('divisoria', 'Divisória salão 4', v_vip, 10.00, 9.10, 90, 1.80, 0.12, 2.50, null, true, 21),
    ('divisoria', 'Divisória varanda 1', v_varanda, 10.80, 5.00, 0, 1.60, 0.12, 1.60, null, true, 22),
    ('divisoria', 'Divisória varanda 2', v_vip, 14.40, 5.00, 0, 3.20, 0.12, 1.60, null, true, 23),
    ('bar', 'Bar principal', v_salao, 4.60, 8.60, 0, 4.80, 0.80, 1.10, null, true, 30),
    ('balcao', 'Balcão de apoio', v_salao, 1.60, 8.40, 0, 2.00, 0.60, 1.05, null, true, 31),
    ('palco', 'Palco / DJ', v_salao, 8.20, 8.60, 0, 2.20, 1.80, 0.35, null, true, 32),
    ('sofa', 'Sofá lounge', v_salao, 8.20, 6.40, 0, 2.00, 0.85, 0.80, null, true, 33),
    ('planta', 'Planta salão 1', v_salao, 0.55, 0.55, 0, 0.60, 0.60, 1.60, null, true, 34),
    ('planta', 'Planta salão 2', v_salao, 9.25, 0.55, 0, 0.60, 0.60, 1.60, null, true, 35),
    ('planta', 'Planta salão 3', v_salao, 0.55, 9.35, 0, 0.60, 0.60, 1.60, null, true, 36),
    ('planta', 'Planta salão 4', v_salao, 9.25, 9.35, 0, 0.60, 0.60, 1.60, null, true, 37),
    ('sofa', 'Sofá varanda', v_varanda, 11.10, 2.90, 0, 1.80, 0.80, 0.80, null, true, 38),
    ('banco', 'Banco varanda', v_varanda, 15.20, 3.20, 90, 1.80, 0.40, 0.45, null, true, 39),
    ('planta', 'Planta varanda 1', v_varanda, 10.55, 0.55, 0, 0.60, 0.60, 1.60, null, true, 40),
    ('planta', 'Planta varanda 2', v_varanda, 15.35, 0.55, 0, 0.60, 0.60, 1.60, null, true, 41),
    ('planta', 'Planta varanda 3', v_varanda, 15.35, 4.45, 0, 0.60, 0.60, 1.60, null, true, 42),
    ('sofa', 'Sofá VIP', v_vip, 14.60, 6.15, 0, 1.80, 0.80, 0.80, null, true, 43),
    ('lounge', 'Lounge VIP', v_vip, 11.40, 8.90, 0, 1.60, 1.00, 0.45, null, true, 44),
    ('planta', 'Planta VIP 1', v_vip, 15.35, 9.35, 0, 0.60, 0.60, 1.60, null, true, 45),
    ('planta', 'Planta VIP 2', v_vip, 10.55, 5.55, 0, 0.60, 0.60, 1.60, null, true, 46);

  -- Mesas demonstrativas (editáveis). Nenhuma reserva é criada.
  insert into public.deliave_mesas (
    nome, capacidade, capacidade_min, area, setor_id, formato,
    posicao_x, posicao_y, rotacao, largura, profundidade, altura,
    bloqueada, ativa, observacoes
  ) values
    ('Mesa 01', 4, 2, 'Salão Principal', v_salao, 'redonda', 2.20, 2.00, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 02', 4, 2, 'Salão Principal', v_salao, 'redonda', 4.90, 2.00, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 03', 6, 4, 'Salão Principal', v_salao, 'retangular', 2.80, 5.00, 0, 1.90, 0.95, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 04', 6, 4, 'Salão Principal', v_salao, 'retangular', 5.80, 5.00, 0, 1.90, 0.95, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 05', 4, 2, 'Salão Principal', v_salao, 'quadrada', 7.80, 2.00, 0, 1.00, 1.00, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 06', 2, 1, 'Salão Principal', v_salao, 'bistro', 7.80, 4.00, 0, 0.70, 0.70, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 07', 4, 2, 'Varanda', v_varanda, 'redonda', 11.90, 1.70, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 08', 4, 2, 'Varanda', v_varanda, 'redonda', 14.20, 1.70, 0, 1.20, 1.20, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa 09', 6, 4, 'Varanda', v_varanda, 'retangular', 13.00, 4.00, 0, 1.90, 0.95, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa VIP 10', 6, 4, 'VIP', v_vip, 'vip', 12.40, 6.60, 0, 2.00, 1.00, 0.76, false, true, 'Layout demonstrativo editável'),
    ('Mesa VIP 11', 8, 4, 'VIP', v_vip, 'vip', 14.00, 8.20, 0, 2.40, 1.10, 0.76, false, true, 'Layout demonstrativo editável');

  update public.deliave_configuracoes
  set mapa_3d_layout_demonstrativo = true,
      mapa_3d_ativo = false
  where id = 1;

  return public.deliave_admin_salao_snapshot();
end;
$$;

revoke all on function public.deliave_admin_gerar_layout_inicial() from public, anon;
grant execute on function public.deliave_admin_gerar_layout_inicial() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 13. Reserva pública em mesa específica (validação definitiva no servidor)
-- ---------------------------------------------------------------------------

create or replace function public.deliave_criar_reserva_mesa(
  p_data date,
  p_hora time,
  p_mesa_id uuid,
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
  if p_mesa_id is null then
    raise exception 'Escolha a mesa desejada.';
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

  -- Mesma trava por data usada pelo fluxo convencional: evita reservas simultâneas na mesma mesa.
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
  where m.id = p_mesa_id
  for update;

  if not found then
    raise exception 'Mesa não encontrada. Atualize o mapa e escolha outra mesa.';
  end if;
  if not v_mesa.ativa then
    raise exception 'Esta mesa não está disponível.';
  end if;
  if v_mesa.bloqueada then
    raise exception 'Esta mesa está bloqueada.';
  end if;
  if v_mesa.capacidade < p_pessoas then
    raise exception 'A mesa % comporta até % pessoas.', v_mesa.nome, v_mesa.capacidade;
  end if;
  if v_mesa.capacidade_min > p_pessoas then
    raise exception 'A mesa % é indicada para pelo menos % pessoas.', v_mesa.nome, v_mesa.capacidade_min;
  end if;

  if exists (
    select 1 from public.deliave_bloqueios b
    where b.data = p_data
      and b.mesa_id = v_mesa.id
      and (
        b.hora_inicio is null
        or ((p_data + b.hora_inicio) < v_fim and (p_data + b.hora_fim) > v_inicio)
      )
  ) then
    raise exception 'Esta mesa está bloqueada neste horário. Escolha outra mesa.';
  end if;

  if exists (
    select 1 from public.deliave_reservas r
    where r.mesa_id = v_mesa.id
      and r.data = p_data
      and r.status in ('pendente', 'confirmada')
      and (p_data + r.hora) < v_fim
      and (p_data + r.hora + make_interval(mins => r.duracao_min)) > v_inicio
  ) then
    raise exception 'Esta mesa acabou de ser reservada para este horário. Escolha outra mesa.';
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

revoke all on function public.deliave_criar_reserva_mesa(date, time, uuid, integer, text, text, text, text) from public;
grant execute on function public.deliave_criar_reserva_mesa(date, time, uuid, integer, text, text, text, text)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 14. Realtime para o editor do salão
-- ---------------------------------------------------------------------------

do $$
declare
  v_tabela text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_tabela in array array[
      'deliave_salao_setores',
      'deliave_salao_elementos'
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
