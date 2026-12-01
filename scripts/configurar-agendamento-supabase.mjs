/**
 * Agendamento da atualização da base dentro do próprio banco (Supabase), no lugar do agendador do GitHub, que atrasa
 * e às vezes nem dispara os horários (visto em 01/12/2026: 09:00 e 12:00 não rodaram; o tick de 5 em 5 min rodou
 * 3 vezes em 24 h).
 *
 * Como funciona: pg_cron dispara nos horários; a função groner_painel.painel_disparar(caminho) lê a chave de
 * sincronização do Vault (cofre de segredos do Supabase) e chama a rota do painel com pg_net (HTTP assíncrono):
 *   POST <PAINEL_URL>/api/sync/groner/<caminho>   cabeçalho X-Groner-Sync-Token
 *
 * Horários (UTC; Brasília = UTC-3): os mesmos do sync-base — 06:00, 09:00, 12:00, 15:00 e 19:00 em Brasília.
 *   hh:00  projetos/tick       (cards que mudaram + um pouco da Pieta)
 *   hh:02  completa/vendas     (lista de vendas + detalhe das novas)
 *   hh:04  projetos/tick       (segunda passada: termina o que ficou pendente pelo limite de 60 s)
 * Se mudar os horários, mude também src/lib/proximaAtualizacao.ts (HORAS_ATUALIZACAO) e o sync-base.yml.
 *
 * Uso (a conexão e a chave vêm do ambiente e nunca são impressas):
 *   node --env-file=.env scripts/configurar-agendamento-supabase.mjs --conferir   só leitura: extensões, tarefas, últimas chamadas
 *   node --env-file=.env scripts/configurar-agendamento-supabase.mjs              aplica (idempotente)
 *   node --env-file=.env scripts/configurar-agendamento-supabase.mjs --remover    apaga as tarefas painel-*
 * Variáveis: SUPABASE_DB_URL, GRONER_SYNC_TOKEN, DB_SCHEMA (padrão groner_painel), PAINEL_URL (padrão produção).
 */
import fs from 'node:fs'
import pg from 'pg'

const url = String(process.env.SUPABASE_DB_URL || '').trim()
const schema = String(process.env.DB_SCHEMA || 'groner_painel').trim()
const painel = String(process.env.PAINEL_URL || 'https://groner-crm-dashboard-ten.vercel.app').replace(/\/+$/, '')
const modo = process.argv.includes('--conferir') ? 'conferir' : process.argv.includes('--remover') ? 'remover' : 'aplicar'
if (!url) { console.error('Defina SUPABASE_DB_URL.'); process.exit(1) }
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) { console.error('DB_SCHEMA inválido.'); process.exit(1) }

const HORAS_UTC = '9,12,15,18,22'
export const TAREFAS = [
  { nome: 'painel-base-tick', quando: `0 ${HORAS_UTC} * * *`, caminho: 'projetos/tick' },
  { nome: 'painel-base-vendas', quando: `2 ${HORAS_UTC} * * *`, caminho: 'completa/vendas' },
  { nome: 'painel-base-tick-2', quando: `4 ${HORAS_UTC} * * *`, caminho: 'projetos/tick' },
]
const SEGREDO = 'groner_sync_token'

function certificadoCa() {
  if (process.env.DB_CA_CERT) return String(process.env.DB_CA_CERT).replace(/\\n/g, '\n')
  try { return fs.readFileSync(new URL('../server/data/db-ca.pem', import.meta.url), 'utf8') } catch { return undefined }
}
const limpa = new URL(url)
limpa.searchParams.delete('sslmode')
const cliente = new pg.Client({ connectionString: limpa.toString(), ssl: { rejectUnauthorized: true, ca: certificadoCa() }, connectionTimeoutMillis: 15000 })
const censura = (t) => String(t).replaceAll(url, '[conexão]').replace(/:\/\/[^@\s]*@/g, '://[credenciais]@').replaceAll(process.env.GRONER_SYNC_TOKEN || '\u0000', '[chave]')
const q = async (sql, params) => (await cliente.query(sql, params)).rows

