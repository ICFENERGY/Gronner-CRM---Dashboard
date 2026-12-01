import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import express from 'express'
import {
  anoMes, cardDoProjeto, chaveEtapa, dataSemFuso, engResumoDoProjeto, etapaEngenharia, formatarTempoCard,
  montarCards, montarEngResumo, montarFunilVendas, montarSales, numeroFunil, propostaPorProjeto, saleDaVenda, slugVendedor, validarMeta,
} from '../server/indicadores.js'
import { createIndicadoresRouter } from '../server/indicadoresRoutes.js'
import * as indicadores from '../server/indicadores.js'
import { mapVenda } from '../server/mappers.js'

// Formato exato dos arquivos que o painel usava (docs/data_*.json), na mesma ordem de campos.
const CAMPOS = {
  cards: ['codigo', 'funil', 'etapa', 'nome', 'dataAbertura', 'ano', 'mes', 'cidade', 'uf', 'valor', 'diasFluxo', 'atraso', 'dataAtualizacao'],
  eng: ['codigo', 'funil', 'etapa', 'nome', 'cliente', 'valor', 'atraso', 'tempoCard', 'cidade', 'uf'],
  sales: ['codigo', 'idNegocio', 'nome', 'vendedor', 'tipoNegocio', 'tipoVenda', 'statusVenda', 'etapaNegocio', 'statusNegocio', 'origemContato', 'cidade', 'uf', 'cep', 'logradouro', 'valorTotal', 'valorEntrada', 'valorFinanciado', 'valorProduto', 'valorPago', 'valorServico', 'dataCadastro', 'dataVenda', 'ano', 'mes'],
}
// Campos que o painel ganhou depois dos arquivos de docs/ (vão no fim, sem mudar a ordem original).
const CAMPOS_NOVOS = { sales: ['funilAtual', 'etapaAtual', 'funis'] }
const camposAtuais = (nome) => [...CAMPOS[nome], ...(CAMPOS_NOVOS[nome] ?? [])]

const AGORA = Date.parse('2026-11-02T20:00:00-03:00')
const PRAZOS = { '04|PROPOSTA CRIADA': 0.208, '10|PIETA_CRIACAO DO PROJETO': 5 }

// Projeto como a sincronização grava no Neon (mapProjetoParaArmazenar); dados fictícios.
const projeto = (extra = {}) => ({
  id: 67580, nome: 'Cliente Teste', funil: '04. FUNIL DE VENDAS SOLAR 🏆', etapa: 'PROPOSTA CRIADA',
  dataInclusao: '2026-10-23T08:20:30.338-03:00', dataUltimaAtualizacao: '2026-10-29T13:48:31.64-03:00',
  dataEntradaStatus: '2026-10-30T20:00:00-03:00', cidade: 'Cidade Teste', estado: 'SP',
  valorVenda: 0, valorPrePropostaAceita: 14463.4, ...extra,
})

const venda = (extra = {}) => ({
  id: 3, nome: 'Venda Teste', vendedor: 'Vendedora Teste', valorTotal: 49049.13, valorComissao: 0,
  dataVenda: '2023-07-25T14:17:04.455', cicloVenda: 7, origemNome: 'Agente Indicador ', statusNome: 'Pendencia Engrenharia',
  statusCor: '#15803D', cidade: 'Cidade Teste', estado: 'SP', bairro: 'Bairro', fornecedor: 'X', placa: null, inversor: null,
  lucro: null, lucroServico: null, ...extra,
})

test('formato: as listas têm exatamente os campos dos arquivos de docs/', () => {
  assert.deepEqual(Object.keys(cardDoProjeto(projeto(), { agora: AGORA, prazos: PRAZOS })), CAMPOS.cards)
  assert.deepEqual(Object.keys(engResumoDoProjeto(projeto({ funil: '10. HOMOLOGAÇÃO', etapa: 'PIETA_CRIACAO DO PROJETO' }), { agora: AGORA })), CAMPOS.eng)
  assert.deepEqual(Object.keys(saleDaVenda(venda())), camposAtuais('sales'))
})

