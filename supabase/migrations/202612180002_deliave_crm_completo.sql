-- DELIAVE CRM — fase 2: campos personalizados, auditoria, merge de clientes e captura pública de leads.

create table if not exists public.deliave_crm_campos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (char_length(trim(nome)) between 2 and 80),
  chave text not null unique check (chave ~ '^[a-z0-9_]{2,40}$'),
  tipo text not null default 'texto' check (tipo in ('texto', 'numero', 'data', 'selecao')),
  opcoes text[] not null default '{}'::text[],
  entidade text not null default 'negocio' check (entidade in ('cliente', 'negocio')),
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deliave_crm_campos_valores (
  id uuid primary key default gen_random_uuid(),
  campo_id uuid not null references public.deliave_crm_campos(id) on delete cascade,
  cliente_id uuid references public.deliave_clientes(id) on delete cascade,
  negocio_id uuid references public.deliave_crm_negocios(id) on delete cascade,
  valor text,
  updated_at timestamptz not null default now(),
  check ((cliente_id is not null)::int + (negocio_id is not null)::int = 1)
);
create unique index if not exists deliave_crm_campos_val_cliente_uidx on public.deliave_crm_campos_valores (campo_id, cliente_id) where cliente_id is not null;
create unique index if not exists deliave_crm_campos_val_negocio_uidx on public.deliave_crm_campos_valores (campo_id, negocio_id) where negocio_id is not null;

