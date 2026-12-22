import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migrations = [
  "supabase/migrations/202611170001_deliave.sql",
  "supabase/migrations/202611170002_deliave_endereco_mapa.sql",
  "supabase/migrations/202611170003_deliave_tipografia_cinema.sql",
  "supabase/migrations/202611170004_deliave_combos_configuraveis.sql",
  "supabase/migrations/202611180001_deliave_pagamentos_impressao.sql",
  "supabase/migrations/202611190001_deliave_infinitepay.sql",
  "supabase/migrations/202611220001_deliave_protege_pagamento_online.sql",
  "supabase/migrations/202612030001_deliave_crud_admin.sql",
  "supabase/migrations/202612160001_deliave_experiencia.sql",
];
const db = new PGlite();

const stubs = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claim.role', true), '')
$$;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;
alter table storage.objects enable row level security;
`;

await db.exec(stubs);
for (const arquivo of migrations) {
  await db.exec(fs.readFileSync(arquivo, "utf8"));
}

const adminId = "11111111-1111-4111-8111-111111111111";
const clientId = "22222222-2222-4222-8222-222222222222";
const token = "2b0f0a0e-1111-4111-8111-111111111111";
const today = new Date().toISOString();

const tables = await db.query(`
  select table_name
  from information_schema.tables
  where table_schema = 'public' and table_name like 'deliave_%'
`);
assert.equal(tables.rows.length, 29, "devem existir 29 tabelas prefixadas");

const settings = await db.query(
  "select nome_estabelecimento, status_abertura from public.deliave_configuracoes",
);
assert.equal(settings.rows[0].nome_estabelecimento, "DELIAVE EXPERIENCE");

const categorias = await db.query(
  "select nome from public.deliave_categorias order by ordem",
);
assert.deepEqual(
  categorias.rows.map((row) => row.nome),
  ["Carnes na Parrilla", "American BBQ", "Acompanhamentos", "Bebidas", "Sobremesas"],
);

await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data)
  values
    ('${adminId}', 'admin@deliave.example', '{"full_name":"Admin"}'::jsonb),
    ('${clientId}', 'cliente@example.com', '{}'::jsonb);

  select public.deliave_promover_admin('admin@deliave.example');

  insert into public.deliave_horarios (dia_semana, sequencia, fechado, abre, fecha)
  select dia, 1, false, '00:00', '23:59'
  from generate_series(0, 6) as dia
  on conflict (dia_semana, sequencia) do update
  set fechado = false, abre = '00:00', fecha = '23:59';
  update public.deliave_configuracoes set status_abertura = 'aberto';

  insert into public.deliave_produtos (categoria_id, nome, preco, ativo, disponivel)
  select id, 'Moqueca de peixe', 59.90, true, true
  from public.deliave_categorias where nome = 'Carnes na Parrilla';

  insert into public.deliave_adicionais (produto_id, nome, preco, grupo, min_qtd, max_qtd, disponivel)
  select id, 'Farofa extra', 3.50, 'Extras', 0, 3, true
  from public.deliave_produtos where nome = 'Moqueca de peixe';

  insert into public.deliave_combos (nome, preco, ativo, disponivel)
  values ('Combo da casa', 69.90, true, true);
  insert into public.deliave_combo_itens (combo_id, produto_id, quantidade)
  select c.id, p.id, 1
  from public.deliave_combos c, public.deliave_produtos p
  where c.nome = 'Combo da casa' and p.nome = 'Moqueca de peixe';

  insert into public.deliave_cupons (codigo, tipo, valor, pedido_minimo, ativo)
  values ('BEMVINDO10', 'percentual', 10, 30, true);
`);

const perfil = await db.query("select papel from public.deliave_perfis where id = $1", [
  adminId,
]);
assert.equal(perfil.rows[0].papel, "admin", "promoção de administrador deve funcionar");

const aberto = await db.query("select public.deliave_esta_aberto() as aberto");
assert.equal(aberto.rows[0].aberto, true);

const cupom = await db.query(
  "select * from public.deliave_validar_cupom('BEMVINDO10', 100)",
);
assert.equal(cupom.rows[0].valido, true);
assert.equal(Number(cupom.rows[0].desconto), 10);

const produto = await db.query(
  "select id from public.deliave_produtos where nome = 'Moqueca de peixe'",
);
const adicional = await db.query("select id from public.deliave_adicionais limit 1");
const itens = JSON.stringify([
  {
    produto_id: produto.rows[0].id,
    quantidade: 2,
    adicionais: [adicional.rows[0].id],
    observacao: "sem coentro",
  },
]);
const endereco = JSON.stringify({
  cep: "40000-000",
  endereco: "Rua da Bahia",
  numero: "10",
  bairro: "Centro",
  cidade: "Salvador",
  latitude: -12.9777,
  longitude: -38.5016,
});

const pedido = await db.query(
  `select * from public.deliave_place_order(
    'Cliente Teste', '(71) 99999-9999', 'cliente@example.com', 'delivery', $1::jsonb, $2::jsonb, 'pix', null, 'Teste', 'BEMVINDO10'
  )`,
  [endereco, itens],
);
const criado = pedido.rows[0];
assert.equal(criado.numero, 1001);
assert.equal(Number(criado.subtotal), 126.8);
assert.equal(Number(criado.desconto), 12.68);
assert.equal(Number(criado.total), 114.12);

const consulta = await db.query("select * from public.deliave_get_pedido($1, $2)", [
  criado.pedido_id,
  criado.tracking_token,
]);
const payload =
  typeof consulta.rows[0].deliave_get_pedido === "string"
    ? JSON.parse(consulta.rows[0].deliave_get_pedido)
    : consulta.rows[0].deliave_get_pedido;
assert.equal(payload.status, "novo");
assert.equal(payload.itens.length, 1);
assert.equal(payload.historico.length, 1);
assert.equal(Number(payload.endereco.latitude), -12.9777);
assert.equal(Number(payload.endereco.longitude), -38.5016);

await db.exec(
  `update public.deliave_pedidos set status = 'em_preparo' where id = '${criado.pedido_id}'`,
);
const consulta2 = await db.query("select * from public.deliave_get_pedido($1, $2)", [
  criado.pedido_id,
  criado.tracking_token,
]);
const payload2 =
  typeof consulta2.rows[0].deliave_get_pedido === "string"
    ? JSON.parse(consulta2.rows[0].deliave_get_pedido)
    : consulta2.rows[0].deliave_get_pedido;
assert.equal(payload2.historico.length, 2, "histórico deve registrar mudança de status");