test('formato: confere com os arquivos de docs/ quando estão presentes (amostra local, não versionada)', (t) => {
  const arquivos = { cards: 'docs/data_cards.json', eng: 'docs/data_eng_resumo.json', sales: 'docs/data_sales.json' }
  for (const [nome, caminho] of Object.entries(arquivos)) {
    if (!fs.existsSync(caminho)) { t.diagnostic(`${caminho} ausente: conferência pulada`); continue }
    const [primeiro] = JSON.parse(fs.readFileSync(caminho, 'utf8'))
    assert.deepEqual(Object.keys(primeiro), CAMPOS[nome], caminho)
  }
})

test('card: datas sem fuso, ano/mês da abertura, valor da proposta aceita, dias no status e atraso pelo prazo da etapa', () => {
  const c = cardDoProjeto(projeto(), { agora: AGORA, prazos: PRAZOS })
  assert.equal(c.codigo, 67580)
  assert.equal(c.dataAbertura, '2026-10-23T08:20:30.338')
  assert.equal(c.dataAtualizacao, '2026-10-29T13:48:31.64')
  assert.equal(c.ano, 2026)
  assert.equal(c.mes, 10)
  assert.equal(c.uf, 'SP')
  assert.equal(c.valor, 14463.4)
  assert.equal(c.diasFluxo, 3)
  assert.ok(Math.abs(c.atraso - (3 - 0.208)) < 1e-9)
})

test('card: venda tem prioridade no valor; sem data de status ou sem prazo, diasFluxo/atraso ficam null', () => {
  assert.equal(cardDoProjeto(projeto({ valorVenda: 20000 })).valor, 20000)
  assert.equal(cardDoProjeto(projeto({ valorVenda: null, valorPrePropostaAceita: null })).valor, 0)
  const semData = cardDoProjeto(projeto({ dataEntradaStatus: null }), { agora: AGORA, prazos: PRAZOS })
  assert.equal(semData.diasFluxo, null)
  assert.equal(semData.atraso, null)
  const semPrazo = cardDoProjeto(projeto({ etapa: 'ETAPA NOVA' }), { agora: AGORA, prazos: PRAZOS })
  assert.equal(semPrazo.diasFluxo, 3)
  assert.equal(semPrazo.atraso, null)
  assert.equal(cardDoProjeto(projeto(), { agora: Date.parse('2026-10-30T21:00:00-03:00'), prazos: PRAZOS }).atraso, 0)
})

test('chave da etapa e número do funil', () => {
  assert.equal(numeroFunil('04. FUNIL DE VENDAS SOLAR 🏆'), '04')
  assert.equal(numeroFunil('GRUPOS GRONERZAP'), null)
  assert.equal(chaveEtapa('01. FUNIL OUTBOUND 🎯', 'Prospecção'), '01|PROSPECCAO')
  assert.equal(chaveEtapa('GRUPOS GRONERZAP', 'Novo'), 'GRUPOS GRONERZAP|NOVO')
  assert.equal(dataSemFuso('2026-10-31T21:24:39.56-03:00'), '2026-10-31T21:24:39.56')
  assert.deepEqual(anoMes(null), { ano: null, mes: null })
})

test('resumo da engenharia: só funis 08-14, etapa na grafia do painel, tempo do card e atraso 0/1', () => {
  assert.equal(engResumoDoProjeto(projeto()), null) // funil 04 fica de fora
  const e = engResumoDoProjeto(projeto({ funil: '10. HOMOLOGAÇÃO', etapa: 'PIETA_CRIACAO DO PROJETO', dataEntradaStatus: '2026-10-26T17:00:00-03:00' }), { agora: AGORA, prazos: PRAZOS })
  assert.equal(e.codigo, '#67580')
  assert.equal(e.funil, '10')
  assert.equal(e.etapa, 'Pieta - Criacao do Projeto')
  assert.equal(e.cliente, null)
  assert.equal(e.tempoCard, '7d 3h 0m')
  assert.equal(e.atraso, 1)
  assert.equal(etapaEngenharia('11', 'DIÁRIO DE OBRA / OBRA ANDAMENTO'), 'Diario de Obra / Obra Andamento')
  assert.equal(etapaEngenharia('11', 'Etapa desconhecida'), 'Etapa desconhecida')
  assert.equal(formatarTempoCard(2.982), '2d 23h 34m')
  assert.equal(formatarTempoCard(null), null)
})