create table if not exists public.deliave_crm_auditoria (
  id uuid primary key default gen_random_uuid(),
  entidade text not null,
  registro_id uuid,
  acao text not null check (acao in ('insert', 'update', 'delete')),
  usuario_id uuid,
  dados jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists deliave_crm_auditoria_created_idx on public.deliave_crm_auditoria (created_at desc);
create index if not exists deliave_crm_auditoria_entidade_idx on public.deliave_crm_auditoria (entidade, created_at desc);

create or replace function public.deliave_crm_auditar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_dados jsonb;
begin
  begin
    v_id := case when tg_op = 'DELETE' then old.id else new.id end;
    v_dados := case when tg_op = 'DELETE' then jsonb_build_object('antes', to_jsonb(old))
                    when tg_op = 'UPDATE' then jsonb_build_object('antes', to_jsonb(old), 'depois', to_jsonb(new))
                    else jsonb_build_object('depois', to_jsonb(new)) end;
    insert into public.deliave_crm_auditoria (entidade, registro_id, acao, usuario_id, dados)
    values (tg_table_name, v_id, lower(tg_op), auth.uid(), v_dados);
  exception when others then null;
  end;
  return coalesce(new, old);
end;
$$;

do $$
declare
  v_tabela text;
  v_trigger text;
begin
  foreach v_tabela in array array['deliave_crm_etapas','deliave_crm_negocios','deliave_crm_atividades','deliave_crm_notas','deliave_crm_templates','deliave_crm_metas','deliave_crm_campos'] loop
    v_trigger := v_tabela || '_audit';
    execute format('drop trigger if exists %I on public.%I', v_trigger, v_tabela);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.deliave_crm_auditar()', v_trigger, v_tabela);
  end loop;
end;
$$;

alter table public.deliave_crm_campos enable row level security;
alter table public.deliave_crm_campos_valores enable row level security;
alter table public.deliave_crm_auditoria enable row level security;
do $$
declare v_tabela text;
begin
  foreach v_tabela in array array['deliave_crm_campos','deliave_crm_campos_valores','deliave_crm_auditoria'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_admin_all', v_tabela);
    execute format('create policy %I on public.%I for all to authenticated using (public.deliave_e_admin()) with check (public.deliave_e_admin())', v_tabela || '_admin_all', v_tabela);
    execute format('revoke all on table public.%I from public, anon', v_tabela);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', v_tabela);
    execute format('grant all on table public.%I to service_role', v_tabela);
  end loop;
end;
$$;

create or replace function public.deliave_crm_mesclar_clientes(p_principal uuid, p_duplicado uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.deliave_e_admin() then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if p_principal is null or p_duplicado is null or p_principal = p_duplicado then raise exception 'Clientes inválidos para mesclagem.'; end if;
  if not exists (select 1 from public.deliave_clientes where id = p_principal) or not exists (select 1 from public.deliave_clientes where id = p_duplicado) then
    raise exception 'Cliente não encontrado.';
  end if;

  update public.deliave_reservas set cliente_id = p_principal where cliente_id = p_duplicado;
  update public.deliave_crm_negocios set cliente_id = p_principal where cliente_id = p_duplicado;
  update public.deliave_crm_atividades set cliente_id = p_principal where cliente_id = p_duplicado;
  update public.deliave_crm_notas set cliente_id = p_principal where cliente_id = p_duplicado;

  insert into public.deliave_crm_contato_etiquetas (cliente_id, etiqueta_id)
  select p_principal, etiqueta_id from public.deliave_crm_contato_etiquetas where cliente_id = p_duplicado
  on conflict (cliente_id, etiqueta_id) do nothing;
  delete from public.deliave_crm_contato_etiquetas where cliente_id = p_duplicado;

  insert into public.deliave_crm_campos_valores (campo_id, cliente_id, valor, updated_at)
  select campo_id, p_principal, valor, updated_at from public.deliave_crm_campos_valores where cliente_id = p_duplicado
  on conflict (campo_id, cliente_id) where cliente_id is not null do update set valor = excluded.valor, updated_at = excluded.updated_at;
  delete from public.deliave_crm_campos_valores where cliente_id = p_duplicado;

  delete from public.deliave_clientes where id = p_duplicado;
end;
$$;
revoke all on function public.deliave_crm_mesclar_clientes(uuid, uuid) from public, anon;
grant execute on function public.deliave_crm_mesclar_clientes(uuid, uuid) to authenticated, service_role;

create or replace function public.deliave_crm_lead_publico(
  p_nome text, p_telefone text, p_email text default null,
  p_origem text default 'site', p_mensagem text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_nome text := trim(coalesce(p_nome, ''));
  v_tel text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_email text := nullif(trim(coalesce(p_email, '')), '');
  v_origem text := coalesce(nullif(trim(p_origem), ''), 'site');
  v_msg text := nullif(trim(coalesce(p_mensagem, '')), '');
  v_cliente uuid;
  v_etapa uuid;
  v_negocio uuid;
begin
  if char_length(v_nome) < 2 or char_length(v_nome) > 120 then raise exception 'Informe seu nome completo.'; end if;
  if char_length(v_tel) < 8 or char_length(v_tel) > 15 then raise exception 'Informe um telefone válido com DDD.'; end if;
  if v_msg is not null and char_length(v_msg) > 500 then raise exception 'Mensagem longa demais.'; end if;
  if v_origem not in ('site', 'whatsapp', 'indicacao', 'presencial', 'outro') then v_origem := 'site'; end if;

  v_cliente := public.deliave_upsert_cliente(v_nome, v_tel, v_email);
  select id into v_etapa from public.deliave_crm_etapas where ativo and tipo = 'aberto' order by ordem limit 1;
  if v_etapa is null then raise exception 'Funil do CRM sem etapa aberta.'; end if;

  insert into public.deliave_crm_negocios
    (titulo, cliente_id, contato_nome, contato_telefone, contato_email, etapa_id, valor, probabilidade, origem, proxima_acao_em, observacoes)
  values
    (left('Lead • ' || v_nome, 140), v_cliente, v_nome, v_tel, v_email, v_etapa, 0, 20, v_origem, now() + interval '1 day',
     left(coalesce(v_msg, 'Lead recebido pelo site.'), 2000))
  returning id into v_negocio;

  insert into public.deliave_crm_atividades (titulo, tipo, descricao, cliente_id, negocio_id, data_hora, concluida)
  values (left('Responder lead • ' || v_nome, 140), 'whatsapp', 'Entrar em contato com o novo lead recebido pelo site.', v_cliente, v_negocio, now() + interval '1 day', false);

  return jsonb_build_object('ok', true, 'negocio_id', v_negocio, 'cliente_id', v_cliente, 'mensagem', 'Recebemos seu contato! Em breve falaremos com você.');
end;
$$;
revoke all on function public.deliave_crm_lead_publico(text, text, text, text, text) from public;
grant execute on function public.deliave_crm_lead_publico(text, text, text, text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
