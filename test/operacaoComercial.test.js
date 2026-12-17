import test from 'node:test'
import assert from 'node:assert/strict'
import { canalDaOrigem, montarOperacaoComercial, nomeDoCard, segmentoDe } from '../server/operacaoComercial.js'

test('operação comercial: canal e segmento', () => {
  assert.equal(canalDaOrigem('Prospecção de Campo'), 'Outbound (campo)')
  assert.equal(canalDaOrigem('ICF_Expert'), 'Experts/Parceiros')
  assert.equal(canalDaOrigem('Parceiro Comercial '), 'Experts/Parceiros')
  assert.equal(canalDaOrigem('Meta Ads GronerZAP'), 'Inbound digital')
  assert.equal(canalDaOrigem('Agente Indicador'), 'Indicação')
  assert.equal(canalDaOrigem('Feira ReefDay'), 'Eventos')
  assert.equal(canalDaOrigem(null), 'Outros')
  assert.equal(segmentoDe('**B2C_Residencial', 'PF'), 'B2C')
  assert.equal(segmentoDe('**B2B - Projetos Usina Até 75 kwp', 'PF'), 'B2B')
  assert.equal(segmentoDe(null, 'PJ'), 'B2B')
})

test('operação comercial: marcas do funil por card, sem nome do cliente', () => {
  // Cards fictícios.
  const projetos = [
    { id: 1, nome: 'Cliente A', dataInclusao: '2026-03-10T10:00:00', origemLead: 'Prospecção de Campo', tipo: 'Industrial', funil: '01. FUNIL OUTBOUND', etapa: 'PROSPECÇÃO', vendedorResponsavel: 'V1' },
    { id: 2, nome: 'Cliente B', dataInclusao: '2026-03-12T10:00:00', origemLead: 'Prospecção de Campo', tipo: 'Industrial', funil: '01. FUNIL OUTBOUND', etapa: 'Dia 1 - QUEBRANDO INÉCIA', vendedorResponsavel: 'V1' },
    { id: 3, nome: 'Cliente C', dataInclusao: '2026-04-01T10:00:00', origemLead: 'ICF_Expert', tipo: '**B2C_Residencial', funil: '04. FUNIL DE VENDAS SOLAR', etapa: '** NEGOCIAÇÃO', vendedorResponsavel: 'V2',
      historicoStatus: [{ statusNovo: 'AGENDAR APRESENTAÇÃO', statusAnterior: 'NOVA OPORTUNIDADE' }] },
    { id: 4, nome: 'Cliente D - 12', dataInclusao: '2026-04-05T10:00:00', origemLead: 'Agente Indicador', tipo: '**B2C_Residencial', funil: '06. CONTRATO', etapa: 'VENDA REALIZADA', vendedorResponsavel: 'V2',
      fluxos: [{ funil: '14. MANUTENÇÃO - Pós Venda' }] },
    { id: 5, nome: 'Cliente E', dataInclusao: '2026-05-01T10:00:00', origemLead: 'Meta Ads GronerZAP', tipo: '**B2C_Residencial', funil: '22. PERDAS', etapa: 'FECHOU COM CONCORRENTE', vendedorResponsavel: 'V2' },
    { id: 6, nome: 'RH', dataInclusao: '2026-05-01T10:00:00', origemLead: 'Contratação', tipo: '*RH Contratação', funil: '20. RH-CONTRATAÇÃO', etapa: 'X' },
  ]
  const propostas = [
    { projetoId: 3, dataInclusao: '2026-04-11T09:00:00', preco: 30000, aceita: false },
    { projetoId: 4, dataInclusao: '2026-04-15T09:00:00', preco: 20000, aceita: true },
  ]
  const vendas = [{ idNegocio: 4, dataVenda: '2026-05-05T12:00:00', valorTotal: 21000 }]
  const { linhas, excluidos } = montarOperacaoComercial(projetos, propostas, vendas)
  assert.equal(excluidos.rh, 1)
  assert.equal(linhas.length, 5)
  const [a, b, c, d, e] = linhas
  assert.equal(a.ct, undefined) // na fila de entrada: não contatado
  assert.equal(b.ct, 1); assert.equal(b.r, undefined); assert.equal(b.cad, 'OUT D1 · Quebrando a inércia')
  assert.equal(c.q, 1); assert.equal(c.p, 1); assert.equal(c.ag, 1); assert.equal(c.neg, 1); assert.equal(c.vp, 30000); assert.equal(c.dp, 10); assert.equal(c.mp, '2026-04')
  assert.equal(d.vd, 1); assert.equal(d.vv, 21000); assert.equal(d.dv, 30); assert.equal(d.mv, '2026-05'); assert.equal(d.ade, 1); assert.equal(d.neg, undefined)
  assert.equal(e.pd, 1); assert.equal(e.mo, 'FECHOU COM CONCORRENTE'); assert.equal(e.c, 'Tráfego Pago')
  assert.ok(!JSON.stringify(linhas).includes('Cliente'))
})