async function as(role, sub, fn) {
  await db.exec("reset role");
  await db.exec(`set role ${role}`);
  await db.exec(`set request.jwt.claim.role = '${role}'`);
  await db.exec(`set request.jwt.claim.sub = ${sub ? `'${sub}'` : "''"}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.exec("reset request.jwt.claim.role");
    await db.exec("reset request.jwt.claim.sub");
  }
}

async function contar(tabela, role, sub) {
  return as(role, sub, async () => {
    try {
      const resposta = await db.query(`select count(*)::int as total from public.${tabela}`);
      return resposta.rows[0].total;
    } catch (erro) {
      return `negado:${erro.code}`;
    }
  });
}

const pedidoAnon = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_place_order('Cliente Anon', '(71) 98888-8888', null, 'retirada', null, $1::jsonb, 'pix', null, null, null)",
    [
      JSON.stringify([
        { produto_id: produto.rows[0].id, quantidade: 1, adicionais: [adicional.rows[0].id] },
      ]),
    ],
  );
  return resposta.rows[0];
});
assert.equal(pedidoAnon.numero, 1002, "pedido anônimo deve ser permitido");

await db.exec(`
  insert into public.deliave_avaliacoes (pedido_id, cliente_nome, nota, comentario, aprovado)
  values
    ('${criado.pedido_id}', 'Cliente', 5, 'Muito bom', true),
    ('${pedidoAnon.pedido_id}', 'Cliente', 4, 'Aguardando', false);
`);

assert.equal(await contar("deliave_configuracoes", "anon", null), 1);
assert.equal(await contar("deliave_categorias", "anon", null), 5);
assert.equal(await contar("deliave_produtos", "anon", null), 1);
assert.match(String(await contar("deliave_pedidos", "anon", null)), /^negado:/);
assert.match(String(await contar("deliave_cupons", "anon", null)), /^negado:/);
assert.equal(await contar("deliave_avaliacoes", "anon", null), 1);

async function inserirCategoria(role, sub) {
  return as(role, sub, async () => {
    try {
      await db.exec(
        `insert into public.deliave_categorias (nome) values ('Teste ${role} ${today}')`,
      );
      return "permitido";
    } catch (erro) {
      return `negado:${erro.code}`;
    }
  });
}
assert.match(await inserirCategoria("anon", null), /^negado:/);
assert.match(await inserirCategoria("authenticated", clientId), /^negado:/);
assert.equal(await inserirCategoria("authenticated", adminId), "permitido");

const comboCriado = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "select public.deliave_admin_salvar_combo($1::jsonb, $2::jsonb) as id",
    [
      JSON.stringify({
        nome: "Combo teste",
        descricao: null,
        imagem_url: null,
        preco: 10,
        disponivel: true,
        destaque: false,
        ordem: 0,
        ativo: true,
      }),
      JSON.stringify([{ produto_id: produto.rows[0].id, quantidade: 1 }]),
    ],
  );
  return resposta.rows[0].id;
});
assert.ok(comboCriado, "administrador deve salvar combo de forma atômica");

const comboCliente = await as("authenticated", clientId, async () => {
  try {
    await db.query("select public.deliave_admin_salvar_combo($1::jsonb, $2::jsonb)", [
      JSON.stringify({ nome: "Combo cliente", preco: 10 }),
      JSON.stringify([{ produto_id: produto.rows[0].id, quantidade: 1 }]),
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(comboCliente, /^negado:/, "cliente não pode salvar combo");

const autopromocao = await as("authenticated", clientId, async () => {
  try {
    await db.exec("select public.deliave_promover_admin('cliente@example.com')");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(autopromocao, /^negado:/, "cliente não pode se promover");

const inserirPerfilAdmin = await as("authenticated", clientId, async () => {
  try {
    await db.exec(
      `insert into public.deliave_perfis (id, nome, papel) values ('${clientId}', 'Cliente', 'admin')`,
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(inserirPerfilAdmin, /^negado:/, "cliente não pode inserir perfil admin");

const alterarPapel = await as("authenticated", clientId, async () => {
  try {
    await db.exec(
      `update public.deliave_perfis set papel = 'admin' where id = '${clientId}'`,
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(alterarPapel, /^negado:/, "cliente não pode alterar o próprio papel");

async function upload(role, sub) {
  return as(role, sub, async () => {
    try {
      await db.exec(
        `insert into storage.objects (bucket_id, name) values ('deliave-imagens', 'produtos/teste.webp')`,
      );
      return "permitido";
    } catch (erro) {
      return `negado:${erro.code}`;
    }
  });
}
assert.match(await upload("authenticated", clientId), /^negado:/);
assert.equal(await upload("authenticated", adminId), "permitido");

assert.equal(await contar("deliave_pedidos", "authenticated", clientId), 0);
assert.equal(await contar("deliave_pedidos", "authenticated", adminId), 2);

// ---------------------------------------------------------------------------
// Pagamentos online e impressão
// ---------------------------------------------------------------------------

const filaInicial = await db.query(
  "select count(*)::int as total from public.deliave_fila_impressao where pedido_id = $1",
  [criado.pedido_id],
);
assert.equal(
  filaInicial.rows[0].total,
  1,
  "pedido deve entrar automaticamente na fila de impressão",
);

const jobAutomatico = await db.query(
  "select id, job_key, status, payload from public.deliave_fila_impressao where pedido_id = $1",
  [criado.pedido_id],
);
assert.equal(jobAutomatico.rows[0].status, "pendente");
assert.match(jobAutomatico.rows[0].job_key, /^pedido:.*:principal$/);
assert.equal(jobAutomatico.rows[0].payload.itens.length, 1);
assert.equal(jobAutomatico.rows[0].payload.itens[0].adicionais[0].nome, "Farofa extra");

const pagamentoPublicoInicial = await as("anon", null, async () => {
  const resposta = await db.query("select public.deliave_pagamento_publico() as config");
  return resposta.rows[0].config;
});
assert.equal(pagamentoPublicoInicial.infinitepay_ativo, false);
assert.equal(pagamentoPublicoInicial.online_ativo, false);

const impressora = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "select public.deliave_criar_impressora('Impressora teste', 80, 'principal') as dados",
  );
  return resposta.rows[0].dados;
});
assert.ok(impressora.token, "criação da impressora deve retornar token uma única vez");
assert.equal(impressora.largura_mm, 80);

const tokenInvalido = await as("anon", null, async () => {
  try {
    await db.query("select * from public.deliave_agente_claim_jobs('token-invalido', 5)");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(tokenInvalido, /^negado:/, "token inválido não pode retirar trabalhos");

const trabalhos = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_agente_claim_jobs($1, 5)",
    [impressora.token],
  );
  return resposta.rows;
});
assert.ok(trabalhos.length >= 2, "agente deve retirar os trabalhos pendentes");
assert.equal(trabalhos[0].status, undefined);
assert.equal(trabalhos[0].largura_mm, 80);

const primeiroJob = trabalhos.find((job) => job.pedido_id === criado.pedido_id);
assert.ok(primeiroJob, "trabalho do pedido principal deve estar na fila");

await as("anon", null, async () => {
  await db.query("select public.deliave_agente_concluir($1, $2, true, null)", [
    impressora.token,
    primeiroJob.id,
  ]);
});

const jobImpresso = await db.query(
  "select status, completed_at, tentativas from public.deliave_fila_impressao where id = $1",
  [primeiroJob.id],
);
assert.equal(jobImpresso.rows[0].status, "impresso");
assert.ok(jobImpresso.rows[0].completed_at);
assert.equal(jobImpresso.rows[0].tentativas, 1);

const reimpressao = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "select public.deliave_enfileirar_reimpressao($1) as id",
    [criado.pedido_id],
  );
  return resposta.rows[0].id;
});
assert.ok(reimpressao);
const jobReimpresso = await db.query(
  "select reimpressao, solicitado_por, status from public.deliave_fila_impressao where id = $1",
  [reimpressao],
);
assert.equal(jobReimpresso.rows[0].reimpressao, true);
assert.equal(jobReimpresso.rows[0].solicitado_por, adminId);
assert.equal(jobReimpresso.rows[0].status, "pendente");

const jobTeste = await as("authenticated", adminId, async () => {
  const resposta = await db.query("select public.deliave_enfileirar_teste($1) as id", [
    impressora.id,
  ]);
  return resposta.rows[0].id;
});
const jobTesteRow = await db.query(
  "select tipo, payload from public.deliave_fila_impressao where id = $1",
  [jobTeste],
);
assert.equal(jobTesteRow.rows[0].tipo, "teste");
assert.equal(jobTesteRow.rows[0].payload.teste, true);

const inserirFilaCliente = await as("authenticated", clientId, async () => {
  try {
    await db.exec(
      `insert into public.deliave_fila_impressao (job_key, payload) values ('cliente:${today}', '{}'::jsonb)`,
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(
  inserirFilaCliente,
  /^negado:/,
  "cliente não pode inserir trabalho de impressão arbitrário",
);

await db.exec(`
  insert into public.deliave_pagamentos
    (pedido_id, ambiente, tipo, status, status_gateway, metodo, valor, gateway_order_id,
     gateway_payment_id, gateway_checkout_id, gateway_external_reference, idempotency_key,
     checkout_url, receipt_url)
  values
    ('${criado.pedido_id}', 'producao', 'online', 'pendente', 'link_criado', 'checkout', 114.12,
     '${criado.pedido_id}', 'TX_TESTE_1', 'SLUG_TESTE_1', 'deliave-experience:${criado.pedido_id}',
     'idem-teste-1', 'https://checkout.infinitepay.com.br/shop?lenc=teste',
     'https://comprovante.example.com/teste');

  update public.deliave_pagamentos
  set status = 'aprovado', status_gateway = 'paid', tipo = 'pix', aprovado_em = now()
  where pedido_id = '${criado.pedido_id}';

  update public.deliave_pedidos
  set pagamento_provedor = 'infinitepay', pagamento_online_tipo = 'online'
  where id = '${criado.pedido_id}';

  update public.deliave_pedidos
  set pagamento_online_tipo = 'pix', status_pagamento = 'pago'
  where id = '${criado.pedido_id}';

  update public.deliave_pagamento_config
  set infinitepay_ativo = true
  where id = 1;
`);

const consultaPagamento = await db.query(
  "select * from public.deliave_get_pedido($1, $2)",
  [criado.pedido_id, criado.tracking_token],
);
const payloadPagamento =
  typeof consultaPagamento.rows[0].deliave_get_pedido === "string"
    ? JSON.parse(consultaPagamento.rows[0].deliave_get_pedido)
    : consultaPagamento.rows[0].deliave_get_pedido;
assert.equal(payloadPagamento.pagamento_provedor, "infinitepay");
assert.equal(payloadPagamento.pagamento_online_tipo, "pix");
assert.equal(payloadPagamento.pagamento.status, "aprovado");
assert.equal(payloadPagamento.pagamento.tipo, "pix");
assert.equal(payloadPagamento.pagamento.gateway_payment_id, "TX_TESTE_1");
assert.equal(
  payloadPagamento.pagamento.checkout_url,
  "https://checkout.infinitepay.com.br/shop?lenc=teste",
);

const pagamentoPublicoAtivo = await as("anon", null, async () => {
  const resposta = await db.query("select public.deliave_pagamento_publico() as config");
  return resposta.rows[0].config;
});
assert.equal(pagamentoPublicoAtivo.infinitepay_ativo, true);
assert.equal(pagamentoPublicoAtivo.online_ativo, true);

assert.match(
  String(await contar("deliave_pagamentos", "anon", null)),
  /^negado:/,
  "visitante não pode ler pagamentos",
);
assert.equal(await contar("deliave_pagamentos", "authenticated", adminId), 1);

const alterarPagamentoCliente = await as("authenticated", clientId, async () => {
  try {
    await db.exec(
      `update public.deliave_pagamentos set status = 'aprovado' where pedido_id = '${criado.pedido_id}'`,
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(alterarPagamentoCliente, /^negado:/, "cliente não pode aprovar pagamento diretamente");

// ---------------------------------------------------------------------------
// Transição de um banco no formato antigo para o novo gateway
// ---------------------------------------------------------------------------

await db.exec(`
  alter table public.deliave_pagamento_config
    rename column infinitepay_ativo to mercadopago_ativo;
  alter table public.deliave_pagamento_config
    add column pix_online_ativo boolean not null default true;
  alter table public.deliave_pagamento_config
    add column cartao_online_ativo boolean not null default true;
  update public.deliave_pagamento_config
  set mercadopago_ativo = true, pix_online_ativo = true, cartao_online_ativo = true,
      ultimo_teste_ok = true
  where id = 1;

  alter table public.deliave_webhooks_processados
    rename column verificado to assinatura_valida;

  alter table public.deliave_pagamentos
    drop constraint if exists deliave_pagamentos_provedor_check;
  alter table public.deliave_pagamentos
    drop constraint if exists deliave_pagamentos_tipo_check;
  alter table public.deliave_pedidos
    drop constraint if exists deliave_pedidos_pagamento_provedor_check;
  alter table public.deliave_pedidos
    drop constraint if exists deliave_pedidos_pagamento_online_tipo_check;

  alter table public.deliave_pagamentos rename column status_gateway to status_mp;
  alter table public.deliave_pagamentos rename column gateway_order_id to mp_order_id;
  alter table public.deliave_pagamentos rename column gateway_payment_id to mp_payment_id;
  alter table public.deliave_pagamentos rename column gateway_checkout_id to mp_preference_id;
  alter table public.deliave_pagamentos rename column gateway_external_reference to mp_external_reference;
  alter table public.deliave_pagamentos rename column checkout_url to init_point;
  alter table public.deliave_pagamentos drop column if exists receipt_url;
  alter table public.deliave_pagamentos
    add column qr_code text,
    add column qr_code_base64 text,
    add column ticket_url text,
    add column sandbox_init_point text;

  update public.deliave_pagamentos
  set provedor = 'mercadopago', qr_code = '00020126580014br.gov.bcb.pix'
  where pedido_id = '${criado.pedido_id}';

  update public.deliave_pedidos
  set pagamento_provedor = 'mercadopago', pagamento_online_tipo = 'pix'
  where id = '${criado.pedido_id}';

  alter table public.deliave_pagamentos
    add constraint deliave_pagamentos_provedor_check check (provedor = 'mercadopago');
  alter table public.deliave_pagamentos
    add constraint deliave_pagamentos_tipo_check check (tipo in ('pix', 'cartao'));
  alter table public.deliave_pedidos
    add constraint deliave_pedidos_pagamento_provedor_check
    check (pagamento_provedor in ('manual', 'mercadopago'));
  alter table public.deliave_pedidos
    add constraint deliave_pedidos_pagamento_online_tipo_check
    check (pagamento_online_tipo is null or pagamento_online_tipo in ('pix', 'cartao'));

  insert into public.deliave_webhooks_processados
    (provedor, topico, evento_key, assinatura_valida, status, payload_resumo)
  values
    ('mercadopago', 'payment', 'legado|${criado.pedido_id}', true, 'processado', '{}'::jsonb);

  insert into public.deliave_pagamento_eventos
    (pagamento_id, pedido_id, origem, evento)
  select id, pedido_id, 'webhook', 'legado'
  from public.deliave_pagamentos
  where pedido_id = '${criado.pedido_id}';
`);

await db.exec(
  fs.readFileSync("supabase/migrations/202611190001_deliave_infinitepay.sql", "utf8"),
);
await db.exec(
  fs.readFileSync("supabase/migrations/202612160001_deliave_experiencia.sql", "utf8"),
);

const colunasPagamento = await db.query(`
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'deliave_pagamentos'
`);
const nomesColunas = colunasPagamento.rows.map((row) => row.column_name);
assert.ok(nomesColunas.includes("gateway_payment_id"), "transição deve criar gateway_payment_id");
assert.ok(nomesColunas.includes("checkout_url"), "transição deve criar checkout_url");
assert.ok(nomesColunas.includes("receipt_url"), "transição deve criar receipt_url");
assert.ok(!nomesColunas.includes("mp_payment_id"), "transição deve remover mp_payment_id");
assert.ok(!nomesColunas.includes("qr_code"), "transição deve remover qr_code");
assert.ok(!nomesColunas.includes("init_point"), "transição deve remover init_point");

const configTransicao = await db.query(
  "select * from public.deliave_pagamento_config where id = 1",
);
assert.equal(
  configTransicao.rows[0].infinitepay_ativo,
  false,
  "transição deve exigir nova ativação",
);
assert.equal(configTransicao.rows[0].ultimo_teste_ok, false, "transição deve exigir novo teste");
assert.equal("mercadopago_ativo" in configTransicao.rows[0], false, "coluna antiga deve sair");

const webhooksRestantes = await db.query(
  "select count(*)::int as total from public.deliave_webhooks_processados where provedor = 'mercadopago'",
);
assert.equal(webhooksRestantes.rows[0].total, 0, "webhooks do provedor antigo devem ser removidos");

const colunasWebhook = await db.query(`
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'deliave_webhooks_processados'
`);
const nomesWebhook = colunasWebhook.rows.map((row) => row.column_name);
assert.ok(nomesWebhook.includes("verificado"), "transição deve criar verificado");
assert.ok(!nomesWebhook.includes("assinatura_valida"), "transição deve remover assinatura_valida");

const pagamentosRestantes = await db.query(
  "select count(*)::int as total from public.deliave_pagamentos where pedido_id = $1",
  [criado.pedido_id],
);
assert.equal(
  pagamentosRestantes.rows[0].total,
  0,
  "tentativas do provedor antigo devem ser removidas",
);

const pedidoTransicao = await db.query(
  "select pagamento_provedor, pagamento_online_tipo, status_pagamento from public.deliave_pedidos where id = $1",
  [criado.pedido_id],
);
assert.equal(pedidoTransicao.rows[0].pagamento_provedor, "manual");
assert.equal(pedidoTransicao.rows[0].pagamento_online_tipo, null);
assert.equal(
  pedidoTransicao.rows[0].status_pagamento,
  "pago",
  "status financeiro do pedido deve ser preservado",
);

await db.exec(`
  update public.deliave_pedidos
  set pagamento_provedor = 'infinitepay', status_pagamento = 'pendente'
  where id = '${criado.pedido_id}';
`);

await db.exec("select set_config('request.jwt.claim.role', 'authenticated', false);");
let pagamentoOnlineBloqueado = false;
try {
  await db.query(
    "update public.deliave_pedidos set status_pagamento = 'pago' where id = $1",
    [criado.pedido_id],
  );
} catch {
  pagamentoOnlineBloqueado = true;
}
assert.equal(
  pagamentoOnlineBloqueado,
  true,
  "administrador nao pode confirmar manualmente pagamento online",
);

await db.exec("select set_config('request.jwt.claim.role', 'service_role', false);");
await db.query(
  "update public.deliave_pedidos set status_pagamento = 'pago' where id = $1",
  [criado.pedido_id],
);
const pedidoOnlinePago = await db.query(
  "select status_pagamento from public.deliave_pedidos where id = $1",
  [criado.pedido_id],
);
assert.equal(
  pedidoOnlinePago.rows[0].status_pagamento,
  "pago",
  "backend com service_role deve confirmar pagamento online",
);

// Horários com múltiplos turnos por dia
const horariosMultiplos = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "select * from public.deliave_salvar_horarios($1::jsonb)",
    [
      JSON.stringify([
        { dia_semana: 1, sequencia: 1, fechado: false, abre: "11:00", fecha: "14:00" },
        { dia_semana: 1, sequencia: 2, fechado: false, abre: "18:00", fecha: "22:00" },
        { dia_semana: 2, sequencia: 1, fechado: true, abre: null, fecha: null },
      ]),
    ],
  );
  return resposta.rows;
});
const segunda = horariosMultiplos.filter((horario) => horario.dia_semana === 1);
const terca = horariosMultiplos.filter((horario) => horario.dia_semana === 2);
assert.equal(segunda.length, 2, "segunda deve ter dois turnos");
assert.equal(terca.length, 1, "terça deve ter um registro fechado");
assert.equal(terca[0].fechado, true);
assert.ok(String(segunda[0].abre).startsWith("11:00"));
assert.ok(String(segunda[1].abre).startsWith("18:00"));

let horarioClienteBloqueado = false;
try {
  await as("authenticated", clientId, async () => {
    await db.query("select * from public.deliave_salvar_horarios('[]'::jsonb)");
  });
} catch {
  horarioClienteBloqueado = true;
}
assert.equal(horarioClienteBloqueado, true, "cliente não pode salvar horários");

// Estoque: baixa automática e devolução ao cancelar
const produtoEstoque = await db.query(
  "select id from public.deliave_produtos where nome = 'Moqueca de peixe'",
);
await db.query("update public.deliave_produtos set estoque = 5 where id = $1", [
  produtoEstoque.rows[0].id,
]);

const pedidoEstoque = await as("anon", null, async () => {
  const resposta = await db.query(
    `select * from public.deliave_place_order(
      'Cliente Estoque', '(71) 97777-7777', null, 'retirada', null, $1::jsonb, 'dinheiro', null, null, null
    )`,
    [JSON.stringify([{ produto_id: produtoEstoque.rows[0].id, quantidade: 2 }])],
  );
  return resposta.rows[0];
});
const estoqueDepois = await db.query(
  "select estoque from public.deliave_produtos where id = $1",
  [produtoEstoque.rows[0].id],
);
assert.equal(estoqueDepois.rows[0].estoque, 3, "estoque deve baixar 2 unidades");

let estoqueBloqueado = false;
try {
  await as("anon", null, async () => {
    await db.query(
      `select * from public.deliave_place_order(
        'Cliente Estoque 2', '(71) 96666-6666', null, 'retirada', null, $1::jsonb, 'dinheiro', null, null, null
      )`,
      [JSON.stringify([{ produto_id: produtoEstoque.rows[0].id, quantidade: 10 }])],
    );
  });
} catch {
  estoqueBloqueado = true;
}
assert.equal(estoqueBloqueado, true, "estoque insuficiente deve bloquear o pedido");

await db.query("update public.deliave_pedidos set status = 'cancelado' where id = $1", [
  pedidoEstoque.pedido_id,
]);
const estoqueRestaurado = await db.query(
  "select estoque from public.deliave_produtos where id = $1",
  [produtoEstoque.rows[0].id],
);
assert.equal(estoqueRestaurado.rows[0].estoque, 5, "cancelamento deve devolver o estoque");

// Resposta do estabelecimento na avaliação
await db.query(
  `insert into public.deliave_avaliacoes (pedido_id, cliente_nome, nota, comentario, aprovado)
   values ($1, 'Cliente Teste', 5, 'Muito bom', true)
   on conflict (pedido_id) do update set resposta = null, respondido_em = null`,
  [criado.pedido_id],
);
await db.query(
  "update public.deliave_avaliacoes set resposta = 'Obrigado!', respondido_em = now() where pedido_id = $1",
  [criado.pedido_id],
);
const avaliacaoRespondida = await db.query(
  "select resposta from public.deliave_avaliacoes where pedido_id = $1",
  [criado.pedido_id],
);
assert.equal(avaliacaoRespondida.rows[0].resposta, "Obrigado!");

// ---------------------------------------------------------------------------
// Deliave Experience: reservas, mapa de mesas, comandas, garçons e cozinha
// ---------------------------------------------------------------------------

const gerenteId = "33333333-3333-4333-8333-333333333333";
const garcomId = "44444444-4444-4444-8444-444444444444";
const cozinhaId = "55555555-5555-4555-8555-555555555555";

await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${gerenteId}', 'gerente@deliave.example', '{"full_name":"Gerente"}'::jsonb),
    ('${garcomId}', 'garcom@deliave.example', '{"full_name":"Garçom"}'::jsonb),
    ('${cozinhaId}', 'cozinha@deliave.example', '{"full_name":"Cozinha"}'::jsonb);
  insert into public.deliave_perfis (id, nome, papel) values
    ('${gerenteId}', 'Gerente', 'gerente'),
    ('${garcomId}', 'Garçom', 'garcom'),
    ('${cozinhaId}', 'Cozinha', 'cozinha');
`);

assert.equal(
  (await db.query("select public.deliave_papel_atual() as papel")).rows[0].papel,
  "anon",
);

const datasTeste = await db.query(`
  select d::date as data
  from generate_series(
    ((now() at time zone 'America/Bahia')::date + 14),
    ((now() at time zone 'America/Bahia')::date + 21),
    interval '1 day'
  ) d
  where extract(dow from d) in (2, 3)
  order by d
  limit 2
`);
const dataReserva = datasTeste.rows[0].data;
const dataReserva2 = datasTeste.rows[1].data;

// Admin cria mesas (capacidade)
const mesasCriadas = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    `insert into public.deliave_mesas (nome, capacidade, area)
     values ('Mesa 2', 2, 'Salão'), ('Mesa 4', 4, 'Salão')
     returning id, nome, capacidade`,
  );
  return resposta.rows;
});
assert.equal(mesasCriadas.length, 2);
const mesa2 = mesasCriadas.find((m) => m.nome === "Mesa 2");
const mesa4 = mesasCriadas.find((m) => m.nome === "Mesa 4");