test('listas ordenadas: cards do mais novo, engenharia na ordem de funil e etapa', () => {
  const ps = [
    projeto({ id: 1, funil: '11. INSTALAÇÃO', etapa: 'DOSSIE' }),
    projeto({ id: 2, funil: '08. ENGENHARIA PROJETO', etapa: 'APROVAR PROPOSTA CRIADA' }),
    projeto({ id: 3, funil: '08. ENGENHARIA PROJETO', etapa: 'CRIAR PROJETO->PROPOSTA' }),
  ]
  assert.deepEqual(montarCards(ps, { agora: AGORA }).map((c) => c.codigo), [3, 2, 1])
  assert.deepEqual(montarEngResumo(ps, { agora: AGORA }).map((e) => e.codigo), ['#3', '#2', '#1'])
})

test('engenharia: "Proposta Criada Aprovada" (funil 08) fica fora do resumo e segue nos cards', () => {
  const ps = [
    projeto({ id: 4, funil: '08. ENGENHARIA PROJETO', etapa: 'PROPOSTA CRIADA APROVADA' }),
    projeto({ id: 5, funil: '08. ENGENHARIA PROJETO', etapa: 'CRIAR PROJETO->PROPOSTA' }),
  ]
  assert.deepEqual(montarEngResumo(ps, { agora: AGORA }).map((e) => e.codigo), ['#5'])
  assert.deepEqual(montarCards(ps, { agora: AGORA }).map((c) => c.codigo), [5, 4])
})

test('venda: sem cep/logradouro, origem sem espaço sobrando, negócio pela proposta do projeto', () => {
  const propostas = propostaPorProjeto([
    { projetoId: 10216, aceita: false, dataInclusao: '2023-07-01', projetoTipo: 'Antigo', etapaProjeto: 'x', statusProjeto: 'x' },
    { projetoId: 10216, aceita: true, dataInclusao: '2023-06-01', projetoTipo: '**B2C_Residencial', etapaProjeto: '06. CONTRATO', statusProjeto: 'VENDA REALIZADA' },
  ])
  const s = saleDaVenda(venda({ idNegocio: 10216, cep: '00000-000', logradouro: 'Rua X' }), { propostas, enriquecimento: { 3: { valorProduto: 26533.23, valorServico: 6747.32 } } })
  assert.equal(s.cep, null)
  assert.equal(s.logradouro, null)
  assert.equal(s.origemContato, 'Agente Indicador')
  assert.equal(s.tipoNegocio, '**B2C_Residencial')
  assert.equal(s.etapaNegocio, '06. CONTRATO')
  assert.equal(s.statusNegocio, 'VENDA REALIZADA')
  assert.equal(s.valorProduto, 26533.23)
  assert.equal(s.valorServico, 6747.32)
  assert.equal(s.ano, 2023)
  assert.equal(s.mes, 7)
  assert.equal(s.statusVenda, null)
})

test('venda sem projeto gravado: negócio fica null (lacuna), valores da planilha só como complemento', () => {
  const s = saleDaVenda(venda({ valorProduto: 100 }), { enriquecimento: { 3: { valorProduto: 999 } } })
  assert.equal(s.idNegocio, null)
  assert.equal(s.tipoNegocio, null)
  assert.equal(s.valorProduto, 100)
  assert.deepEqual(montarSales([venda({ id: 9 }), venda({ id: 2 })]).map((x) => x.codigo), [2, 9])
})

