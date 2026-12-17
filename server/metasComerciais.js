/**
 * Metas comerciais do ano (referência de meta da Operação Comercial e do Funil de Vendas Solar).
 * Não há metas cadastradas no Groner (configuracaoMeta vazio), então o painel guarda as suas: tabela única,
 * tipo 'config', entidade 'vendas', chave 'metas-comercial:<ano>' (as metas por vendedor seguem em 'meta:<slug>_<ano>').
 *
 * Cada meta é uma lista de 12 meses (jan..dez); null = sem meta no mês. Taxas em % (0 a 100).
 *   mix:          % do funil operacional por tipo de negócio (objetivo do mix)
 *   tipoNegocio:  por tipo de negócio → cards (qtd em negociação), funil (R$ em negociação), vendas (R$)
 *   canal:        por canal → leads, propostas, vendas (quantidades)
 *   arquitetura:  contatos, taxaResposta, reunioes, qualificadas, propostas, taxaFechamento, ticket, ciclo
 */
import { CANAIS } from '../shared/segmentacao.js'

export const TIPOS_META = ['B2C · Residência', 'B2C · Alto Padrão', 'B2B · Varejo']
export const CANAIS_META = CANAIS.filter((c) => c !== 'Outros')
export const CAMPOS_TIPO = ['cards', 'funil', 'vendas']
export const CAMPOS_CANAL = ['leads', 'propostas', 'vendas']
export const CAMPOS_ARQ = ['contatos', 'taxaResposta', 'reunioes', 'qualificadas', 'propostas', 'taxaFechamento', 'ticket', 'ciclo']
const TAXAS = new Set(['taxaResposta', 'taxaFechamento'])
export const MIX_PADRAO = { 'B2C · Residência': 15, 'B2C · Alto Padrão': 25, 'B2B · Varejo': 60 }

const erro = (m) => Object.assign(new Error(m), { status: 400 })

function meses(lista, nome, max) {
  if (lista == null) return Array(12).fill(null)
  if (!Array.isArray(lista) || lista.length !== 12) throw erro(`${nome}: precisa de 12 meses`)
  return lista.map((v) => {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0 || n > max) throw erro(`${nome}: valor inválido`)
    return Math.round(n * 100) / 100
  })
}

/** Confere o corpo enviado pela tela e devolve as metas limpas (só as chaves conhecidas). */
export function validarMetasComerciais(anoParam, corpo) {
  const ano = Number(anoParam)
  if (!Number.isInteger(ano) || ano < 2020 || ano > 2100) throw erro('Ano inválido')
  if (!corpo || typeof corpo !== 'object') throw erro('Corpo inválido')
  const mix = {}
  for (const t of TIPOS_META) {
    const v = corpo.mix?.[t]
    if (v === null || v === undefined || v === '') { mix[t] = null; continue }
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0 || n > 100) throw erro(`Mix de ${t}: % inválido`)
    mix[t] = Math.round(n * 10) / 10
  }
  const tipoNegocio = {}
  for (const t of TIPOS_META) {
    tipoNegocio[t] = {}
    for (const c of CAMPOS_TIPO) tipoNegocio[t][c] = meses(corpo.tipoNegocio?.[t]?.[c], `${t} · ${c}`, 1e10)
  }
  const canal = {}
  for (const k of CANAIS_META) {
    canal[k] = {}
    for (const c of CAMPOS_CANAL) canal[k][c] = meses(corpo.canal?.[k]?.[c], `${k} · ${c}`, 1e7)
  }
  const arquitetura = {}
  for (const c of CAMPOS_ARQ) arquitetura[c] = meses(corpo.arquitetura?.[c], c, TAXAS.has(c) ? 100 : 1e10)
  return { ano, mix, tipoNegocio, canal, arquitetura, updatedAt: Date.now() }
}