test('operação comercial: data de cada acontecimento (dia de Brasília) para a visão por semana e por dia', () => {
  // Card fictício: entrou, foi contatado, agendou, recebeu proposta e virou venda.
  const projetos = [
    { id: 10, nome: 'X', dataInclusao: '2026-12-01T22:30:00-03:00', origemLead: 'Prospecção de Campo', tipo: 'Industrial', funil: '06. CONTRATO', etapa: 'VENDA REALIZADA', vendedorResponsavel: 'V1',
      historicoStatus: [
        { statusAnterior: 'PROSPECÇÃO', statusNovo: 'Dia 1 - QUEBRANDO INÉCIA', em: '2026-12-02T02:00:00.000Z' }, // 01/12 23h em Brasília
        { statusAnterior: 'Dia 1 - QUEBRANDO INÉCIA', statusNovo: 'AGENDAR APRESENTAÇÃO', em: '2026-12-03T15:00:00.000Z' },
      ] },
    { id: 11, nome: 'Y', dataInclusao: '2026-12-05T08:00:00-03:00', origemLead: 'Meta Ads', funil: '22. PERDAS', etapa: 'SEM INTERESSE - PERDIDO', dataEntradaStatus: '2026-12-09T10:00:00-03:00' },
  ]
  const propostas = [{ projetoId: 10, dataInclusao: '2026-12-04T09:00:00-03:00', preco: 50000 }]
  const vendas = [{ idNegocio: 10, dataVenda: '2026-12-10T12:00:00-03:00', valorTotal: 52000 }]
  const { linhas, historicoDesde } = montarOperacaoComercial(projetos, propostas, vendas)
  const [a, b] = linhas
  assert.equal(a.d, '2026-12-01')
  assert.equal(a.dc, '2026-12-01')
  assert.equal(a.dg, '2026-12-03')
  assert.equal(a.dpp, '2026-12-04')
  assert.equal(a.dq, '2026-12-04')
  assert.equal(a.dvv, '2026-12-10')
  assert.equal(b.dl, '2026-12-09')
  assert.equal(b.dc, undefined)
  assert.equal(historicoDesde, '2026-12-01')
})

test('operação comercial: código e origem na linha; nome, etapa e funil só na lista de cards', () => {
  const projetos = [{ id: 7, nome: 'Fulano - 3', dataInclusao: '2026-12-02T10:00:00-03:00', origemLead: 'ICF_Expert', funil: '04. FUNIL DE VENDAS SOLAR', etapa: 'NEGOCIAÇÃO', previsaoFechamento: '2026-12-20T00:00:00' }]
  const { linhas, cards } = montarOperacaoComercial(projetos, [], [])
  assert.equal(linhas[0].id, 7)
  assert.equal(linhas[0].o, 'ICF_Expert')
  assert.ok(!JSON.stringify(linhas).includes('Fulano'))
  assert.deepEqual(cards, [[7, 'Fulano - 3', 'NEGOCIAÇÃO', '04. FUNIL DE VENDAS SOLAR', '2026-12-20']])
})

test('operação comercial: card salvo com telefone ou e-mail no nome não mostra o contato', () => {
  assert.equal(nomeDoCard('5511999990000'), '(contato sem nome)')
  assert.equal(nomeDoCard('+55 (11) 99999-0000'), '(contato sem nome)')
  assert.equal(nomeDoCard('fulano@exemplo.com'), '(contato sem nome)')
  assert.equal(nomeDoCard('Padaria Central - 2'), 'Padaria Central - 2')
  assert.equal(nomeDoCard(''), null)
})