test('venda: Status = ÚLTIMO funil do card (entrada mais recente) e todos os funis em que ele está', () => {
  const card = projeto({
    id: 22289, funil: '06. CONTRATO', etapa: 'VENDA REALIZADA',
    fluxos: [
      { funil: '12. POS VENDA CLIENTE', etapa: 'ATENDIMENTO POS VENDA', entradaEm: '2026-03-01T10:00:00-03:00' },
      { funil: '06. CONTRATO', etapa: 'VENDA REALIZADA', entradaEm: '2026-01-10T10:00:00-03:00' },
      { funil: '11. INSTALAÇÃO', etapa: 'AGENDAR INSTALAÇÃO', entradaEm: '2026-11-13T09:30:00-03:00' },
      { funil: '06. CONTRATO', etapa: 'repetido' },
      { funil: '', etapa: 'sem funil' },
    ],
  })
  const [s] = montarSales([venda({ idNegocio: 22289 })], { projetos: [card] })
  // O último movimento manda, mesmo com a posição principal em outro funil
  assert.equal(s.funilAtual, '11. INSTALAÇÃO')
  assert.equal(s.etapaAtual, 'AGENDAR INSTALAÇÃO')
  assert.deepEqual(s.funis, [
    { funil: '06. CONTRATO', etapa: 'VENDA REALIZADA', entradaEm: '2026-01-10T10:00:00' },
    { funil: '11. INSTALAÇÃO', etapa: 'AGENDAR INSTALAÇÃO', entradaEm: '2026-11-13T09:30:00' },
    { funil: '12. POS VENDA CLIENTE', etapa: 'ATENDIMENTO POS VENDA', entradaEm: '2026-03-01T10:00:00' },
  ])
  // Sem data em nenhum funil: posição principal do card
  const [p] = montarSales([venda({ idNegocio: 22289 })], { projetos: [{ ...card, fluxos: [{ funil: '09. COMPRAS', etapa: 'X' }] }] })
  assert.equal(p.funilAtual, '06. CONTRATO')
  // Card não gravado: sem status
  const [x] = montarSales([venda({ idNegocio: 1 })], { projetos: [card] })
  assert.equal(x.funilAtual, null)
  assert.deepEqual(x.funis, [])
})

