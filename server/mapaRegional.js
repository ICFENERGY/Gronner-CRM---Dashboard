/**
 * Aba "Mapa Regional": lê a planilha "mapa REGIONAL" (aba "Expert Licenciados Adesão Geral") e monta os registros
 * SEM identificação pessoal para o painel: nome, e-mail, telefone e o nome do expert da venda ficam de fora (o site e
 * o repositório são públicos). Cada pessoa vira { cidade, UF, região, coordenadas, origem, turmas, comercial, prova… }.
 *
 * Coordenadas: shared/municipios-br.json (IBGE). A cidade é procurada pelo nome (sem acento/caixa) dentro da UF;
 * sem UF, pelo nome no Brasil todo quando é único. Cidade não encontrada fica no centro da UF (aprox: true).
 * Funções puras; a leitura do arquivo e a gravação no banco ficam em scripts/importar-mapa-regional.mjs.
 */
import fs from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'

const GEO = JSON.parse(fs.readFileSync(new URL('../shared/municipios-br.json', import.meta.url), 'utf8'))
export const ABA_PADRAO = 'Expert Licenciados Adesão Geral'
export const REGIOES = ['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul']

export function chaveTexto(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

const ESTADO_POR_UF = Object.fromEntries(GEO.estados.map((e) => [e.uf, e]))
// Nome do estado (como vem na planilha, com erros de digitação) -> UF
const UF_POR_NOME = Object.fromEntries(GEO.estados.flatMap((e) => [[chaveTexto(e.nome), e.uf], [chaveTexto(e.uf), e.uf]]))
Object.assign(UF_POR_NOME, {
  pernanbuco: 'PE', 'espirito santos': 'ES', 'rio grande do norte rn': 'RN', brasilia: 'DF', 'distrito federal df': 'DF',
  'mato grosso do sul ms': 'MS', 'minas gerias': 'MG', 'santa catarian': 'SC', parana: 'PR', 'para pa': 'PA', amapa: 'AP',
})
// UF|cidade -> [lat, lon]; cidade -> lista de UFs (para quem veio sem estado)
const MUN = new Map()
const MUN_UFS = new Map()
for (const [nome, uf, lat, lon] of GEO.municipios) {
  const k = chaveTexto(nome)
  MUN.set(uf + '|' + k, { nome, uf, lat, lon })
  // Também sem espaços: "Xangrilá" acha "Xangri-lá", "Sant Ana" acha "Santana".
  MUN.set(uf + '|' + k.replace(/ /g, ''), { nome, uf, lat, lon })
  if (!MUN_UFS.has(k)) MUN_UFS.set(k, [])
  MUN_UFS.get(k).push(uf)
}
// Grafias comuns na planilha que não batem com o IBGE
const APELIDOS_CIDADE = { 'santana do livramento': "sant ana do livramento", 'embu': 'embu das artes', 'mogi mirin': 'mogi mirim', 'sao joao del rey': 'sao joao del rei' }

export function ufDoEstado(texto) {
  const k = chaveTexto(texto)
  if (!k) return null
  return UF_POR_NOME[k] ?? UF_POR_NOME[k.replace(/\s+[a-z]{2}$/, '')] ?? null
}

/** Coordenadas da cidade: { nome, uf, lat, lon, aprox } ou null quando não há nem cidade nem UF. */
export function localizar(cidade, uf) {
  let k = chaveTexto(cidade)
  if (k === 'pendente' || k === 'nao informado' || k === 'nao') k = ''
  if (APELIDOS_CIDADE[k]) k = APELIDOS_CIDADE[k]
  if (k === 'brasilia' && (!uf || uf === 'DF')) return { nome: 'Brasília', uf: 'DF', lat: -15.7795, lon: -47.9297, aprox: false }
  if (k && uf && MUN.has(uf + '|' + k)) { const m = MUN.get(uf + '|' + k); return { ...m, aprox: false } }
  if (k && uf && MUN.has(uf + '|' + k.replace(/ /g, ''))) { const m = MUN.get(uf + '|' + k.replace(/ /g, '')); return { ...m, aprox: false } }
  if (k && !uf && MUN_UFS.get(k)?.length === 1) { const m = MUN.get(MUN_UFS.get(k)[0] + '|' + k); return { ...m, aprox: false } }
  if (uf && ESTADO_POR_UF[uf]) { const e = ESTADO_POR_UF[uf]; return { nome: null, uf, lat: e.lat, lon: e.lon, aprox: true } }
  return null
}

const limpo = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
/** "16.0" -> "16"; "Piscina 1.0" -> "Piscina 1"; vazio -> null */
export function turma(v) {
  const t = limpo(v)
  if (!t) return null
  return t.replace(/(\d+)\.0\b/g, '$1')
}
function simNao(v) { const k = chaveTexto(v); return k === 'sim' ? 'Sim' : k === 'nao' ? 'Não' : null }

// Cabeçalho da planilha -> campo. Colunas pessoais nunca entram.
const COLUNAS = {
  cidade: /^cidade$/, estado: /^estado$/, origem: /^origem$/, turmaExpert: /^turma de experts?$/, turmaEnergy: /^turma prova energy$/,
  diamont: /^turma diamont$/, comercial: /^comercial$/, regional: /^regional$/, prova: /^prova$/, licenciado: /^expert licenciado$/,
  computador: /^computador e ou notebook$/, valorVenda: /^valor venda$/, expertVenda: /^expert venda$/,
}

/**
 * Linhas da aba (arrays) -> registros sem identificação + resumo da leitura.
 * A primeira linha com "NOME" e "CIDADE" é o cabeçalho; linhas sem nome (vazias) são ignoradas.
 */
export function montarMapaRegional(linhas) {
  const iCab = linhas.findIndex((l) => l && l.some((c) => chaveTexto(c) === 'nome') && l.some((c) => chaveTexto(c) === 'cidade'))
  if (iCab < 0) throw new Error('Cabeçalho não encontrado (precisa das colunas NOME e CIDADE)')
  const cab = linhas[iCab].map(chaveTexto)
  const iNome = cab.indexOf('nome')
  const idx = Object.fromEntries(Object.entries(COLUNAS).map(([campo, re]) => [campo, cab.findIndex((c) => re.test(c))]))
  const val = (l, campo) => (idx[campo] >= 0 ? l[idx[campo]] : null)
  const registros = []
  const naoAchadas = {}
  let semLocal = 0, aproximados = 0
  for (const l of linhas.slice(iCab + 1)) {
    if (!l || !limpo(l[iNome])) continue
    const uf = ufDoEstado(val(l, 'estado'))
    const loc = localizar(val(l, 'cidade'), uf)
    if (!loc) semLocal++
    else if (loc.aprox) {
      aproximados++
      const c = limpo(val(l, 'cidade'))
      if (c && chaveTexto(c) !== 'pendente') naoAchadas[c + (uf ? ' / ' + uf : '')] = (naoAchadas[c + (uf ? ' / ' + uf : '')] || 0) + 1
    }
    const energia = turma(val(l, 'turmaEnergy'))
    const valor = Number(String(val(l, 'valorVenda') ?? '').replace(',', '.'))
    registros.push({
      cid: loc?.nome ?? null, uf: loc?.uf ?? uf ?? null, reg: (loc?.uf || uf) ? ESTADO_POR_UF[loc?.uf || uf]?.regiao ?? null : null,
      lat: loc?.lat ?? null, lon: loc?.lon ?? null, aprox: loc ? loc.aprox : null,
      ori: limpo(val(l, 'origem')) || null,
      tex: turma(val(l, 'turmaExpert')),
      ten: energia && chaveTexto(energia) === 'nao' ? 'Não' : energia,
      dia: simNao(val(l, 'diamont')),
      com: limpo(val(l, 'comercial')) || null,
      rgl: limpo(val(l, 'regional')) || null,
      pro: limpo(val(l, 'prova')) || null,
      ven: limpo(val(l, 'expertVenda')) ? 1 : 0,
      vv: Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) / 100 : 0,
    })
  }
  const ordenadas = Object.entries(naoAchadas).sort((a, b) => b[1] - a[1])
  // Registros iguais viram um só, com a quantidade (n), as vendas (ven) e o valor somados: os dados ficam leves.
  const grupos = new Map()
  for (const r of registros) {
    const { ven, vv, ...resto } = r
    const k = JSON.stringify(resto)
    const g = grupos.get(k)
    if (g) { g.n++; g.ven += ven; g.vv = Math.round((g.vv + vv) * 100) / 100 } else grupos.set(k, { ...resto, n: 1, ven, vv })
  }
  return {
    registros: [...grupos.values()],
    resumo: { total: registros.length, semLocal, aproximados, cidadesNaoAchadas: ordenadas.slice(0, 40).map(([c, n]) => ({ cidade: c, n })) },
  }
}