// Garçom não pode criar mesas diretamente
const garcomCriaMesa = await as("authenticated", garcomId, async () => {
  try {
    await db.exec("insert into public.deliave_mesas (nome, capacidade) values ('Mesa X', 2)");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(garcomCriaMesa, /^negado:/, "garçom não gerencia mesas");

// Disponibilidade pública de horários
const slotsIniciais = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_horarios_disponiveis($1::date, 4) where horario = '19:00'",
    [dataReserva],
  );
  return resposta.rows;
});
assert.equal(slotsIniciais.length, 1);
assert.equal(slotsIniciais[0].disponivel, true);
assert.equal(Number(slotsIniciais[0].mesas_disponiveis), 1);

// Reserva pública automática
const reserva1 = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_criar_reserva($1::date, '19:00'::time, 4, 'Cliente Reserva', '(77) 99999-0000', 'reserva@example.com', 'Perto da janela')",
    [dataReserva],
  );
  return resposta.rows[0];
});
assert.match(reserva1.codigo, /^DLV-[A-F0-9]{6}$/);
assert.equal(reserva1.status, "confirmada");
assert.equal(reserva1.mesa_nome, "Mesa 4");
assert.equal(reserva1.duracao_min, 90);
assert.equal(reserva1.pessoas, 4);