test('funil de vendas: fase de cada card do funil 04, venda cadastrada, ordem da etapa e valor pela proposta', () => {
  const p = (id, etapa, extra = {}) => projeto({ id, funil: '04. FUNIL DE VENDAS SOLAR 🏆', etapa, fluxos: [{ funil: '04. FUNIL DE VENDAS SOLAR 🏆', etapa, entradaEm: '2026-11-20T10:00:00-03:00' }], vendedorResponsavel: 'Vendedora Teste', tipo: 'Residencial', previsaoFechamento: '2026-12-15T00:00:00-03:00', valorPrePropostaAceita: null, ...extra })
  const projetos = [
    p(1, '** NEGOCIAÇÃO'),
    p(2, 'FOLLOWUP'),
    p(3, 'EMISSÃO CONTRATO + PROCURAÇÃO->'),
    p(4, 'OPORTUNIDADE GANHA'),
    p(5, 'PROPOSTA CRIADA', { valorPrePropostaAceita: 30000 }),
    projeto({ id: 6, funil: '06. CONTRATO', etapa: 'VENDA REALIZADA', fluxos: [{ funil: '06. CONTRATO', etapa: 'VENDA REALIZADA' }] }),
  ]
  const propostas = [
    { projetoId: 1, aceita: false, preco: 10000, dataInclusao: '2026-10-01', projetoTipo: '**B2C_Residencial', kwP: 5 },
    { projetoId: 1, aceita: true, preco: 12000, dataInclusao: '2026-09-01', projetoTipo: '**B2C_Residencial', kwP: 6 },
    { projetoId: 2, aceita: false, preco: 8000, dataInclusao: '2026-10-01', projetoTipo: 'B2B_Igreja', kwP: 4 },
    { projetoId: 2, aceita: false, preco: 9000, dataInclusao: '2026-11-01', projetoTipo: 'B2B_Igreja', kwP: 4.5 },
  ]
  projetos.push(p(7, 'PERDIDO'))
  const comPerdidos = montarFunilVendas(projetos, { propostas, vendas: [{ idNegocio: 3 }] })
  assert.equal(comPerdidos.find((x) => x.codigo === 7).fase, 'perdido')
  // O card de outro funil (6) fica fora
  assert.ok(!comPerdidos.some((x) => x.codigo === 6))
  const todos = comPerdidos.filter((x) => x.fase !== 'perdido')
  assert.deepEqual(todos.map((x) => x.codigo).sort(), [1, 2, 3, 4, 5])
  // Aba Funil 04: os mesmos cards (com perdidos) no formato da lista de vendas, etapa numerada na ordem do funil
  const f04 = indicadores.montarFunil04(projetos, { propostas, vendas: [{ idNegocio: 3 }] })
  assert.deepEqual(f04.map((x) => x.codigo), [1, 2, 3, 4, 5, 7])
  for (const campo of camposAtuais('sales')) assert.ok(campo in f04[0], `campo ${campo}`)
  const c1f = f04.find((x) => x.codigo === 1)
  assert.equal(c1f.valorTotal, 12000)
  assert.equal(c1f.dataVenda, c1f.dataCadastro)
  assert.match(c1f.funilAtual, /^\d{2}\. NEGOCIAÇÃO$/)
  assert.equal(c1f.etapaAtual, 'desde 20/11/2026')
  const num = (id) => Number(f04.find((x) => x.codigo === id).funilAtual.slice(0, 2))
  assert.ok(num(5) < num(1) && num(1) < num(2)) // Proposta Criada < Negociação < Follow-up
  const fase = Object.fromEntries(todos.map((x) => [x.codigo, x.fase]))
  assert.deepEqual(fase, { 1: 'negociacao', 2: 'negociacao', 3: 'ganho', 4: 'ganho', 5: 'negociacao' })
  assert.equal(todos.find((x) => x.codigo === 3).temVenda, true)
  assert.equal(todos.find((x) => x.codigo === 4).temVenda, false) // ganho sem venda cadastrada
  // Ordem das etapas no funil 04: Proposta Criada vem antes de Negociação, que vem antes de Follow-up
  const ordem = Object.fromEntries(todos.map((x) => [x.codigo, x.ordemEtapa]))
  assert.ok(ordem[5] < ordem[1] && ordem[1] < ordem[2])
  // Etapas fora do catálogo ficam junto da equivalente: Dados Básicos logo depois de Nova Oportunidade
  const { ordemEtapaFunilVendas } = indicadores
  assert.ok(ordemEtapaFunilVendas('NOVA OPORTUNIDADE') < ordemEtapaFunilVendas('DADOS BÁSICOS'))
  assert.ok(ordemEtapaFunilVendas('DADOS BÁSICOS') < ordemEtapaFunilVendas('PENDENTE'))
  assert.ok(ordemEtapaFunilVendas('APRESENTAÇÃO PROPOSTA') < ordemEtapaFunilVendas('PROPOSTA APRES. - EXPERT'))
  assert.ok(ordemEtapaFunilVendas('PROPOSTA APRES. - EXPERT') < ordemEtapaFunilVendas('** NEGOCIAÇÃO'))
  assert.ok(ordemEtapaFunilVendas('EMISSÃO CONTRATO + PROCURAÇÃO->') < ordemEtapaFunilVendas('OPORTUNIDADE GANHA'))
  assert.ok(ordemEtapaFunilVendas('OPORTUNIDADE GANHA') < ordemEtapaFunilVendas('PERDIDO'))
  const f = todos.filter((x) => x.fase === 'negociacao')
  assert.deepEqual(f.map((x) => x.codigo), [5, 1, 2]) // maior valor primeiro
  const [c5, c1, c2] = f
  assert.equal(c1.valorProposta, 12000)
  assert.equal(c1.aprovada, true)
  assert.equal(c1.kwp, 6)
  assert.equal(c1.etapa, '** NEGOCIAÇÃO')
  assert.equal(c1.previsaoFechamento, '2026-12-15')
  assert.equal(c2.valorProposta, 9000) // sem aceita: a última proposta
  assert.equal(c2.aprovada, false)
  assert.equal(c2.tipoNegocio, 'B2B_Igreja')
  assert.equal(c5.valorProposta, 30000) // sem proposta: valor gravado no card
  assert.equal(c5.aprovada, false) // valor no card não quer dizer proposta aceita
})

