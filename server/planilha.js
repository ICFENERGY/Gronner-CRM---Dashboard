/**
 * Planilha .xlsx genérica: a tela manda a tabela que já está mostrando (com os filtros dela) e o servidor só
 * monta o arquivo. Não lê nada do banco, então não expõe dado que a tela já não tenha.
 * Usada pelos botões "Baixar Excel" da Pieta (SLA atendido × extrapolado por mês) e do Extrato geral de Vendas.
 *
 * Corpo: { nome, abas: [{ nome, colunas: [{ titulo, tipo, largura }], linhas: [[...]], rodape?: [...] }] }
 * tipo: texto | numero | moeda | data (AAAA-MM-DD) | pct (fração: 0,25 = 25%)
 */
const TIPOS = new Set(['texto', 'numero', 'moeda', 'data', 'pct'])
const FORMATO = { numero: '#,##0.##', moeda: '"R$" #,##0.00', data: 'dd/mm/yyyy', pct: '0.0%' }
export const LIMITES = { abas: 5, colunas: 40, linhas: 50000, texto: 2000 }

function erro(msg) { return Object.assign(new Error(msg), { status: 400 }) }

/** Confere o corpo e devolve a definição limpa; lança erro 400 com a explicação quando algo não serve. */
export function validarPlanilha(corpo) {
  if (!corpo || typeof corpo !== 'object') throw erro('Corpo inválido')
  const abas = Array.isArray(corpo.abas) ? corpo.abas : null
  if (!abas || !abas.length || abas.length > LIMITES.abas) throw erro(`Mande de 1 a ${LIMITES.abas} abas`)
  const limpas = abas.map((a, i) => {
    const colunas = Array.isArray(a?.colunas) ? a.colunas : []
    if (!colunas.length || colunas.length > LIMITES.colunas) throw erro(`Aba ${i + 1}: de 1 a ${LIMITES.colunas} colunas`)
    const cols = colunas.map((c) => ({
      titulo: String(c?.titulo ?? '').slice(0, 80),
      tipo: TIPOS.has(c?.tipo) ? c.tipo : 'texto',
      largura: Math.min(80, Math.max(4, Number(c?.largura) || 14)),
    }))
    const linhas = Array.isArray(a.linhas) ? a.linhas : []
    if (linhas.length > LIMITES.linhas) throw erro(`Aba ${i + 1}: no máximo ${LIMITES.linhas} linhas`)
    const celula = (v) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' ? (Number.isFinite(v) ? v : null) : String(v).slice(0, LIMITES.texto))
    const linha = (l) => { if (!Array.isArray(l)) throw erro(`Aba ${i + 1}: cada linha é uma lista`); return cols.map((_, k) => celula(l[k])) }
    return {
      nome: String(a.nome || `Aba ${i + 1}`).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Aba ${i + 1}`,
      colunas: cols,
      linhas: linhas.map(linha),
      rodape: Array.isArray(a.rodape) ? linha(a.rodape) : null,
    }
  })
  const nome = String(corpo.nome || 'planilha').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'planilha'
  return { nome, abas: limpas }
}

function celulaXlsx(v, tipo, negrito) {
  if (v === null) return null
  const extra = negrito ? { fontWeight: 'bold' } : {}
  if (tipo === 'data' && typeof v === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v)
    if (m) return { value: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), type: Date, format: FORMATO.data, ...extra }
  }
  if (typeof v === 'number' && tipo !== 'texto' && tipo !== 'data') return { value: v, type: Number, format: FORMATO[tipo], ...extra }
  if (typeof v === 'number') return { value: v, type: Number, ...extra }
  return { value: v, type: String, ...extra }
}

/** Gera o .xlsx (Buffer) a partir da definição já validada. */
export async function gerarPlanilhaXlsx(def) {
  const { default: escrever } = await import('write-excel-file/node')
  const folhas = def.abas.map((a) => {
    const cabecalho = a.colunas.map((c) => ({ value: c.titulo, fontWeight: 'bold', backgroundColor: '#D9E1F2', wrap: true }))
    const dados = a.linhas.map((l) => l.map((v, k) => celulaXlsx(v, a.colunas[k].tipo, false)))
    if (a.rodape) dados.push(a.rodape.map((v, k) => celulaXlsx(v, a.colunas[k].tipo, true)))
    return { data: [cabecalho, ...dados], sheet: a.nome, columns: a.colunas.map((c) => ({ width: c.largura })), stickyRowsCount: 1 }
  })
  // write-excel-file aceita várias abas quando recebe a lista de folhas.
  const buffer = await escrever(folhas).toBuffer()
  return Buffer.from(buffer)
}
