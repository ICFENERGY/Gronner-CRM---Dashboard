/**
 * Aba "Operação Comercial": a cadência comercial da ICF (Prospecção → Qualificação → Proposta → Fechamento → Expansão)
 * a partir do que o Groner guarda (projetos sincronizados, propostas e vendas). Cada card vira uma linha com as
 * dimensões dos filtros (ano/mês de entrada, canal de origem, segmento, vendedor) e as marcas do funil.
 * Sem nome nem contato do cliente: só o que a tela precisa para contar.
 *
 * Cobertura de cada indicador (dado direto / aproximação / sem dado) está em COBERTURA e aparece na tela.
 */

import { canalIcf, pessoaIcf, tipoNegocioIcf } from '../shared/segmentacao.js'

const sem = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const prefixo = (funil) => (/^\s*(\d{2})\./.exec(String(funil ?? '')) || [])[1] ?? null
const dia = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null }
const mesDe = (v) => { const m = /^(\d{4})-(\d{2})/.exec(String(v ?? '')); return m ? `${m[1]}-${m[2]}` : null }
/** Dia (AAAA-MM-DD) em Brasília: data com fuso -03:00 ou sem fuso vale como está; em UTC (Z) recua 3 h. */
export const diaBR = (v) => {
  const t = String(v ?? '')
  if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return null
  if (!/(Z|[+-]00:?00)$/i.test(t)) return t.slice(0, 10)
  const ms = Date.parse(t)
  return Number.isFinite(ms) ? new Date(ms - 3 * 3600000).toISOString().slice(0, 10) : t.slice(0, 10)
}
const dias = (de, ate) => (de != null && ate != null && ate >= de ? Math.round((ate - de) / 86400000) : null)

/** Nome do card para a lista: quando o card foi salvo com telefone ou e-mail no lugar do nome, não mostra o contato. */
export function nomeDoCard(nome) {
  const n = String(nome ?? '').trim()
  if (!n) return null
  if (/@/.test(n) || /^[+\d\s().-]{8,}$/.test(n)) return '(contato sem nome)'
  return n
}

/** Origem do lead no Groner -> canal de origem (como no painel de Gestão Comercial). */
export function canalDaOrigem(origem) {
  const o = sem(origem)
  if (!o) return 'Outros'
  if (/PROSPECC?AO DE CAMPO|OUTBOUND|PROSPECCAO/.test(o)) return 'Outbound (campo)'
  if (/EXPERT|PARCEIRO|PARCERIA/.test(o)) return 'Experts/Parceiros'
  if (/META|GRONERZAP|REDES SOCIAIS|SITE|GOOGLE|INSTAGRAM|FACEBOOK|LINKEDIN|INBOUND|WHATSAPP/.test(o)) return 'Inbound digital'
  if (/INDICA/.test(o)) return 'Indicação'
  if (/FEIRA|EVENTO|REEFDAY|EXPO/.test(o)) return 'Eventos'
  return 'Outros'
}

/** Tipo do negócio (e PF/PJ quando não há tipo) -> segmento B2B ou B2C. */
export function segmentoDe(tipo, tipoLead) {
  const t = sem(tipo)
  if (/B2C|RESIDENC/.test(t)) return 'B2C'
  if (t && !/^\*?RH\b/.test(t)) return 'B2B'
  return sem(tipoLead) === 'PJ' ? 'B2B' : 'B2C'
}