test('mapVenda guarda o projeto e os valores da venda para o painel (sem campo novo, null)', () => {
  const r = mapVenda({ id: 5, nome: 'N', vendedor: 'V', valorTotal: 10, projetoId: 77, valorEntrada: 2, valorFinanciamento: 8, dataInclusao: '2026-01-02T10:00:00' }, {})
  assert.equal(r.idNegocio, 77)
  assert.equal(r.valorEntrada, 2)
  assert.equal(r.valorFinanciado, 8)
  assert.equal(r.dataCadastro, '2026-01-02T10:00:00-03:00')
  const vazio = mapVenda({ id: 6, valorTotal: 1 }, {})
  assert.equal(vazio.idNegocio, null)
  assert.equal(vazio.valorEntrada, null)
  assert.equal(vazio.dataCadastro, null)
})

test('meta: valida vendedor conhecido, ano, id e 12 meses', () => {
  const ok = validarMeta('vendedora_teste_2026', { vendedor: 'Vendedora Teste', ano: 2026, valorMinimo: Array(12).fill(1000), valorPrevisto: Array(12).fill('2000') }, ['Vendedora Teste'])
  assert.equal(ok.valorPrevisto[0], 2000)
  assert.equal(slugVendedor('João da Silva'), 'joao_da_silva')
  const corpo = { vendedor: 'Vendedora Teste', ano: 2026, valorMinimo: Array(12).fill(0), valorPrevisto: Array(12).fill(0) }
  assert.throws(() => validarMeta('vendedora_teste_2026', corpo, []), /não encontrado/)
  assert.throws(() => validarMeta('outro_2026', corpo, ['Vendedora Teste']), /não corresponde/)
  assert.throws(() => validarMeta('vendedora_teste_2026', { ...corpo, valorMinimo: [1] }, ['Vendedora Teste']), /12 meses/)
  assert.throws(() => validarMeta('vendedora_teste_2026', { ...corpo, valorMinimo: Array(12).fill(-1) }, ['Vendedora Teste']), /inválido/)
  assert.throws(() => validarMeta('../x', corpo, ['Vendedora Teste']), /inválido/)
})

// ─── Rotas, com o Neon simulado (nenhuma chamada externa) ────────────────────

function pgFalso() {
  const linhas = new Map()
  return {
    linhas,
    async rows(_sql, [chave]) { return linhas.has(chave) ? [{ dados: linhas.get(chave) }] : [] },
    async upsert(itens) { for (const i of itens) { assert.equal(i.tipo, 'config'); assert.equal(i.entidade, 'vendas'); linhas.set(i.chave, i.dados) } },
  }
}

async function servidor(opcoes) {
  const app = express()
  app.use(express.json())
  app.use('/api/indicadores', createIndicadoresRouter(opcoes))
  const srv = http.createServer(app)
  await new Promise((r) => srv.listen(0, r))
  const base = `http://127.0.0.1:${srv.address().port}/api/indicadores`
  return { base, fechar: () => new Promise((r) => srv.close(r)) }
}

