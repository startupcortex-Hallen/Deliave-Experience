-- DELIAVE EXPERIENCE — otimização do salvamento do salão 3D
-- Evita incrementar versão/updated_at de mesas e elementos que não mudaram,
-- preservando o controle de concorrência e reduzindo eventos de realtime.
-- Rollback: reaplicar a definição de deliave_admin_salvar_salao da migration 202612190001.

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
  v_ativa boolean;
  v_formato text;
  v_setor_id uuid;
  v_area text;
  v_num numeric;
  v_cap_min integer;
  v_px numeric;
  v_py numeric;
  v_rot numeric;
  v_larg numeric;
  v_prof numeric;
  v_alt numeric;
  v_bloqueada boolean;
  v_motivo text;
  v_obs text;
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
        v_px := coalesce((v_item->>'posicao_x')::numeric, v_elemento.posicao_x);
        v_py := coalesce((v_item->>'posicao_y')::numeric, v_elemento.posicao_y);
        v_rot := coalesce((v_item->>'rotacao')::numeric, v_elemento.rotacao);
        v_larg := coalesce((v_item->>'largura')::numeric, v_elemento.largura);
        v_prof := coalesce((v_item->>'profundidade')::numeric, v_elemento.profundidade);
        v_alt := coalesce((v_item->>'altura')::numeric, v_elemento.altura);
        if (v_elemento.tipo, v_elemento.nome, v_elemento.setor_id, v_elemento.posicao_x,
            v_elemento.posicao_y, v_elemento.rotacao, v_elemento.largura, v_elemento.profundidade,
            v_elemento.altura, v_elemento.cor, v_elemento.ativo, v_elemento.ordem)
           is distinct from
           (v_tipo, v_nome, v_setor_id, v_px, v_py, v_rot, v_larg, v_prof, v_alt, v_cor,
            v_ativo, v_ordem) then
          update public.deliave_salao_elementos
          set tipo = v_tipo,
              nome = v_nome,
              setor_id = v_setor_id,
              posicao_x = v_px,
              posicao_y = v_py,
              rotacao = v_rot,
              largura = v_larg,
              profundidade = v_prof,
              altura = v_alt,
              cor = v_cor,
              ativo = v_ativo,
              ordem = v_ordem,
              versao = versao + 1
          where id = v_id;
        end if;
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
        v_px := coalesce((v_item->>'posicao_x')::numeric, v_mesa.posicao_x);
        v_py := coalesce((v_item->>'posicao_y')::numeric, v_mesa.posicao_y);
        v_rot := coalesce((v_item->>'rotacao')::numeric, v_mesa.rotacao);
        v_larg := coalesce((v_item->>'largura')::numeric, v_mesa.largura);
        v_prof := coalesce((v_item->>'profundidade')::numeric, v_mesa.profundidade);
        v_alt := coalesce((v_item->>'altura')::numeric, v_mesa.altura);
        v_cap_min := coalesce((v_item->>'capacidade_min')::integer, v_mesa.capacidade_min);
        v_area := case
          when v_item ? 'area' then nullif(trim(coalesce(v_item->>'area', '')), '')
          else coalesce(
            (select s.nome from public.deliave_salao_setores s where s.id = v_setor_id),
            v_mesa.area
          )
        end;
        v_bloqueada := coalesce((v_item->>'bloqueada')::boolean, v_mesa.bloqueada);
        v_motivo := case
          when v_item ? 'motivo_bloqueio'
            then nullif(trim(coalesce(v_item->>'motivo_bloqueio', '')), '')
          else v_mesa.motivo_bloqueio
        end;
        v_ativa := coalesce((v_item->>'ativa')::boolean, v_mesa.ativa);
        v_obs := case
          when v_item ? 'observacoes'
            then nullif(trim(coalesce(v_item->>'observacoes', '')), '')
          else v_mesa.observacoes
        end;
        if (v_mesa.nome, v_mesa.capacidade, v_mesa.capacidade_min, v_mesa.formato,
            v_mesa.setor_id, v_mesa.area, v_mesa.posicao_x, v_mesa.posicao_y, v_mesa.rotacao,
            v_mesa.largura, v_mesa.profundidade, v_mesa.altura, v_mesa.bloqueada,
            v_mesa.motivo_bloqueio, v_mesa.ativa, v_mesa.observacoes)
           is distinct from
           (v_nome, v_num::integer, v_cap_min, v_formato, v_setor_id, v_area, v_px, v_py,
            v_rot, v_larg, v_prof, v_alt, v_bloqueada, v_motivo, v_ativa, v_obs) then
          update public.deliave_mesas
          set nome = v_nome,
              capacidade = v_num::integer,
              capacidade_min = v_cap_min,
              formato = v_formato,
              setor_id = v_setor_id,
              area = v_area,
              posicao_x = v_px,
              posicao_y = v_py,
              rotacao = v_rot,
              largura = v_larg,
              profundidade = v_prof,
              altura = v_alt,
              bloqueada = v_bloqueada,
              motivo_bloqueio = v_motivo,
              ativa = v_ativa,
              observacoes = v_obs,
              versao = versao + 1
          where id = v_id;
        end if;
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

notify pgrst, 'reload schema';