const slotsEsgotados = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_horarios_disponiveis($1::date, 4) where horario = '19:00'",
    [dataReserva],
  );
  return resposta.rows;
});
assert.equal(slotsEsgotados[0].disponivel, false, "horário deve ficar esgotado");
assert.equal(slotsEsgotados[0].motivo, "esgotado");

// Impede duplicidade / excesso de capacidade
const reservaDuplicada = await as("anon", null, async () => {
  try {
    await db.query(
      "select * from public.deliave_criar_reserva($1::date, '19:00'::time, 4, 'Outro Cliente', '(77) 98888-0000')",
      [dataReserva],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(reservaDuplicada, /^negado:/, "não pode reservar acima da capacidade");

// Consulta por código + telefone
const consultaReserva = await as("anon", null, async () => {
  const ok = await db.query("select public.deliave_consultar_reserva($1, $2) as dados", [
    reserva1.codigo,
    "(77) 99999-0000",
  ]);
  const errado = await db.query("select public.deliave_consultar_reserva($1, $2) as dados", [
    reserva1.codigo,
    "(77) 90000-0000",
  ]);
  return { ok: ok.rows[0].dados, errado: errado.rows[0].dados };
});
assert.equal(consultaReserva.ok.codigo, reserva1.codigo);
assert.equal(consultaReserva.ok.mesa_nome, "Mesa 4");
assert.equal(consultaReserva.errado, null);

// Admin adiciona outra mesa de 4 lugares e libera novo horário
await as("authenticated", adminId, async () => {
  await db.query("insert into public.deliave_mesas (nome, capacidade, area) values ('Mesa 4B', 4, 'Varanda')");
});
const slotsLiberados = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_horarios_disponiveis($1::date, 4) where horario = '19:00'",
    [dataReserva],
  );
  return resposta.rows[0];
});
assert.equal(slotsLiberados.disponivel, true);
assert.equal(Number(slotsLiberados.mesas_disponiveis), 1);

const reserva2 = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_criar_reserva($1::date, '19:00'::time, 4, 'Segundo Cliente', '(77) 97777-0000')",
    [dataReserva],
  );
  return resposta.rows[0];
});
assert.notEqual(reserva2.codigo, reserva1.codigo);
assert.equal(reserva2.mesa_nome, "Mesa 4B");

// Bloqueio de data pelo administrador
await as("authenticated", adminId, async () => {
  await db.query(
    "insert into public.deliave_bloqueios (data, motivo) values ($1::date, 'Evento fechado')",
    [dataReserva2],
  );
});
const reservaBloqueada = await as("anon", null, async () => {
  try {
    await db.query(
      "select * from public.deliave_criar_reserva($1::date, '19:00'::time, 2, 'Cliente Bloqueio', '(77) 96666-0000')",
      [dataReserva2],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(reservaBloqueada, /bloqueado/i, "data bloqueada deve impedir reserva");

// Cancelamento libera o horário
await as("authenticated", garcomId, async () => {
  await db.query("select public.deliave_admin_status_reserva($1, 'cancelada')", [reserva1.id]);
});
const slotsAposCancelar = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_horarios_disponiveis($1::date, 4) where horario = '19:00'",
    [dataReserva],
  );
  return resposta.rows[0];
});
assert.equal(slotsAposCancelar.disponivel, true, "cancelamento deve liberar a mesa");

// Reagendamento pelo gerente
await as("authenticated", adminId, async () => {
  await db.query("delete from public.deliave_bloqueios where data = $1::date", [dataReserva2]);
});
const reserva3 = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_criar_reserva($1::date, '19:00'::time, 2, 'Cliente Reagenda', '(77) 95555-0000')",
    [dataReserva2],
  );
  return resposta.rows[0];
});
await as("authenticated", gerenteId, async () => {
  await db.query(
    "select public.deliave_admin_reagendar_reserva($1, $2::date, '20:00'::time, 2, null)",
    [reserva3.id, dataReserva2],
  );
});
const reservaReagendada = await db.query(
  "select hora, status from public.deliave_reservas where id = $1",
  [reserva3.id],
);
assert.ok(String(reservaReagendada.rows[0].hora).startsWith("20:00"));
assert.equal(reservaReagendada.rows[0].status, "confirmada");