test('rotas: listas no formato dos arquivos, lidas só do armazenamento; banco vazio devolve listas vazias com aviso', async () => {
  const lidas = []
  const dados = {
    projetos: { items: [projeto(), projeto({ id: 2, funil: '10. HOMOLOGAÇÃO', etapa: 'PIETA_CRIACAO DO PROJETO' })], sync: { finishedAt: '2026-11-02T10:00:00Z' } },
    vendas: { items: [venda({ idNegocio: 10216 })], sync: { finishedAt: '2026-11-09T07:13:15Z' } },
    propostas: { items: [{ projetoId: 10216, aceita: true, projetoTipo: 'Igreja' }] },
  }
  const { base, fechar } = await servidor({ carregar: async (e) => { lidas.push(e); return dados[e] ?? null }, pg: () => pgFalso(), prazos: PRAZOS, agora: () => AGORA })
  try {
    const cards = await (await fetch(`${base}/cards`)).json()
    assert.equal(cards.length, 2)
    assert.deepEqual(Object.keys(cards[0]), CAMPOS.cards)
    const eng = await (await fetch(`${base}/eng-resumo`)).json()
    assert.deepEqual(eng.map((e) => e.codigo), ['#2'])
    const sales = await (await fetch(`${base}/sales`)).json()
    assert.equal(sales[0].tipoNegocio, 'Igreja')
    assert.equal(sales[0].cep, null)
    const status = await (await fetch(`${base}/status`)).json()
    assert.equal(status.fonte, 'neon')
    assert.equal(status.aviso, null)
    assert.equal(status.sales.atualizadoEm, '2026-11-09T07:13:15Z')
    assert.ok(status.sales.lacunas.some((l) => l.campo === 'cep/logradouro'))
    assert.deepEqual([...new Set(lidas)].sort(), ['projetos', 'propostas', 'vendas'])
  } finally { await fechar() }

  const vazio = await servidor({ carregar: async () => null, pg: () => null })
  try {
    assert.deepEqual(await (await fetch(`${vazio.base}/cards`)).json(), [])
    const status = await (await fetch(`${vazio.base}/status`)).json()
    assert.match(status.aviso, /Ainda não há projetos/)
    assert.equal((await fetch(`${vazio.base}/metas/vendedora_teste_2026`)).status, 503)
  } finally { await vazio.fechar() }
})

test('rotas: metas gravadas na tabela única (config/vendas) e protegidas por METAS_TOKEN quando definido', async () => {
  const pg = pgFalso()
  const dados = { vendas: { items: [venda()] } }
  const { base, fechar } = await servidor({ carregar: async (e) => dados[e] ?? null, pg: () => pg })
  const corpo = { vendedor: 'Vendedora Teste', ano: 2026, valorMinimo: Array(12).fill(1), valorPrevisto: Array(12).fill(2) }
  const put = (headers = {}) => fetch(`${base}/metas/vendedora_teste_2026`, { method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(corpo) })
  const anterior = process.env.METAS_TOKEN
  try {
    delete process.env.METAS_TOKEN
    let r = await (await fetch(`${base}/metas/vendedora_teste_2026`)).json()
    assert.equal(r.existe, false)
    assert.equal((await put()).status, 200)
    assert.ok(pg.linhas.has('meta:vendedora_teste_2026'))
    r = await (await fetch(`${base}/metas/vendedora_teste_2026`)).json()
    assert.equal(r.existe, true)
    assert.deepEqual(r.dados.valorPrevisto, Array(12).fill(2))
    assert.equal((await fetch(`${base}/metas/x..y`)).status, 400)

    process.env.METAS_TOKEN = 'segredo-teste'
    assert.equal((await put()).status, 401)
    assert.equal((await put({ 'X-Metas-Token': 'segredo-teste' })).status, 200)
  } finally {
    if (anterior === undefined) delete process.env.METAS_TOKEN
    else process.env.METAS_TOKEN = anterior
    await fechar()
  }
})

test('um card em vários funis vira uma linha por funil, com tempo e atraso do próprio funil', async () => {
  const { fluxosDoProjeto } = await import('../server/mappers.js')
  const { montarCards } = await import('../server/indicadores.js')
  const p = {
    statusAtuais: [{ id: 136, nome: 'ATENDIMENTO POS VENDA', etapaId: 25 }, { id: 354, nome: 'VENDA REALIZADA', etapaId: 7 }],
    etapasAtuais: [{ id: 25, nome: '12. POS VENDA CLIENTE' }, { id: 7, nome: '06. CONTRATO' }],
    contadoresFluxo: [
      { etapaId: 7, statusId: 354, entradaColunaEm: '2026-05-19T18:58:06', tempoFluxoMinutos: 2880, atrasoFluxoMinutos: 1440 },
      { etapaId: 25, statusId: 136, entradaColunaEm: '2023-07-23T18:23:08', tempoFluxoMinutos: 0, atrasoFluxoMinutos: 0 },
    ],
  }
  const fluxos = fluxosDoProjeto(p)
  assert.equal(fluxos.length, 2)
  // O tempo vem da entrada na etapa (entradaColunaEm), não do contador do funil: 2 dias depois de 19/05 18:58 (-03:00).
  const cards = montarCards([{ id: 1, nome: 'X', funil: '06. CONTRATO', etapa: 'VENDA REALIZADA', fluxos }], { agora: Date.parse('2026-05-21T21:58:06Z') })
  assert.equal(cards.length, 2)
  const contrato = cards.find((c) => c.funil === '06. CONTRATO')
  assert.ok(Math.abs(contrato.diasFluxo - 2) < 0.01)
  assert.equal(contrato.atraso, 1)
  assert.equal(cards.find((c) => c.funil === '12. POS VENDA CLIENTE').atraso, 0)
})