async function conferir() {
  const ext = await q("select name, default_version, installed_version from pg_available_extensions where name in ('pg_cron','pg_net','supabase_vault') order by 1")
  console.log('Extensões:')
  for (const e of ext) console.log(`  ${e.name.padEnd(15)} ${e.installed_version ? 'instalada ' + e.installed_version : 'disponível (não instalada) ' + e.default_version}`)
  if (!ext.find((e) => e.name === 'pg_cron')?.installed_version) return
  const tarefas = await q("select jobid, jobname, schedule, active from cron.job where jobname like 'painel-%' order by jobname")
  console.log(`Tarefas painel-*: ${tarefas.length ? '' : 'nenhuma'}`)
  for (const t of tarefas) console.log(`  ${t.jobname.padEnd(20)} ${t.schedule.padEnd(18)} ${t.active ? 'ativa' : 'INATIVA'}`)
  if (tarefas.length) {
    const exec = await q(`select j.jobname, d.status, d.start_time, left(coalesce(d.return_message,''), 120) as msg
      from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname like 'painel-%' order by d.start_time desc limit 6`)
    console.log('Últimas execuções:')
    for (const e of exec) console.log(`  ${e.start_time?.toISOString?.() ?? e.start_time} ${e.jobname.padEnd(20)} ${e.status} ${e.msg}`)
  }
  if (ext.find((e) => e.name === 'pg_net')?.installed_version) {
    const resp = await q("select id, status_code, timed_out, left(coalesce(error_msg, content::text, ''), 140) as corpo, created from net._http_response order by created desc limit 6").catch(() => [])
    console.log('Últimas respostas HTTP (pg_net):')
    for (const r of resp) console.log(`  ${r.created?.toISOString?.() ?? r.created} HTTP ${r.status_code ?? '-'}${r.timed_out ? ' (tempo esgotado)' : ''} ${censura(r.corpo)}`)
  }
  const segredo = ext.find((e) => e.name === 'supabase_vault')?.installed_version
    ? await q('select count(*)::int as n from vault.secrets where name = $1', [SEGREDO]) : [{ n: 0 }]
  console.log(`Chave no Vault (${SEGREDO}): ${segredo[0].n ? 'presente' : 'ausente'}`)
}

async function aplicar() {
  const token = String(process.env.GRONER_SYNC_TOKEN || '').trim()
  if (!token) throw new Error('Defina GRONER_SYNC_TOKEN (a mesma chave da Vercel).')
  await q('create extension if not exists pg_cron')
  await q('create extension if not exists pg_net')
  await q('create extension if not exists supabase_vault')

  // Chave no Vault (criptografada); atualiza se já existir. Vai como parâmetro: não aparece em log de SQL.
  const [existente] = await q('select id from vault.secrets where name = $1', [SEGREDO])
  if (existente) await q('select vault.update_secret($1, $2)', [existente.id, token])
  else await q("select vault.create_secret($1, $2, 'Chave das rotas /api/sync/groner do painel (agendamento pg_cron)')", [token, SEGREDO])

  // Função que chama o painel. security definer: lê o Vault com os direitos do dono; ninguém além dele a executa.
  await q(`create or replace function "${schema}".painel_disparar(caminho text)
    returns bigint
    language plpgsql
    security definer
    set search_path = ''
    as $f$
    declare
      v_chave text;
    begin
      if caminho !~ '^[a-z]+(/[a-z]+)?$' then
        raise exception 'caminho inválido: %', caminho;
      end if;
      select decrypted_secret into v_chave from vault.decrypted_secrets where name = '${SEGREDO}' limit 1;
      if v_chave is null then
        raise exception 'chave ${SEGREDO} ausente no Vault';
      end if;
      return net.http_post(
        url := '${painel}/api/sync/groner/' || caminho,
        body := '{}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'X-Groner-Sync-Token', v_chave),
        timeout_milliseconds := 90000
      );
    end
    $f$`)
  await q(`revoke all on function "${schema}".painel_disparar(text) from public`)
  for (const papel of ['anon', 'authenticated', 'service_role']) {
    await q(`revoke all on function "${schema}".painel_disparar(text) from ${papel}`).catch(() => {})
  }

  // Tarefas (cron.schedule com o mesmo nome atualiza a existente).
  for (const t of TAREFAS) {
    await q('select cron.schedule($1, $2, $3)', [t.nome, t.quando, `select "${schema}".painel_disparar('${t.caminho}')`])
  }
  console.log(`Agendamento aplicado: ${TAREFAS.map((t) => `${t.nome} (${t.quando})`).join(', ')}. Painel: ${painel}`)
}

async function remover() {
  const tarefas = await q("select jobname from cron.job where jobname like 'painel-%'")
  for (const t of tarefas) await q('select cron.unschedule($1)', [t.jobname])
  console.log(`Tarefas removidas: ${tarefas.map((t) => t.jobname).join(', ') || 'nenhuma'}`)
}

let saida = 0
try {
  await cliente.connect()
  if (modo === 'aplicar') await aplicar()
  if (modo === 'remover') await remover()
  await conferir()
} catch (err) {
  console.error(`Falha${err?.code ? ` (${err.code})` : ''}: ${censura(err?.message ?? err)}`)
  saida = 1
} finally {
  await cliente.end().catch(() => {})
}
process.exit(saida)