// Etapas (sem acento, maiúsculas)
const ENTRADA = new Set(['PROSPECCAO', 'GRONERZAP', 'NOVO LEAD', 'LEADS', 'SOLICITAR ABORDAGEM ESTRATEGICA', 'ABORDAGEM DISPONIVEL', 'NOVO PARCEIRO EXPERT'])
export const CADENCIA = [
  ['DIA 1 - QUEBRANDO INECIA', 'OUT D1 · Quebrando a inércia'],
  ['DIA 2 - FOCO NA DOR', 'OUT D2 · Foco na dor'],
  ['DIA 3/4 - PERSISTENCIA', 'OUT D3/4 · Persistência'],
  ['DIA 5/6 - VISAO DE FUTURO', 'OUT D5/6 · Visão de futuro'],
  ['2ª CONTATO / D+1', 'IN D+1 · 2º contato'],
  ['3ª CONTATO / D+3', 'IN D+3 · 3º contato'],
  ['4ª CONTATO / D+7', 'IN D+7 · 4º contato'],
  ['CONTINUIDADE VENDEDOR (2)', 'IN · Continuidade vendedor'],
]
const CADENCIA_MAPA = new Map(CADENCIA.map(([k, r]) => [sem(k), r]))
const SEM_RESPOSTA = new Set(['PAROU DE RESPONDER', 'INATIVIDADE', 'CONTATO INVALIDO', 'INATIVO (RS)', 'INATIVO'])
const AGENDA = new Set(['AGENDAR APRESENTACAO', 'APRESENTACAO PROPOSTA', 'VISITA APRESENTACAO', 'PROPOSTA APRES. - EXPERT', 'REUNIAO AGENDADA', 'AGENDADO'])
const FUNIS_VENDA = new Set(['04', '05', '06', '08']) // Funil Solar, Banco, Contrato, Engenharia
const FUNIS_PERDA = new Set(['22', '23'])
const PERDA_ETAPA = /PERDIDO|RECUSADO|DESISTENCIA|DESQUALIFICAD/

/** Estrutura dos indicadores: etapa, nome, cobertura (direto | aproximacao | sem) e como é calculado. */
export const COBERTURA = [
  ['Prospecção', 'Contatos realizados', 'aproximacao', 'Leads que saíram das etapas de entrada (Prospecção, GronerZap, Novo lead, Leads…). O Groner não guarda o número de tentativas. Falta: registrar cada toque como tarefa finalizada.'],
  ['Prospecção', 'Taxa de resposta', 'aproximacao', 'Contatados que não estão em "sem resposta" (Parou de responder, Inatividade, Contato inválido, Inativo) nem parados na cadência (D1 a D7). Falta: campo "respondeu em" (data).'],
  ['Prospecção', 'Reuniões agendadas', 'aproximacao', 'Cards que estão ou passaram por Agendar apresentação, Apresentação proposta ou Visita apresentação. Falta: status/etiqueta obrigatória "Reunião agendada" com data.'],
  ['Qualificação', 'Reuniões realizadas', 'sem', 'Não existe no Groner. Falta: status "Reunião realizada" (ou tarefa concluída) com data.'],
  ['Qualificação', 'Oportunidades qualificadas', 'direto', 'Status QUALIFICADO, card que chegou ao funil de vendas (04 Solar, 05 Banco, 06 Contrato ou 08 Engenharia) ou que tem proposta.'],
  ['Qualificação', 'Taxa de qualificação', 'direto', 'Qualificadas ÷ leads do período.'],
  ['Proposta', 'Propostas enviadas', 'direto', 'Leads com ao menos 1 proposta no Groner.'],
  ['Proposta', 'Valor em negociação', 'direto', 'Soma do valor da proposta (a aceita, senão a mais recente) dos cards com proposta ainda nos funis 04, 05, 06 ou 08, sem venda e sem perda.'],
  ['Proposta', 'Tempo até o envio', 'direto', 'Mediana de dias entre o cadastro do lead e a primeira proposta.'],
  ['Fechamento', 'Taxa de fechamento', 'direto', 'Leads com venda ÷ leads com proposta.'],
  ['Fechamento', 'Ticket médio', 'direto', 'Valor médio das vendas dos leads do período.'],
  ['Fechamento', 'Ciclo de venda', 'direto', 'Mediana de dias entre o cadastro do lead e a data da venda.'],
  ['Expansão', 'Taxa de recompra', 'aproximacao', 'Clientes (pelo nome do card) com 2 ou mais vendas ÷ clientes com venda. Falta: cadastro único do cliente ligando os cards.'],
  ['Expansão', 'Upsell médio', 'sem', 'Não há marcação de venda adicional. Falta: tipo de negócio "Ampliação/Upsell" e vínculo com o cliente original.'],
  ['Expansão', 'Adesão a novas ofertas', 'aproximacao', 'Clientes com venda que entraram em 14 Manutenção ou 17 Seguro ÷ clientes com venda.'],
]