const cozinhaNaoReagenda = await as("authenticated", cozinhaId, async () => {
  try {
    await db.query(
      "select public.deliave_admin_reagendar_reserva($1, $2::date, '18:00'::time, 2, null)",
      [reserva2.id, dataReserva],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(cozinhaNaoReagenda, /^negado:/, "cozinha não reagenda reservas");

assert.equal(await contar("deliave_clientes", "authenticated", cozinhaId), 0);
const historicoGarcom = await as("authenticated", garcomId, async () => {
  const resposta = await db.query("select count(*)::int as total from public.deliave_historico_pedidos");
  return resposta.rows[0].total;
});
assert.equal(typeof historicoGarcom, "number", "gar?om deve ler hist?rico dos pedidos");
assert.match(String(await contar("deliave_clientes", "anon", null)), /^negado:/);
assert.equal(await contar("deliave_reservas", "authenticated", garcomId), 3);

// Comanda: abrir, enviar pedido com ponto da carne, cozinha prepara, garçom entrega e fecha
const comanda = await as("authenticated", garcomId, async () => {
  const resposta = await db.query(
    "select * from public.deliave_abrir_comanda($1, 'Cliente Mesa', 'Aniversário')",
    [mesa2.id],
  );
  return resposta.rows[0];
});
assert.equal(comanda.status, "aberta");
assert.equal(comanda.mesa_nome, "Mesa 2");

const comandaDuplicada = await as("authenticated", garcomId, async () => {
  try {
    await db.query("select * from public.deliave_abrir_comanda($1)", [mesa2.id]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(comandaDuplicada, /^negado:/, "mesa não pode ter duas comandas abertas");

const mapaOcupada = await as("authenticated", cozinhaId, async () => {
  const resposta = await db.query("select * from public.deliave_mapa_mesas() where id = $1", [
    mesa2.id,
  ]);
  return resposta.rows[0];
});
assert.equal(mapaOcupada.status, "ocupada");
assert.equal(mapaOcupada.comanda_id, comanda.id);

const itemComanda = JSON.stringify([
  {
    produto_id: produto.rows[0].id,
    quantidade: 2,
    ponto_carne: "ao_ponto",
    observacao: "sem sal",
    adicionais: [adicional.rows[0].id],
  },
]);
const pedidoComanda = await as("authenticated", garcomId, async () => {
  const resposta = await db.query(
    "select * from public.deliave_enviar_pedido_comanda($1, $2::jsonb, 'Servir juntos')",
    [comanda.id, itemComanda],
  );
  return resposta.rows[0];
});
assert.equal(Number(pedidoComanda.total), 126.8);

const itensComanda = await db.query(
  "select ponto_carne, observacao from public.deliave_itens_pedido where pedido_id = $1",
  [pedidoComanda.pedido_id],
);
assert.equal(itensComanda.rows[0].ponto_carne, "ao_ponto");
assert.equal(itensComanda.rows[0].observacao, "sem sal");

const pedidoInterno = await db.query(
  "select modalidade, origem, comanda_id, mesa_id, garcom_id, status from public.deliave_pedidos where id = $1",
  [pedidoComanda.pedido_id],
);
assert.equal(pedidoInterno.rows[0].modalidade, "mesa");
assert.equal(pedidoInterno.rows[0].origem, "garcom");
assert.equal(pedidoInterno.rows[0].comanda_id, comanda.id);
assert.equal(pedidoInterno.rows[0].mesa_id, mesa2.id);
assert.equal(pedidoInterno.rows[0].garcom_id, garcomId);
assert.equal(pedidoInterno.rows[0].status, "novo");

await as("authenticated", cozinhaId, async () => {
  await db.query("select public.deliave_atualizar_status_pedido($1, 'em_preparo')", [
    pedidoComanda.pedido_id,
  ]);
  await db.query("select public.deliave_atualizar_status_pedido($1, 'pronto')", [
    pedidoComanda.pedido_id,
  ]);
});

const cozinhaEntrega = await as("authenticated", cozinhaId, async () => {
  try {
    await db.query("select public.deliave_atualizar_status_pedido($1, 'entregue')", [
      pedidoComanda.pedido_id,
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(cozinhaEntrega, /^negado:/, "cozinha não marca entrega no salão");

const fecharAntes = await as("authenticated", garcomId, async () => {
  try {
    await db.query("select * from public.deliave_fechar_comanda($1, 'pix', 0, null)", [comanda.id]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(fecharAntes, /^negado:/, "não fecha comanda com pedido pronto não entregue");

await as("authenticated", garcomId, async () => {
  await db.query("select public.deliave_atualizar_status_pedido($1, 'entregue')", [
    pedidoComanda.pedido_id,
  ]);
});

const fechamento = await as("authenticated", garcomId, async () => {
  const resposta = await db.query(
    "select * from public.deliave_fechar_comanda($1, 'pix', 10, 'Desconto aniversário')",
    [comanda.id],
  );
  return resposta.rows[0];
});
assert.equal(Number(fechamento.subtotal), 126.8);
assert.equal(Number(fechamento.desconto), 10);
assert.equal(Number(fechamento.total), 116.8);

const comandaFechada = await db.query(
  "select status, total, forma_pagamento from public.deliave_comandas where id = $1",
  [comanda.id],
);
assert.equal(comandaFechada.rows[0].status, "fechada");
assert.equal(Number(comandaFechada.rows[0].total), 116.8);
assert.equal(comandaFechada.rows[0].forma_pagamento, "pix");

const pagamentoComanda = await db.query(
  "select provedor, status, valor, origem, comanda_id from public.deliave_pagamentos where comanda_id = $1",
  [comanda.id],
);
assert.equal(pagamentoComanda.rows.length, 1);
assert.equal(pagamentoComanda.rows[0].provedor, "manual");
assert.equal(pagamentoComanda.rows[0].status, "aprovado");
assert.equal(Number(pagamentoComanda.rows[0].valor), 116.8);
assert.equal(pagamentoComanda.rows[0].origem, "comanda");

const mapaDepois = await as("authenticated", garcomId, async () => {
  const resposta = await db.query("select * from public.deliave_mapa_mesas() where id = $1", [
    mesa2.id,
  ]);
  return resposta.rows[0];
});
assert.equal(mapaDepois.status, "livre");

// Perfis: gerente gerencia cardápio, cozinha não
const gerenteCategoria = await as("authenticated", gerenteId, async () => {
  try {
    await db.exec("insert into public.deliave_categorias (nome) values ('Categoria Gerente')");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.equal(gerenteCategoria, "permitido");
const cozinhaCategoria = await as("authenticated", cozinhaId, async () => {
  try {
    await db.exec("insert into public.deliave_categorias (nome) values ('Categoria Cozinha')");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(cozinhaCategoria, /^negado:/, "cozinha não altera o cardápio");

// ---------------------------------------------------------------------------
// Card?pio real da Deliave (migration 202612170001)
// ---------------------------------------------------------------------------

assert.ok(fs.existsSync("supabase/migrations/202612170001_deliave_cardapio_real.sql"));
await db.exec(fs.readFileSync("supabase/migrations/202612170001_deliave_cardapio_real.sql", "utf8"));

const totalCategoriasReais = await db.query(
  "select count(*)::int as total from public.deliave_categorias",
);
assert.equal(totalCategoriasReais.rows[0].total, 14, "devem existir 14 categorias reais");
const totalProdutosReais = await db.query(
  "select count(*)::int as total from public.deliave_produtos",
);
assert.equal(totalProdutosReais.rows[0].total, 115, "devem existir 115 produtos reais");

const picanhaReal = await db.query(
  `select p.preco, c.nome as categoria, c.permite_ponto_carne
   from public.deliave_produtos p
   join public.deliave_categorias c on c.id = p.categoria_id
   where p.nome = 'Picanha Angus Steak 400g'`,
);
assert.equal(picanhaReal.rows.length, 1);
assert.equal(Number(picanhaReal.rows[0].preco), 129);
assert.equal(picanhaReal.rows[0].categoria, "Steak");
assert.equal(picanhaReal.rows[0].permite_ponto_carne, true);

const tomahawkReal = await db.query(
  "select preco from public.deliave_produtos where nome = 'Tomahawk 1,2kg'",
);
assert.equal(Number(tomahawkReal.rows[0].preco), 259);
const brisketReal = await db.query(
  "select preco from public.deliave_produtos where nome = 'Brisket'",
);
assert.equal(Number(brisketReal.rows[0].preco), 69);
const arrozCaldosoReal = await db.query(
  "select count(*)::int as total from public.deliave_produtos where nome = 'Arroz Caldoso da Chef'",
);
assert.equal(arrozCaldosoReal.rows[0].total, 1);

const produtosSemCategoria = await db.query(
  `select count(*)::int as total
   from public.deliave_produtos p
   left join public.deliave_categorias c on c.id = p.categoria_id
   where c.id is null or p.preco <= 0`,
);
assert.equal(produtosSemCategoria.rows[0].total, 0, "todo produto real deve ter categoria e preco > 0");

// ---------------------------------------------------------------------------
// CRM (migration 202612170002)
// ---------------------------------------------------------------------------

assert.ok(fs.existsSync("supabase/migrations/202612170002_deliave_crm.sql"));
await db.exec(fs.readFileSync("supabase/migrations/202612170002_deliave_crm.sql", "utf8"));

const etapasCrm = await db.query(
  "select id, nome, tipo from public.deliave_crm_etapas order by ordem",
);
assert.equal(etapasCrm.rows.length, 6, "CRM deve iniciar com 6 etapas no funil");
assert.equal(etapasCrm.rows[0].nome, "Novo contato");

const negocioCrm = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    `insert into public.deliave_crm_negocios (titulo, etapa_id, valor, probabilidade)
     values ('Negocio teste CRM', $1, 450, 40) returning id`,
    [etapasCrm.rows[0].id],
  );
  return resposta.rows[0].id;
});
assert.ok(negocioCrm, "admin deve criar negocio no CRM");

const dashGerente = await as("authenticated", gerenteId, async () => {
  const resposta = await db.query("select public.deliave_crm_dashboard() as dados");
  return resposta.rows[0].dados;
});
assert.ok(Number(dashGerente.negocios_abertos) >= 1, "dashboard CRM deve contar negocios abertos");
assert.ok(Number(dashGerente.pipeline_valor) >= 450, "dashboard CRM deve somar pipeline");

const dashGarcom = await as("authenticated", garcomId, async () => {
  try {
    await db.query("select public.deliave_crm_dashboard()");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(dashGarcom, /^negado:/, "garcom nao pode acessar o CRM");

const etapasGarcom = await as("authenticated", garcomId, async () => {
  const resposta = await db.query("select count(*)::int as total from public.deliave_crm_etapas");
  return resposta.rows[0].total;
});
assert.equal(etapasGarcom, 0, "RLS do CRM deve ocultar etapas para garcom");

await as("authenticated", gerenteId, async () => {
  await db.query(
    "insert into public.deliave_crm_atividades (titulo, tipo, negocio_id, data_hora) values ('Ligar para cliente', 'ligacao', $1, now())",
    [negocioCrm],
  );
  await db.query("insert into public.deliave_crm_etiquetas (nome, cor) values ('VIP', '#B18A4A')");
  await db.query(
    "insert into public.deliave_crm_notas (negocio_id, conteudo) values ($1, 'Primeiro contato')",
    [negocioCrm],
  );
});

const totaisCrm = await db.query(
  `select
    (select count(*)::int from public.deliave_crm_atividades) as atividades,
    (select count(*)::int from public.deliave_crm_etiquetas) as etiquetas,
    (select count(*)::int from public.deliave_crm_notas) as notas`,
);
assert.equal(totaisCrm.rows[0].atividades, 1);
assert.equal(totaisCrm.rows[0].etiquetas, 1);
assert.equal(totaisCrm.rows[0].notas, 1);

// ---------------------------------------------------------------------------
// Estoque avan?ado + integra??o CRM (migration 202612180001)
// ---------------------------------------------------------------------------

assert.ok(fs.existsSync("supabase/migrations/202612180001_deliave_estoque_crm_avancado.sql"));
await db.exec(fs.readFileSync("supabase/migrations/202612180001_deliave_estoque_crm_avancado.sql", "utf8"));

const templatesCrm = await db.query("select count(*)::int as total from public.deliave_crm_templates");
assert.equal(templatesCrm.rows[0].total, 4, "CRM deve ter 4 modelos de mensagem iniciais");

const categoriaEstoque = await db.query("select id from public.deliave_categorias order by ordem limit 1");
const produtoEstoqueAv = await db.query(
  `insert into public.deliave_produtos (categoria_id, nome, preco, disponivel, ativo, estoque)
   values ($1, 'Produto Estoque QA', 10, true, true, 5) returning id`,
  [categoriaEstoque.rows[0].id],
);
const produtoEstoqueIdAv = produtoEstoqueAv.rows[0].id;

const pedidoEstoqueAv = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_place_order('Cliente Estoque QA', '(77) 95555-0001', null, 'retirada', null, $1::jsonb, 'pix', null, null, null)",
    [JSON.stringify([{ produto_id: produtoEstoqueIdAv, quantidade: 2 }])],
  );
  return resposta.rows[0];
});
const saldoAposVenda = await db.query("select estoque from public.deliave_produtos where id = $1", [produtoEstoqueIdAv]);
assert.equal(saldoAposVenda.rows[0].estoque, 3, "venda deve baixar estoque do produto");
const movVenda = await db.query(
  "select tipo, delta, saldo_anterior, saldo_novo from public.deliave_estoque_movimentacoes where pedido_id = $1 and produto_id = $2",
  [pedidoEstoqueAv.pedido_id, produtoEstoqueIdAv],
);
assert.equal(movVenda.rows[0].tipo, "venda");
assert.equal(movVenda.rows[0].delta, -2);
assert.equal(movVenda.rows[0].saldo_novo, 3);

const negocioPedido = await db.query(
  "select id from public.deliave_crm_negocios where pedido_id = $1",
  [pedidoEstoqueAv.pedido_id],
);
assert.equal(negocioPedido.rows.length, 1, "primeiro pedido deve gerar neg?cio no CRM");
const tarefaPedido = await db.query(
  "select count(*)::int as total from public.deliave_crm_atividades where negocio_id = $1",
  [negocioPedido.rows[0].id],
);
assert.equal(tarefaPedido.rows[0].total, 1, "neg?cio do pedido deve gerar tarefa de follow-up");

const comboEstoque = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "select public.deliave_admin_salvar_combo($1::jsonb, $2::jsonb) as id",
    [
      JSON.stringify({ nome: "Combo Estoque QA", preco: 18, disponivel: true, ativo: true }),
      JSON.stringify([{ produto_id: produtoEstoqueIdAv, quantidade: 1 }]),
    ],
  );
  return resposta.rows[0].id;
});
const pedidoCombo = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_place_order('Cliente Combo QA', '(77) 95555-0002', null, 'retirada', null, $1::jsonb, 'pix', null, null, null)",
    [JSON.stringify([{ combo_id: comboEstoque, quantidade: 2 }])],
  );
  return resposta.rows[0];
});
const saldoAposCombo = await db.query("select estoque from public.deliave_produtos where id = $1", [produtoEstoqueIdAv]);
assert.equal(saldoAposCombo.rows[0].estoque, 1, "venda de combo deve baixar os componentes");
const movCombo = await db.query(
  "select tipo, delta from public.deliave_estoque_movimentacoes where pedido_id = $1 and tipo = 'venda_combo'",
  [pedidoCombo.pedido_id],
);
assert.equal(movCombo.rows.length, 1);
assert.equal(movCombo.rows[0].delta, -2);

await db.query("update public.deliave_pedidos set status = 'cancelado' where id = $1", [pedidoCombo.pedido_id]);
const saldoRestaurado = await db.query("select estoque from public.deliave_produtos where id = $1", [produtoEstoqueIdAv]);
assert.equal(saldoRestaurado.rows[0].estoque, 3, "cancelamento deve devolver estoque do combo");
const movCancelCombo = await db.query(
  "select tipo, delta from public.deliave_estoque_movimentacoes where pedido_id = $1 and tipo = 'cancelamento_combo'",
  [pedidoCombo.pedido_id],
);
assert.equal(movCancelCombo.rows.length, 1);
assert.equal(movCancelCombo.rows[0].delta, 2);

const ajusteEstoque = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "select public.deliave_ajustar_estoque($1, 10, 'Reposi??o QA') as estoque",
    [produtoEstoqueIdAv],
  );
  return resposta.rows[0].estoque;
});
assert.equal(ajusteEstoque, 10, "admin deve ajustar estoque manualmente");
const movAjuste = await db.query(
  "select tipo, delta, motivo from public.deliave_estoque_movimentacoes where produto_id = $1 and tipo = 'entrada' order by created_at desc limit 1",
  [produtoEstoqueIdAv],
);
assert.equal(movAjuste.rows[0].delta, 7);
assert.equal(movAjuste.rows[0].motivo, "Reposi??o QA");
const movGarcom = await as("authenticated", garcomId, async () => {
  const resposta = await db.query("select count(*)::int as total from public.deliave_estoque_movimentacoes");
  return resposta.rows[0].total;
});
assert.equal(movGarcom, 0, "gar?om n?o acessa movimenta??es de estoque");

const reservaCrm = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_criar_reserva($1::date, '19:00'::time, 2, 'Cliente Reserva CRM', '(77) 95555-0003')",
    [dataReserva],
  );
  return resposta.rows[0];
});
const negocioReserva = await db.query(
  "select id, origem, reserva_id from public.deliave_crm_negocios where reserva_id = $1",
  [reservaCrm.id],
);
assert.equal(negocioReserva.rows.length, 1, "reserva deve gerar neg?cio no CRM");
assert.equal(negocioReserva.rows[0].origem, "reserva");
const tarefaReserva = await db.query(
  "select count(*)::int as total from public.deliave_crm_atividades where negocio_id = $1",
  [negocioReserva.rows[0].id],
);
assert.equal(tarefaReserva.rows[0].total, 1, "reserva deve gerar lembrete/follow-up");

await as("authenticated", adminId, async () => {
  await db.query(
    `insert into public.deliave_crm_metas (ano, mes, meta_valor, meta_negocios)
     values (extract(year from (now() at time zone 'America/Bahia'))::int,
             extract(month from (now() at time zone 'America/Bahia'))::int, 5000, 10)
     on conflict (ano, mes) do update set meta_valor = 5000, meta_negocios = 10`,
  );
});
const dashMeta = await as("authenticated", adminId, async () => {
  const resposta = await db.query("select public.deliave_crm_dashboard() as dados");
  return resposta.rows[0].dados;
});
assert.equal(Number(dashMeta.meta_mes), 5000, "dashboard deve refletir meta do m?s");
assert.ok(Number(dashMeta.forecast_ponderado) >= 0, "dashboard deve calcular forecast ponderado");

// ---------------------------------------------------------------------------
// Experi?ncia 3D imersiva (migration 202612190001)
// ---------------------------------------------------------------------------

assert.ok(fs.existsSync("supabase/migrations/202612190001_deliave_3d_imersivo.sql"));
await db.exec(fs.readFileSync("supabase/migrations/202612190001_deliave_3d_imersivo.sql", "utf8"));
assert.ok(fs.existsSync("supabase/migrations/202612190002_deliave_salao_save_otimizado.sql"));
await db.exec(fs.readFileSync("supabase/migrations/202612190002_deliave_salao_save_otimizado.sql", "utf8"));
assert.ok(fs.existsSync("supabase/migrations/202612190003_deliave_layout_espacado.sql"));
await db.exec(fs.readFileSync("supabase/migrations/202612190003_deliave_layout_espacado.sql", "utf8"));

const setoresIniciais = await db.query(
  "select slug from public.deliave_salao_setores order by ordem",
);
assert.deepEqual(
  setoresIniciais.rows.map((row) => row.slug),
  ["salao-principal", "varanda", "vip"],
  "devem existir os tr?s setores iniciais configur?veis",
);

const colunasMesa3d = await db.query(`
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'deliave_mesas'
`);
const nomesColunasMesa3d = colunasMesa3d.rows.map((row) => row.column_name);
for (const coluna of [
  "formato",
  "capacidade_min",
  "largura",
  "profundidade",
  "altura",
  "rotacao",
  "observacoes",
  "setor_id",
  "versao",
]) {
  assert.ok(nomesColunasMesa3d.includes(coluna), `mesas deve ter a coluna ${coluna}`);
}

const colunasProduto3d = await db.query(`
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'deliave_produtos'
`);
const nomesColunasProduto3d = colunasProduto3d.rows.map((row) => row.column_name);
for (const coluna of [
  "modelo_3d_glb_url",
  "modelo_3d_usdz_url",
  "largura_real_cm",
  "altura_real_cm",
  "profundidade_real_cm",
  "escala_3d",
  "hotspots_json",
  "modelo_3d_ativo",
]) {
  assert.ok(nomesColunasProduto3d.includes(coluna), `produtos deve ter a coluna ${coluna}`);
}

// O mapa n?o deve expor nada antes de ser publicado pela gest?o.
const salaoOculto = await as("anon", null, async () => {
  const resposta = await db.query("select public.deliave_salao_publico(null, null, null) as dados");
  return resposta.rows[0].dados;
});
assert.equal(salaoOculto.publicado, false);
assert.equal(salaoOculto.mesas.length, 0, "mapa n?o publicado n?o exp?e mesas");
assert.equal(salaoOculto.setores.length, 0);

// RLS: visitante/cliente n?o leem tabelas-base do sal?o; gar?om l?; quem edita ? a gest?o.
assert.match(String(await contar("deliave_salao_setores", "anon", null)), /^negado:/);
assert.match(String(await contar("deliave_salao_elementos", "anon", null)), /^negado:/);
assert.equal(await contar("deliave_salao_setores", "authenticated", garcomId), 3);
assert.equal(await contar("deliave_salao_setores", "authenticated", clientId), 0);

const garcomInsereElemento = await as("authenticated", garcomId, async () => {
  try {
    await db.exec(
      "insert into public.deliave_salao_elementos (tipo, nome) values ('planta', 'Planta proibida')",
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(garcomInsereElemento, /^negado:/, "gar?om n?o edita a planta do sal?o");

const setorQaId = "a1111111-1111-4111-8111-111111111111";
const mesaQaId = "a2222222-2222-4222-8222-222222222222";
const mesaBloqueadaQaId = "a3333333-3333-4333-8333-333333333333";
const elementoQaId = "a4444444-4444-4444-8444-444444444444";

const snapshotSalvo = await as("authenticated", adminId, async () => {
  const resposta = await db.query("select public.deliave_admin_salvar_salao($1::jsonb) as dados", [
    JSON.stringify({
      config: { mapa_3d_ativo: true, mapa_3d_layout_demonstrativo: true },
      setores: [
        {
          id: setorQaId,
          nome: "Setor QA 3D",
          slug: "setor-qa-3d",
          cor: "#B18A4A",
          descricao: "Setor de teste",
          ordem: 9,
          ativo: true,
        },
      ],
      mesas: [
        {
          id: mesaQaId,
          nome: "Mesa QA 3D",
          capacidade: 4,
          capacidade_min: 2,
          setor_id: setorQaId,
          formato: "redonda",
          posicao_x: 2.5,
          posicao_y: 3.5,
          rotacao: 45,
          largura: 1.2,
          profundidade: 1.2,
          altura: 0.76,
          ativa: true,
          bloqueada: false,
          observacoes: "Mesa de QA",
        },
        {
          id: mesaBloqueadaQaId,
          nome: "Mesa Bloqueada QA",
          capacidade: 4,
          capacidade_min: 1,
          setor_id: setorQaId,
          formato: "quadrada",
          posicao_x: 5.5,
          posicao_y: 3.5,
          rotacao: 0,
          largura: 1,
          profundidade: 1,
          altura: 0.76,
          ativa: true,
          bloqueada: true,
          motivo_bloqueio: "Manuten??o de QA",
        },
      ],
      elementos: [
        {
          id: elementoQaId,
          tipo: "planta",
          nome: "Planta QA",
          setor_id: setorQaId,
          posicao_x: 1,
          posicao_y: 1,
          rotacao: 0,
          largura: 0.6,
          profundidade: 0.6,
          altura: 1.6,
          ativo: true,
        },
      ],
    }),
  ]);
  return resposta.rows[0].dados;
});

const mesaQaSalva = snapshotSalvo.mesas.find((mesa) => mesa.id === mesaQaId);
assert.ok(mesaQaSalva, "gest?o deve criar mesa pelo salvamento at?mico");
assert.equal(mesaQaSalva.versao, 1);
assert.equal(mesaQaSalva.formato, "redonda");
assert.equal(Number(mesaQaSalva.rotacao), 45);
assert.equal(mesaQaSalva.area, "Setor QA 3D");
assert.ok(snapshotSalvo.elementos.some((elemento) => elemento.id === elementoQaId));
assert.equal(snapshotSalvo.config.mapa_3d_ativo, true);

const snapshotAtualizado = await as("authenticated", adminId, async () => {
  const resposta = await db.query("select public.deliave_admin_salvar_salao($1::jsonb) as dados", [
    JSON.stringify({
      mesas: [
        {
          id: mesaQaId,
          versao: 1,
          nome: "Mesa QA 3D",
          capacidade: 4,
          capacidade_min: 2,
          setor_id: setorQaId,
          formato: "redonda",
          posicao_x: 3.25,
          posicao_y: 4.75,
          rotacao: 135,
          largura: 1.2,
          profundidade: 1.2,
          altura: 0.76,
          ativa: true,
        },
      ],
    }),
  ]);
  return resposta.rows[0].dados;
});
const mesaQaAtualizada = snapshotAtualizado.mesas.find((mesa) => mesa.id === mesaQaId);
assert.equal(mesaQaAtualizada.versao, 2);
assert.equal(Number(mesaQaAtualizada.rotacao), 135);
assert.equal(Number(mesaQaAtualizada.posicao_x), 3.25);
const mesaBloqueadaSemMudanca = snapshotAtualizado.mesas.find(
  (mesa) => mesa.id === mesaBloqueadaQaId,
);
assert.equal(
  mesaBloqueadaSemMudanca.versao,
  1,
  "linhas nao alteradas nao devem incrementar versao",
);

const conflitoVersao = await as("authenticated", adminId, async () => {
  try {
    await db.query("select public.deliave_admin_salvar_salao($1::jsonb)", [
      JSON.stringify({
        mesas: [
          {
            id: mesaQaId,
            versao: 1,
            nome: "Mesa QA 3D",
            capacidade: 4,
            capacidade_min: 2,
            formato: "redonda",
            posicao_x: 9,
            posicao_y: 9,
          },
        ],
      }),
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}:${erro.message}`;
  }
});
assert.match(conflitoVersao, /^negado:40001:/, "vers?o antiga deve gerar conflito de atualiza??o");

const posicaoInvalida = await as("authenticated", adminId, async () => {
  try {
    await db.query("select public.deliave_admin_salvar_salao($1::jsonb)", [
      JSON.stringify({
        mesas: [
          {
            id: mesaQaId,
            versao: 2,
            nome: "Mesa QA 3D",
            capacidade: 4,
            capacidade_min: 2,
            formato: "redonda",
            posicao_x: 999,
            posicao_y: 0,
          },
        ],
      }),
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(posicaoInvalida, /^negado:.*limites/i, "coordenadas devem ser validadas no servidor");

const garcomSalvaSalao = await as("authenticated", garcomId, async () => {
  try {
    await db.query("select public.deliave_admin_salvar_salao('{}'::jsonb)");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(garcomSalvaSalao, /^negado:/, "gar?om n?o salva o sal?o");

const salaoSemHora = await as("anon", null, async () => {
  const resposta = await db.query("select public.deliave_salao_publico(null, null, null) as dados");
  return resposta.rows[0].dados;
});
assert.equal(salaoSemHora.publicado, true);
const mesaPublicaQa = salaoSemHora.mesas.find((mesa) => mesa.id === mesaQaId);
assert.ok(mesaPublicaQa);
assert.equal(mesaPublicaQa.status, "disponivel");
assert.equal(mesaPublicaQa.capacidade, 4);
assert.ok(!("cliente_nome" in mesaPublicaQa), "RPC publica nao expoe dados de clientes");
assert.ok(!("motivo_bloqueio" in mesaPublicaQa), "RPC publica nao expoe dados internos");
assert.ok(!("observacoes" in mesaPublicaQa), "RPC publica nao expoe observacoes internas");

const salaoComHora = await as("anon", null, async () => {
  const resposta = await db.query(
    "select public.deliave_salao_publico($1::date, '21:00'::time, 4) as dados",
    [dataReserva],
  );
  return resposta.rows[0].dados;
});
const mesaQaSlot = salaoComHora.mesas.find((mesa) => mesa.id === mesaQaId);
const mesaBloqueadaSlot = salaoComHora.mesas.find((mesa) => mesa.id === mesaBloqueadaQaId);
const mesaPequenaSlot = salaoComHora.mesas.find((mesa) => mesa.id === mesa2.id);
assert.equal(mesaQaSlot.status, "disponivel");
assert.equal(mesaBloqueadaSlot.status, "bloqueada");
assert.equal(mesaPequenaSlot.status, "capacidade_incompativel");
assert.equal(mesaPequenaSlot.motivo, "capacidade_excedida");

const reservaMesaQa = await as("anon", null, async () => {
  const resposta = await db.query(
    "select * from public.deliave_criar_reserva_mesa($1::date, '21:00'::time, $2, 4, 'Cliente Mesa 3D', '(77) 94444-0001', null, 'Mesa escolhida no mapa')",
    [dataReserva, mesaQaId],
  );
  return resposta.rows[0];
});
assert.equal(reservaMesaQa.status, "confirmada");
assert.equal(reservaMesaQa.mesa_nome, "Mesa QA 3D");
assert.equal(reservaMesaQa.duracao_min, 90);

const reservaMesmaMesa = await as("anon", null, async () => {
  try {
    await db.query(
      "select * from public.deliave_criar_reserva_mesa($1::date, '21:00'::time, $2, 4, 'Cliente Concorrente', '(77) 94444-0002')",
      [dataReserva, mesaQaId],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(
  reservaMesmaMesa,
  /^negado:.*reservada/i,
  "segunda reserva simult?nea na mesma mesa deve ser recusada no servidor",
);

const reservaCapacidade = await as("anon", null, async () => {
  try {
    await db.query(
      "select * from public.deliave_criar_reserva_mesa($1::date, '21:00'::time, $2, 4, 'Cliente Capacidade', '(77) 94444-0003')",
      [dataReserva, mesa2.id],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(reservaCapacidade, /^negado:.*comporta/i, "capacidade deve ser validada no servidor");

const reservaBloqueadaQa = await as("anon", null, async () => {
  try {
    await db.query(
      "select * from public.deliave_criar_reserva_mesa($1::date, '21:00'::time, $2, 2, 'Cliente Bloqueado', '(77) 94444-0004')",
      [dataReserva, mesaBloqueadaQaId],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(reservaBloqueadaQa, /^negado:.*bloqueada/i, "mesa bloqueada deve recusar reserva");

const salaoAposReserva = await as("anon", null, async () => {
  const resposta = await db.query(
    "select public.deliave_salao_publico($1::date, '21:00'::time, 4) as dados",
    [dataReserva],
  );
  return resposta.rows[0].dados;
});
assert.equal(
  salaoAposReserva.mesas.find((mesa) => mesa.id === mesaQaId).status,
  "indisponivel",
  "mapa p?blico deve recalcular a disponibilidade ap?s a reserva",
);

const excluirMesaComHistorico = await as("authenticated", adminId, async () => {
  try {
    await db.query("select public.deliave_admin_salvar_salao($1::jsonb)", [
      JSON.stringify({ remover_mesas: [mesaQaId] }),
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(
  excluirMesaComHistorico,
  /^negado:.*n.o pode ser exclu/i,
  "mesa com reservas/comandas nao pode ser excluida",
);

const removerElementoQa = await as("authenticated", adminId, async () => {
  const resposta = await db.query("select public.deliave_admin_salvar_salao($1::jsonb) as dados", [
    JSON.stringify({ remover_elementos: [elementoQaId], remover_mesas: [mesaBloqueadaQaId] }),
  ]);
  return resposta.rows[0].dados;
});
assert.ok(!removerElementoQa.elementos.some((elemento) => elemento.id === elementoQaId));
assert.ok(!removerElementoQa.mesas.some((mesa) => mesa.id === mesaBloqueadaQaId));

// ---------------------------------------------------------------------------
// Cardápio 3D e AR: CRUD administrativo, constraints, RLS e Storage
// ---------------------------------------------------------------------------
const produto3dQaId = "a5555555-5555-4555-8555-555555555555";
const glbQa = "https://exemplo.supabase.co/storage/v1/object/public/deliave-modelos-3d/produtos/qa.glb";
const usdzQa = "https://exemplo.supabase.co/storage/v1/object/public/deliave-modelos-3d/produtos/qa.usdz";
const hotspotsQa = JSON.stringify([
  { id: "h1", titulo: "Queijo", descricao: "Derretido", posicao: "0 0.1 0", normal: null },
]);

const produto3dCriado = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    `insert into public.deliave_produtos (
      id, categoria_id, nome, preco, ativo, disponivel,
      modelo_3d_glb_url, modelo_3d_usdz_url,
      largura_real_cm, altura_real_cm, profundidade_real_cm,
      escala_3d, hotspots_json, modelo_3d_ativo
    )
    select $1, id, 'Produto QA 3D', 19.90, true, true,
      $2, $3, 12, 6, 12, 1, $4::jsonb, true
    from public.deliave_categorias
    order by ordem
    limit 1
    returning *`,
    [produto3dQaId, glbQa, usdzQa, hotspotsQa],
  );
  return resposta.rows[0];
});
assert.equal(produto3dCriado.modelo_3d_glb_url, glbQa);
assert.equal(produto3dCriado.modelo_3d_usdz_url, usdzQa);
assert.equal(Number(produto3dCriado.largura_real_cm), 12);
assert.equal(Number(produto3dCriado.altura_real_cm), 6);
assert.equal(Number(produto3dCriado.profundidade_real_cm), 12);
assert.equal(Number(produto3dCriado.escala_3d), 1);
assert.equal(produto3dCriado.modelo_3d_ativo, true);
assert.equal(produto3dCriado.hotspots_json.length, 1);
assert.equal(produto3dCriado.hotspots_json[0].titulo, "Queijo");

const produto3dPublico = await as("anon", null, async () => {
  const resposta = await db.query(
    "select nome, modelo_3d_glb_url, largura_real_cm, modelo_3d_ativo from public.deliave_produtos where id = $1",
    [produto3dQaId],
  );
  return resposta.rows[0] ?? null;
});
assert.equal(produto3dPublico?.nome, "Produto QA 3D");
assert.equal(produto3dPublico?.modelo_3d_glb_url, glbQa);
assert.equal(Number(produto3dPublico?.largura_real_cm), 12);
assert.equal(produto3dPublico?.modelo_3d_ativo, true);

const produto3dAtualizado = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    `update public.deliave_produtos
     set largura_real_cm = $2,
         altura_real_cm = $3,
         profundidade_real_cm = $4,
         escala_3d = $5,
         modelo_3d_glb_url = $6,
         modelo_3d_usdz_url = null,
         modelo_3d_ativo = false
     where id = $1
     returning *`,
    [produto3dQaId, 26, 4, 26, 1.25, "https://exemplo.supabase.co/storage/v1/object/public/deliave-modelos-3d/produtos/qa-v2.glb"],
  );
  return resposta.rows[0];
});
assert.equal(Number(produto3dAtualizado.largura_real_cm), 26);
assert.equal(Number(produto3dAtualizado.altura_real_cm), 4);
assert.equal(Number(produto3dAtualizado.profundidade_real_cm), 26);
assert.equal(Number(produto3dAtualizado.escala_3d), 1.25);
assert.equal(produto3dAtualizado.modelo_3d_usdz_url, null);
assert.equal(produto3dAtualizado.modelo_3d_ativo, false);

const produto3dSemModelo = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    `update public.deliave_produtos
     set modelo_3d_glb_url = null, modelo_3d_usdz_url = null, modelo_3d_ativo = false
     where id = $1
     returning *`,
    [produto3dQaId],
  );
  return resposta.rows[0];
});
assert.equal(produto3dSemModelo.modelo_3d_glb_url, null);
assert.equal(produto3dSemModelo.modelo_3d_ativo, false);

const ativar3dSemModelo = await as("authenticated", adminId, async () => {
  try {
    await db.query("update public.deliave_produtos set modelo_3d_ativo = true where id = $1", [
      produto3dQaId,
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(ativar3dSemModelo, /^negado:23514/, "constraint impede ativar 3D sem arquivo");

const dimensaoInvalida = await as("authenticated", adminId, async () => {
  try {
    await db.query("update public.deliave_produtos set largura_real_cm = 0 where id = $1", [
      produto3dQaId,
    ]);
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(dimensaoInvalida, /^negado:23514/, "constraint valida dimensões reais > 0");

const hotspotsInvalidos = await as("authenticated", adminId, async () => {
  try {
    await db.query(
      "update public.deliave_produtos set hotspots_json = '{\"a\":1}'::jsonb where id = $1",
      [produto3dQaId],
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(hotspotsInvalidos, /^negado:23514/, "constraint exige hotspots em array");

const garcomAltera3d = await as("authenticated", garcomId, async () => {
  const resposta = await db.query(
    "update public.deliave_produtos set largura_real_cm = 99 where id = $1 returning id",
    [produto3dQaId],
  );
  return resposta.rows.length;
});
assert.equal(garcomAltera3d, 0, "garçom não altera produto pela RLS");

const garcomInsere3d = await as("authenticated", garcomId, async () => {
  try {
    await db.query(
      `insert into public.deliave_produtos (categoria_id, nome, preco)
       select id, 'Produto QA Garçom', 10 from public.deliave_categorias limit 1`,
    );
    return "permitido";
  } catch (erro) {
    return `negado:${erro.code}`;
  }
});
assert.match(garcomInsere3d, /^negado:/, "garçom não cria produto");

async function uploadModelo(role, sub, nome) {
  return as(role, sub, async () => {
    try {
      await db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [
        "deliave-modelos-3d",
        nome,
      ]);
      return "permitido";
    } catch (erro) {
      return `negado:${erro.code}`;
    }
  });
}
assert.equal(await uploadModelo("authenticated", adminId, "produtos/qa.glb"), "permitido");
assert.equal(await uploadModelo("authenticated", adminId, "produtos/qa.usdz"), "permitido");
assert.match(await uploadModelo("authenticated", adminId, "produtos/qa.txt"), /^negado:/);
assert.match(await uploadModelo("authenticated", adminId, "fora/qa.glb"), /^negado:/);
assert.match(await uploadModelo("authenticated", garcomId, "produtos/qa2.glb"), /^negado:/);
assert.match(await uploadModelo("anon", null, "produtos/qa3.glb"), /^negado:/);

const produto3dExcluido = await as("authenticated", adminId, async () => {
  const resposta = await db.query(
    "delete from public.deliave_produtos where id = $1 returning id",
    [produto3dQaId],
  );
  return resposta.rows.length;
});
assert.equal(produto3dExcluido, 1, "administrador remove o produto de QA");

// Gerador de layout inicial em um banco limpo: n?o cria reservas nem altera turnos.
const fresh = new PGlite();
await fresh.exec(stubs);
for (const arquivo of [
  "supabase/migrations/202611170001_deliave.sql",
  "supabase/migrations/202611170002_deliave_endereco_mapa.sql",
  "supabase/migrations/202611170003_deliave_tipografia_cinema.sql",
  "supabase/migrations/202611170004_deliave_combos_configuraveis.sql",
  "supabase/migrations/202611180001_deliave_pagamentos_impressao.sql",
  "supabase/migrations/202611190001_deliave_infinitepay.sql",
  "supabase/migrations/202611220001_deliave_protege_pagamento_online.sql",
  "supabase/migrations/202612030001_deliave_crud_admin.sql",
  "supabase/migrations/202612160001_deliave_experiencia.sql",
  "supabase/migrations/202612170001_deliave_cardapio_real.sql",
  "supabase/migrations/202612170002_deliave_crm.sql",
  "supabase/migrations/202612180001_deliave_estoque_crm_avancado.sql",
  "supabase/migrations/202612190001_deliave_3d_imersivo.sql",
  "supabase/migrations/202612190002_deliave_salao_save_otimizado.sql",
  "supabase/migrations/202612190003_deliave_layout_espacado.sql",
]) {
  await fresh.exec(fs.readFileSync(arquivo, "utf8"));
}
await fresh.exec(`
  insert into auth.users (id, email, raw_user_meta_data)
  values ('${adminId}', 'admin@deliave.example', '{"full_name":"Admin"}'::jsonb);
  select public.deliave_promover_admin('admin@deliave.example');
`);
async function asFresh(role, sub, fn) {
  await fresh.exec("reset role");
  await fresh.exec(`set role ${role}`);
  await fresh.exec(`set request.jwt.claim.role = '${role}'`);
  await fresh.exec(`set request.jwt.claim.sub = ${sub ? `'${sub}'` : "''"}`);
  try {
    return await fn();
  } finally {
    await fresh.exec("reset role");
    await fresh.exec("reset request.jwt.claim.role");
    await fresh.exec("reset request.jwt.claim.sub");
  }
}
const turnosAntes = Number(
  (await fresh.query("select count(*)::int as total from public.deliave_turnos_reserva")).rows[0].total,
);
const layoutInicial = await asFresh("authenticated", adminId, async () => {
  const resposta = await fresh.query("select public.deliave_admin_gerar_layout_inicial() as dados");
  return resposta.rows[0].dados;
});
assert.ok(layoutInicial.setores.length >= 3, "layout inicial deve ter os setores configur?veis");
assert.equal(layoutInicial.mesas.length, 11, "layout inicial deve criar mesas demonstrativas");
assert.ok(layoutInicial.elementos.length >= 30, "layout inicial deve criar estrutura e decora??o");
assert.ok(
  layoutInicial.mesas.some((mesa) => mesa.formato === "redonda") &&
    layoutInicial.mesas.some((mesa) => mesa.formato === "quadrada") &&
    layoutInicial.mesas.some((mesa) => mesa.formato === "retangular") &&
    layoutInicial.mesas.some((mesa) => mesa.formato === "bistro") &&
    layoutInicial.mesas.some((mesa) => mesa.formato === "vip"),
  "layout inicial deve contemplar todos os formatos de mesa",
);
assert.equal(layoutInicial.config.mapa_3d_layout_demonstrativo, true);
assert.equal(layoutInicial.config.mapa_3d_ativo, false, "layout inicial n?o deve publicar sozinho");
assert.equal(
  Number((await fresh.query("select count(*)::int as total from public.deliave_reservas")).rows[0].total),
  0,
  "layout inicial n?o cria reservas fict?cias",
);
assert.equal(
  Number((await fresh.query("select count(*)::int as total from public.deliave_turnos_reserva")).rows[0].total),
  turnosAntes,
  "layout inicial n?o altera turnos existentes",
);
const gerarNovamente = await asFresh("authenticated", adminId, async () => {
  try {
    await fresh.query("select public.deliave_admin_gerar_layout_inicial()");
    return "permitido";
  } catch (erro) {
    return `negado:${erro.message}`;
  }
});
assert.match(gerarNovamente, /^negado:/, "gerador n?o sobrescreve mesas existentes");
const layoutPublicoInicial = await asFresh("anon", null, async () => {
  const resposta = await fresh.query("select public.deliave_salao_publico(null, null, null) as dados");
  return resposta.rows[0].dados;
});
assert.equal(layoutPublicoInicial.publicado, false, "mapa gerado permanece oculto at? publica??o");
await fresh.close();

await db.close();
console.log(
  "Validação SQL concluída: schema, pedidos, cupom, histórico, pagamentos, transição, impressão, reservas, mesas, comandas, cozinha, RLS, card?pio real, CRM, estoque avan?ado e integra??es aprovados.",
);
