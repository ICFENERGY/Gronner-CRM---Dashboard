/**
 * Base do painel a partir dos arquivos do Power BI: Deals, Proposals, Sales e Tasks que a equipe exporta do Groner
 * (Relatórios > Negócios/Propostas/Vendas/Tarefas) e salva na pasta 16. POWER BI do OneDrive.
 *
 * O importador (scripts/importar-powerbi.mjs, no computador com o OneDrive) lê os arquivos e grava aqui, na tabela
 * única, como entidades pbi_deals, pbi_proposals, pbi_sales e pbi_tasks (tipo 'registro', chave = Código) e o
 * estado de cada uma (tipo 'estado', chave 'status': arquivo, data do arquivo, linhas, colunas, quando importou).
 *
 * Dados pessoais NÃO entram: as colunas de contato (e-mail, celular, documento, nascimento, renda, patrimônio,
 * WhatsApp, endereço, senha) são descartadas na leitura (COLUNA_PESSOAL).
 */
import { unzipSync, strFromU8 } from 'fflate'
import { jsonb, TABELA_SQL } from './pgSql.js'

export const ARQUIVOS_POWERBI = {
  deals: { arquivo: 'Deals.xlsx', entidade: 'pbi_deals', chave: 'Código' },
  proposals: { arquivo: 'Proposals.xlsx', entidade: 'pbi_proposals', chave: 'Código' },
  sales: { arquivo: 'Sales.xlsx', entidade: 'pbi_sales', chave: 'Código' },
  tasks: { arquivo: 'Tasks.xlsx', entidade: 'pbi_tasks', chave: 'Código' },
}

/** Colunas com dado pessoal: ficam fora do painel. */
export const COLUNA_PESSOAL = /e-?mail|celular|nascimento|documento|renda mensal|patrim[oô]nio|whatsapp|senha|logradouro|^n[uú]mero$|neg[oó]cio n[uú]mero|complemento|(^|\s)cep$|^cpf|profiss[aã]o|^banco \d/i

/** Coluna de data (o Excel guarda data como número de série). */
const COLUNA_DATA = /^data|previs[aã]o de fechamento|data de/i

const DIA_EXCEL_MS = 86400000
const EPOCA_EXCEL = Date.UTC(1899, 11, 30)

/** Número de série do Excel -> "AAAA-MM-DDTHH:MM:SS" (hora de parede, sem fuso). */
export function dataDoExcel(serie) {
  const n = Number(serie)
  if (!Number.isFinite(n) || n <= 0) return null
  const d = new Date(EPOCA_EXCEL + Math.round(n * DIA_EXCEL_MS / 1000) * 1000)
  if (d.getUTCFullYear() < 1950) return null
  return d.toISOString().slice(0, 19)
}

function textoXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')
}

function colunaDaRef(ref) {
  let n = 0
  for (const ch of /^[A-Z]+/.exec(ref)[0]) n = n * 26 + ch.charCodeAt(0) - 64
  return n - 1
}

/**
 * Lê a primeira aba de um .xlsx: { aba, colunas, linhas } (cada linha = objeto coluna -> valor).
 * Números viram number; datas (pelo nome da coluna), "AAAA-MM-DDTHH:MM:SS"; texto, string; vazio fica de fora.
 * Colunas pessoais são descartadas aqui mesmo.
 */
export function lerXlsx(buffer) {
  const z = unzipSync(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer))
  const ler = (nome) => (z[nome] ? strFromU8(z[nome]) : '')
  const wb = ler('xl/workbook.xml')
  const aba = textoXml(/<sheet\b[^>]*\bname="([^"]*)"/.exec(wb)?.[1] ?? '')
  const comum = []
  for (const si of ler('xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>/g) ?? []) {
    comum.push(textoXml((si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) ?? []).map((t) => t.replace(/<[^>]+>/g, '')).join('')))
  }
  const nomePlanilha = Object.keys(z).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10))[0]
  const xml = ler(nomePlanilha)
  const brutas = []
  for (const row of xml.match(/<row\b[\s\S]*?<\/row>/g) ?? []) {
    const cel = {}
    for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c)?.[1]
      if (!ref) continue
      const t = /\bt="([^"]+)"/.exec(c)?.[1]
      let v
      if (t === 'inlineStr') v = textoXml((c.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) ?? []).map((x) => x.replace(/<[^>]+>/g, '')).join(''))
      else {
        const bruto = /<v>([\s\S]*?)<\/v>/.exec(c)?.[1]
        if (bruto === undefined) continue
        v = t === 's' ? comum[+bruto] : t === 'str' || t === 'e' ? textoXml(bruto) : t === 'b' ? bruto === '1' : Number(bruto)
      }
      cel[colunaDaRef(ref)] = v
    }
    brutas.push(cel)
  }
  if (!brutas.length) return { aba, colunas: [], linhas: [] }
  const cab = brutas[0]
  const total = Math.max(-1, ...Object.keys(cab).map(Number)) + 1
  const todas = Array.from({ length: total }, (_, i) => String(cab[i] ?? '').trim())
  const usar = todas.map((nome, i) => [nome, i]).filter(([nome]) => nome && !COLUNA_PESSOAL.test(nome))
  const linhas = brutas.slice(1).map((cel) => {
    const o = {}
    for (const [nome, i] of usar) {
      let v = cel[i]
      if (v === undefined || v === null || v === '') continue
      if (typeof v === 'string') v = v.trim()
      if (COLUNA_DATA.test(nome) && typeof v === 'number') v = dataDoExcel(v)
      if (v === null || v === '') continue
      o[nome] = v
    }
    return o
  }).filter((o) => Object.keys(o).length)
  return { aba, colunas: usar.map(([nome]) => nome), linhas }
}