/** Lê uma aba de um .xlsx como lista de linhas (arrays de texto/número), na posição das colunas. */
export function lerAbaXlsx(buffer, nomeAba = ABA_PADRAO) {
  const z = unzipSync(new Uint8Array(buffer))
  const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  const ss = z['xl/sharedStrings.xml']
    ? [...strFromU8(z['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => dec([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')))
    : []
  const wb = strFromU8(z['xl/workbook.xml']), rels = strFromU8(z['xl/_rels/workbook.xml.rels'])
  const abas = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)]
  const m = abas.find((x) => chaveTexto(dec(x[1])) === chaveTexto(nomeAba))
  if (!m) throw new Error(`Aba "${nomeAba}" não encontrada (abas: ${abas.map((x) => dec(x[1])).join(', ')})`)
  const alvo = (new RegExp('Id="' + m[2] + '"[^>]*Target="([^"]+)"').exec(rels) || new RegExp('Target="([^"]+)"[^>]*Id="' + m[2] + '"').exec(rels))[1]
  const xml = strFromU8(z['xl/' + alvo.replace(/^\/?xl\//, '')])
  const col = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1 }
  return [...xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const linha = []
    for (const c of r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = /t="(\w+)"/.exec(c[2])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(c[3] || '')?.[1], is = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3] || '')?.[1]
      linha[col(c[1])] = t === 's' ? (ss[+v] ?? '') : t === 'inlineStr' ? dec(is ?? '') : v != null ? dec(v) : ''
    }
    return linha
  })
}

export const ENTIDADE = 'mapa_regional'

/** Grava a base do mapa (um registro só, com os grupos e o resumo). */
export async function gravarMapaRegional(pg, base) {
  await pg.upsert([{ tipo: 'registro', entidade: ENTIDADE, chave: 'base', dados: base, ativo: true }])
}

/** Base gravada (ou null). */
export async function lerMapaRegional(pg) {
  const { TABELA_SQL, jsonb } = await import('./pgSql.js')
  const r = await pg.rows(`select dados from ${TABELA_SQL} where tipo = 'registro' and entidade = $1 and chave = 'base' and ativo`, [ENTIDADE])
  return jsonb(r[0]?.dados) ?? null
}
