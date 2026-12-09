/**
 * "Baixar Excel" do Extrato Geral da aba Funil de Vendas Solar (public/funil04/index.html), no modelo da exportação
 * do Extrato Geral do Power BI (aba "Export"): uma linha "Total" por vendedor (em negrito) e, abaixo dela, os cards.
 *
 * Colunas: Vendedor | Código-Nome | Primeiro Status | Data de cadastro | Data de previsão de fechamento mais recente |
 * valor_proposta_kwh | Valor Proposta | Quantidade Cards | contatos | ticket_medio | Dias - Até o Aceite da Proposta |
 * Tempo entre Aceite e Fechamento | Dias até o Fechamento da Proposta
 *
 * Regras (as mesmas que se veem no Power BI):
 *   - card: Quantidade Cards = 1; contatos = 1; ticket_medio = Valor Proposta;
 *     Dias até o aceite = aceite - cadastro; Tempo entre aceite e fechamento = previsão - aceite;
 *     Dias até o fechamento = previsão - cadastro. Cadastro e previsão contam pelo dia (00:00); o aceite, com a hora
 *     (como no Power BI: 43,77 + 6,23 = 50,00).
 *   - linha Total do vendedor: Primeiro Status = o primeiro status em ordem alfabética; Data de cadastro = a mais
 *     antiga; previsão = a mais recente; somas de kWh e valor; contatos = clientes distintos (o mesmo nome com sufixo
 *     " - 12" conta uma vez); ticket = valor ÷ cards; dias = média dos cards que têm a data.
 * Funções puras: os itens vêm de montarFunilVendas (server/indicadores.js).
 */

const DIA_MS = 86400000

/** "2026-11-17T10:22:33" ou "2026-11-17" -> Date do dia (00:00 UTC; o horário de Brasília vem sem fuso). */
export function data(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ''))
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null
}

/** Data com a hora ("2026-11-17T10:22:33" -> 17/11 10:22), na mesma régua de data(). */
export function dataHora(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v ?? ''))
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))) : null
}

function dias(de, ate) {
  return de && ate ? Math.round(((ate - de) / DIA_MS) * 10000) / 10000 : null
}

function media(lista) {
  const v = lista.filter((x) => x != null)
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10000) / 10000 : null
}