/**
 * Tira as linhas de resumo que o Groner põe no fim da exportação (ex.: "Ticket Médio: R$ ..." no Sales): até 2 linhas
 * sem a coluna-chave, só no fim do arquivo. Devolve { lido, resumos }.
 */
export function semLinhasDeResumo(tipo, lido) {
  const chave = ARQUIVOS_POWERBI[tipo].chave
  const linhas = lido.linhas.slice()
  let resumos = 0
  while (resumos < 2 && linhas.length && (linhas.at(-1)[chave] === undefined || linhas.at(-1)[chave] === '')) { linhas.pop(); resumos++ }
  return { lido: { ...lido, linhas }, resumos }
}

/**
 * Confere antes de gravar: tem a coluna-chave, linhas, chaves únicas e não encolheu demais (menos de 80% das linhas
 * do arquivo anterior indica exportação incompleta). Lança Error com o motivo.
 */
export function validarArquivo(tipo, lido, linhasAnteriores = 0, { forcar = false } = {}) {
  const def = ARQUIVOS_POWERBI[tipo]
  if (!lido.colunas.includes(def.chave)) throw new Error(`${def.arquivo}: falta a coluna "${def.chave}"`)
  if (!lido.linhas.length) throw new Error(`${def.arquivo}: arquivo sem linhas`)
  const chaves = lido.linhas.map((l) => l[def.chave])
  if (chaves.some((k) => k === undefined || k === null || k === '')) throw new Error(`${def.arquivo}: linha sem "${def.chave}"`)
  if (new Set(chaves.map(String)).size !== chaves.length) throw new Error(`${def.arquivo}: "${def.chave}" repetido`)
  if (!forcar && linhasAnteriores > 0 && lido.linhas.length < linhasAnteriores * 0.8) {
    throw new Error(`${def.arquivo}: ${lido.linhas.length} linhas é menos de 80% das ${linhasAnteriores} da última importação (use --forcar se estiver certo)`)
  }
}

/** Estado salvo de um arquivo (ou null). */
export async function statusArquivo(pg, tipo) {
  const def = ARQUIVOS_POWERBI[tipo]
  const r = await pg.rows(`select dados from ${TABELA_SQL} where tipo = 'estado' and entidade = $1 and chave = 'status'`, [def.entidade])
  return jsonb(r[0]?.dados) ?? null
}

/** Grava as linhas (ativas) e o estado; o que não veio no arquivo fica inativo. */
export async function gravarArquivo(pg, tipo, lido, { modificadoEm, agora = new Date() } = {}) {
  const def = ARQUIVOS_POWERBI[tipo]
  const LOTE = 400
  for (let i = 0; i < lido.linhas.length; i += LOTE) {
    await pg.upsert(lido.linhas.slice(i, i + LOTE).map((l) => ({ tipo: 'registro', entidade: def.entidade, chave: String(l[def.chave]), dados: l, ativo: true })))
  }
  const chaves = lido.linhas.map((l) => String(l[def.chave]))
  const removidos = await pg.rows(
    `update ${TABELA_SQL} set ativo = false where tipo = 'registro' and entidade = $1 and ativo and not (chave = any($2::text[])) returning chave`,
    [def.entidade, chaves],
  )
  const estado = {
    arquivo: def.arquivo, aba: lido.aba, linhas: lido.linhas.length, colunas: lido.colunas,
    modificadoEm: modificadoEm ?? null, importadoEm: agora.toISOString(), removidos: removidos.length,
  }
  await pg.upsert([{ tipo: 'estado', entidade: def.entidade, chave: 'status', dados: estado }])
  return estado
}

/** Linhas ativas de um arquivo (para as telas). */
export async function lerArquivo(pg, tipo) {
  const def = ARQUIVOS_POWERBI[tipo]
  const linhas = await pg.todas('registro', def.entidade, { ativos: true })
  return linhas.map((l) => jsonb(l.dados) ?? l.dados)
}