/**
 * Projetos (como guardados pela sincronização), propostas e vendas -> linhas da aba.
 * Fica de fora: cards sem data de cadastro e os de RH (funil 20 / tipo RH Contratação / origem Contratação).
 */
export function montarOperacaoComercial(projetos = [], propostas = [], vendas = []) {
  const propPorCard = new Map()
  for (const p of propostas) {
    const k = String(p.projetoId ?? '')
    if (!k) continue
    const l = propPorCard.get(k) ?? []
    l.push(p); propPorCard.set(k, l)
  }
  const vendaPorCard = new Map()
  for (const v of vendas) {
    const k = String(v.idNegocio ?? '')
    if (!k) continue
    const l = vendaPorCard.get(k) ?? []
    l.push(v); vendaPorCard.set(k, l)
  }
  // Clientes (pelo nome, sem o sufixo " - 12") com venda: para recompra.
  const nomeCliente = (n) => sem(String(n ?? '').replace(/\s+-\s*\d+\s*$/, ''))
  const vendasPorCliente = new Map()
  const linhas = []
  const cards = [] // detalhe de cada card para a lista "Cards do filtro" (rota à parte: só carrega quando a lista é aberta)
  const foraRh = []
  let historicoDesde = null
  for (const c of projetos) {
    if (!c || c.id == null) continue
    const f = prefixo(c.funil)
    if (f === '20' || /^\*?RH\b/.test(sem(c.tipo)) || sem(c.origemLead) === 'CONTRATACAO') { foraRh.push(c.id); continue }
    const cad = dia(c.dataInclusao)
    if (cad == null) continue
    const id = String(c.id)
    const etapa = sem(c.etapa)
    const funis = new Set([f, ...(Array.isArray(c.fluxos) ? c.fluxos.map((x) => prefixo(x.funil)) : [])].filter(Boolean))
    const hist = new Set((Array.isArray(c.historicoStatus) ? c.historicoStatus : []).flatMap((h) => [sem(h.statusNovo), sem(h.statusAnterior)]))
    const props = (propPorCard.get(id) ?? []).slice().sort((a, b) => String(a.dataInclusao ?? '').localeCompare(String(b.dataInclusao ?? '')))
    const vds = (vendaPorCard.get(id) ?? []).slice().sort((a, b) => String(a.dataVenda ?? '').localeCompare(String(b.dataVenda ?? '')))
    const temProposta = props.length > 0 || Number(c.qtdPrePropostas) > 0
    const dataVenda = vds[0]?.dataVenda ?? c.dataVenda ?? null
    const vendido = vds.length > 0 || Boolean(c.dataVenda)
    const perdido = !vendido && (FUNIS_PERDA.has(f) || PERDA_ETAPA.test(etapa))
    const cadencia = CADENCIA_MAPA.get(etapa) ?? null
    const contatado = !ENTRADA.has(etapa)
    const respondeu = contatado && !SEM_RESPOSTA.has(etapa) && !cadencia
    const agendou = AGENDA.has(etapa) || [...AGENDA].some((s) => hist.has(s))
    const qualificado = etapa === 'QUALIFICADO' || temProposta || [...funis].some((x) => FUNIS_VENDA.has(x))
    const aceita = props.find((p) => p.aceita)
    const valorProposta = Number(c.valorPrePropostaAceita) || Number(aceita?.preco) || Number(props[props.length - 1]?.preco) || 0
    const valorVenda = vds.reduce((s, v) => s + (Number(v.valorTotal) || 0), 0) || Number(c.valorVenda) || 0
    const ano = new Date(cad).getUTCFullYear()
    // Data de cada acontecimento (para a visão por semana e por dia). As mudanças de status têm data a partir do
    // início do histórico da sincronização; propostas e vendas têm data própria.
    const hl = (Array.isArray(c.historicoStatus) ? c.historicoStatus : []).slice().sort((x, y) => String(x.em ?? '').localeCompare(String(y.em ?? '')))
    for (const h of hl) { const d = diaBR(h.em); if (d && (!historicoDesde || d < historicoDesde)) historicoDesde = d }
    const primeira = (cond) => { const h = hl.find(cond); return h ? diaBR(h.em) : null }
    const entrouEm = (conjunto) => primeira((h) => conjunto.has(sem(h.statusNovo)))
    const diaContato = contatado ? primeira((h) => ENTRADA.has(sem(h.statusAnterior)) && !ENTRADA.has(sem(h.statusNovo))) : null
    const diaAgenda = agendou ? (entrouEm(AGENDA) ?? (AGENDA.has(etapa) ? diaBR(c.dataEntradaStatus) : null)) : null
    const diaProposta = props.length ? diaBR(props[0].dataInclusao) : null
    const diaQualif = qualificado ? [entrouEm(new Set(['QUALIFICADO'])), diaProposta].filter(Boolean).sort()[0] ?? null : null
    const diaPerda = perdido ? (diaBR(c.dataEntradaStatus) ?? diaBR(hl[hl.length - 1]?.em)) : null
    if (vendido) {
      const k = nomeCliente(c.nome)
      if (k) vendasPorCliente.set(k, (vendasPorCliente.get(k) ?? 0) + Math.max(1, vds.length))
    }
    cards.push([Number(id), nomeDoCard(c.nome), String(c.etapa ?? '').trim() || null, String(c.funil ?? '').trim() || null, diaBR(c.previsaoFechamento)])
    linhas.push({
      id: Number(id), o: String(c.origemLead ?? '').trim() || null, a: ano, m: new Date(cad).getUTCMonth() + 1, d: diaBR(c.dataInclusao),
      // Canal e tipo de negócio pelas regras comerciais (shared/segmentacao.js): B2B = CNPJ, B2C = CPF; B2C pela faixa da proposta.
      c: canalIcf(c.origemLead), s: pessoaIcf(c.tipoLead, c.tipo), tn: tipoNegocioIcf(pessoaIcf(c.tipoLead, c.tipo), valorProposta), v: String(c.vendedorResponsavel ?? '').trim() || 'Sem vendedor',
      ct: contatado ? 1 : 0, r: respondeu ? 1 : 0, ag: agendou ? 1 : 0, q: qualificado ? 1 : 0, p: temProposta ? 1 : 0,
      vd: vendido ? 1 : 0, pd: perdido ? 1 : 0,
      mo: perdido ? String(c.etapa ?? '').trim() : null,
      cad: cadencia,
      vp: Math.round(valorProposta * 100) / 100,
      neg: temProposta && !vendido && !perdido && FUNIS_VENDA.has(f) ? 1 : 0,
      vv: Math.round(valorVenda * 100) / 100,
      dp: props.length ? dias(cad, dia(props[0].dataInclusao)) : null,
      dv: vendido ? dias(cad, dia(dataVenda)) : null,
      mp: props.length ? mesDe(props[0].dataInclusao) : null,
      mv: vendido ? mesDe(dataVenda) : null,
      ade: vendido && (funis.has('14') || funis.has('17')) ? 1 : 0,
      // Dia do contato, do agendamento, da qualificação, da 1ª proposta, da venda e da perda.
      dc: diaContato, dg: diaAgenda, dq: diaQualif, dpp: diaProposta, dvv: vendido ? diaBR(dataVenda) : null, dl: diaPerda,
      _cli: vendido ? nomeCliente(c.nome) : null,
    })
  }
  for (const l of linhas) {
    l.rec = l._cli && (vendasPorCliente.get(l._cli) ?? 0) >= 2 ? 1 : 0
    delete l._cli
    // Leve: campos zerados ou vazios saem (a tela lê ausente como 0/vazio).
    for (const k of Object.keys(l)) if (l[k] === 0 || l[k] === null) delete l[k]
  }
  return { linhas, cobertura: COBERTURA, cadencia: CADENCIA.map(([, r]) => r), excluidos: { rh: foraRh.length }, historicoDesde, cards }
}