/** Nome do cliente para contar contatos: sem o sufixo " - 12", sem acento e caixa. */
export function contato(nome) {
  return String(nome ?? '').replace(/\s+-\s*\d+\s*$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
}

/** Linha de um card. */
export function linhaCard(c) {
  const valor = Number(c.valorProposta) || 0
  return {
    tipo: 'card',
    vendedor: c.vendedor ?? '',
    codigoNome: `${c.codigo} | ${c.nome ?? ''}`,
    status: c.etapa ?? '',
    cadastro: data(c.dataAbertura),
    previsao: data(c.previsaoFechamento),
    kwh: c.valorKwh ?? null,
    valor,
    cards: 1,
    contatos: 1,
    ticket: valor,
    diasAceite: dias(data(c.dataAbertura), dataHora(c.dataAceite)),
    aceiteFechamento: dias(dataHora(c.dataAceite), data(c.previsaoFechamento)),
    diasFechamento: dias(data(c.dataAbertura), data(c.previsaoFechamento)),
    _cliente: contato(c.nome),
  }
}

/** Linha "Total" de um grupo de linhas de card. */
export function linhaTotal(vendedor, linhas, rotulo = 'Total') {
  const minData = (k) => linhas.map((l) => l[k]).filter(Boolean).sort((a, b) => a - b)[0] ?? null
  const maxData = (k) => linhas.map((l) => l[k]).filter(Boolean).sort((a, b) => b - a)[0] ?? null
  const valor = linhas.reduce((s, l) => s + l.valor, 0)
  const kwhs = linhas.map((l) => l.kwh).filter((x) => x != null)
  return {
    tipo: 'total',
    vendedor,
    codigoNome: rotulo,
    status: linhas.map((l) => l.status).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'))[0] ?? '',
    cadastro: minData('cadastro'),
    previsao: maxData('previsao'),
    kwh: kwhs.length ? Math.round(kwhs.reduce((s, x) => s + x, 0) * 10000) / 10000 : null,
    valor,
    cards: linhas.length,
    contatos: new Set(linhas.map((l) => l._cliente).filter(Boolean)).size,
    ticket: linhas.length ? valor / linhas.length : 0,
    diasAceite: media(linhas.map((l) => l.diasAceite)),
    aceiteFechamento: media(linhas.map((l) => l.aceiteFechamento)),
    diasFechamento: media(linhas.map((l) => l.diasFechamento)),
  }
}

/**
 * Linhas do extrato: por vendedor (ordem alfabética), a linha Total e os cards (do mais novo para o mais antigo);
 * no fim, o Total geral.
 */
export function montarLinhasExtrato(itens = []) {
  const grupos = new Map()
  for (const c of itens) {
    const v = c.vendedor || '(sem vendedor)'
    if (!grupos.has(v)) grupos.set(v, [])
    grupos.get(v).push(linhaCard({ ...c, vendedor: v }))
  }
  const saida = []
  const todas = []
  for (const v of [...grupos.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR'))) {
    const linhas = grupos.get(v).sort((a, b) => Number(b.codigoNome.split(' |')[0]) - Number(a.codigoNome.split(' |')[0]))
    saida.push(linhaTotal(v, linhas), ...linhas)
    todas.push(...linhas)
  }
  if (todas.length) saida.push(linhaTotal('', todas, 'Total geral'))
  return saida
}

export const COLUNAS_EXTRATO = [
  ['Vendedor', 'vendedor', 22], ['Código-Nome', 'codigoNome', 48], ['Primeiro Status', 'status', 30],
  ['Data de cadastro', 'cadastro', 14], ['Data de previsão de fechamento mais recente', 'previsao', 20],
  ['valor_proposta_kwh', 'kwh', 12], ['Valor Proposta', 'valor', 16], ['Quantidade Cards', 'cards', 10],
  ['contatos', 'contatos', 10], ['ticket_medio', 'ticket', 16], ['Dias - Até o Aceite da Proposta', 'diasAceite', 14],
  ['Tempo entre Aceite e Fechamento', 'aceiteFechamento', 14], ['Dias até o Fechamento da Proposta', 'diasFechamento', 14],
]
const MOEDA = new Set(['valor', 'ticket'])
const DIAS = new Set(['diasAceite', 'aceiteFechamento', 'diasFechamento'])

/** Planilha .xlsx (aba "Export") a partir das linhas. */
export async function gerarExtratoXlsx(linhas) {
  const { default: escrever } = await import('write-excel-file/node')
  const cabecalho = COLUNAS_EXTRATO.map(([nome]) => ({ value: nome, fontWeight: 'bold', backgroundColor: '#D9E1F2', wrap: true }))
  const dados = linhas.map((l) => COLUNAS_EXTRATO.map(([, k]) => {
    const v = l[k]
    const negrito = l.tipo === 'total' ? { fontWeight: 'bold' } : {}
    if (v === null || v === undefined || v === '') return null
    if (v instanceof Date) return { value: v, type: Date, format: 'dd/mm/yyyy', ...negrito }
    if (typeof v === 'number') {
      const format = MOEDA.has(k) ? '"R$" #,##0.00' : DIAS.has(k) ? '0.00' : k === 'kwh' ? '0.00' : '0'
      return { value: v, type: Number, format, ...negrito }
    }
    return { value: String(v), type: String, ...negrito }
  }))
  const buffer = await escrever([{
    data: [cabecalho, ...dados],
    sheet: 'Export',
    columns: COLUNAS_EXTRATO.map(([, , width]) => ({ width })),
    stickyRowsCount: 1,
  }]).toBuffer()
  return Buffer.from(buffer)
}
