-- Permite a tipografia cinematográfica Bebas Neue + Figtree na configuração pública.
alter table public.deliave_configuracoes
  drop constraint if exists deliave_configuracoes_tipografia_check;

alter table public.deliave_configuracoes
  add constraint deliave_configuracoes_tipografia_check
  check (tipografia in ('fraunces_figtree', 'bricolage_figtree', 'playfair_dm', 'bebas_figtree'));

notify pgrst, 'reload schema';