test('card com posição principal num funil e posições atuais em outro conta nos dois (como o quadro de funis do Groner)', async () => {
  const { fluxosDoProjeto } = await import('../server/mappers.js')
  const { montarCards } = await import('../server/indicadores.js')
  // Caso real (card 67451): principal 01. OUTBOUND / PROSPECÇÃO; atual só 03. INBOUND / GRONERZAP.
  const p = {
    id: 67451, etapa: '01. FUNIL OUTBOUND 🎯', etapaId: 15, status: { id: 173, nome: 'PROSPECÇÃO ', etapaId: 15 }, statusId: 173,
    statusAtuais: [{ projetoId: 67451, etapaId: 35, statusId: 225, nome: 'GRONERZAP ' }],
    etapasAtuais: [{ id: 35, nome: '03. FUNIL INBOUND' }],
    contadoresFluxo: [
      { etapaId: 35, statusId: 225, entradaColunaEm: '2026-10-16T10:00:00', tempoFluxoMinutos: 100, atrasoFluxoMinutos: 0 },
      { etapaId: 15, statusId: 173, entradaColunaEm: '2026-10-15T09:00:00', tempoFluxoMinutos: 5000, atrasoFluxoMinutos: 3000 },
    ],
  }
  const fluxos = fluxosDoProjeto(p)
  assert.deepEqual(fluxos.map((x) => x.funil), ['03. FUNIL INBOUND', '01. FUNIL OUTBOUND 🎯'])
  assert.equal(fluxos[1].etapa, 'PROSPECÇÃO')
  assert.equal(fluxos[1].tempoMin, 5000) // tempo e atraso vêm do contador do funil principal
  assert.equal(fluxos[1].atrasoMin, 3000)

  const linhas = montarCards([{ id: 67451, nome: 'X', fluxos }], { agora: Date.parse('2026-11-11T12:00:00Z'), prazos: {} })
  assert.equal(linhas.length, 2)
  assert.deepEqual(linhas.map((l) => l.funil).sort(), ['01. FUNIL OUTBOUND 🎯', '03. FUNIL INBOUND'])

  // Principal já presente na lista atual: não duplica.
  const igual = fluxosDoProjeto({
    ...p, etapa: '03. FUNIL INBOUND', etapaId: 35, status: { id: 225, nome: 'GRONERZAP ', etapaId: 35 }, statusId: 225,
  })
  assert.equal(igual.length, 1)

  // Sem posições atuais (lista vazia): o funil principal passa a ser a única linha, com o tempo dele.
  const so = fluxosDoProjeto({
    id: 20747, etapa: '01. FUNIL OUTBOUND 🎯', etapaId: 15, status: { id: 355, nome: 'DESQUALIFICADO 1', etapaId: 15 }, statusId: 355,
    statusAtuais: [], etapasAtuais: [], contadoresFluxo: [{ etapaId: 15, statusId: 355, tempoFluxoMinutos: 11302, atrasoFluxoMinutos: 0 }],
  })
  assert.deepEqual(so.map((x) => [x.funil, x.etapa, x.tempoMin]), [['01. FUNIL OUTBOUND 🎯', 'DESQUALIFICADO 1', 11302]])

  // Card sem funil nenhum (etapa vazia): nenhuma linha de fluxo (o card continua com a linha única de sempre).
  assert.deepEqual(fluxosDoProjeto({ id: 67408, statusAtuais: [], etapasAtuais: [] }), [])
})
