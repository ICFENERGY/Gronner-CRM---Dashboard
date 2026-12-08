import test from 'node:test'
import assert from 'node:assert/strict'
import { contato, gerarExtratoXlsx, montarLinhasExtrato } from '../server/extratoFunil.js'

// Dados fictícios, no formato de montarFunilVendas.
const card = (extra) => ({ codigo: 1, nome: 'Cliente A', vendedor: 'Vendedora Um', etapa: 'FOLLOWUP', dataAbertura: '2026-10-01T09:00:00',
  previsaoFechamento: '2026-11-20', dataAceite: '2026-11-10T15:00:00', valorKwh: 1.2, valorProposta: 10000, ...extra })

test('extrato: Total por vendedor e cards, no modelo do Power BI', () => {
  const linhas = montarLinhasExtrato([
    card({ codigo: 10 }),
    card({ codigo: 12, nome: 'Cliente A - 12', etapa: '** NEGOCIAÇÃO', valorKwh: 0.8, valorProposta: 30000, dataAbertura: '2026-09-01', previsaoFechamento: '2026-12-15', dataAceite: null }),
    card({ codigo: 5, nome: 'Cliente B', vendedor: 'Alberto', previsaoFechamento: null, dataAceite: null, valorKwh: null }),
  ])
  assert.deepEqual(linhas.map((l) => [l.tipo, l.codigoNome]), [
    ['total', 'Total'], ['card', '5 | Cliente B'],
    ['total', 'Total'], ['card', '12 | Cliente A - 12'], ['card', '10 | Cliente A'],
    ['total', 'Total geral'],
  ])
  const total = linhas[2]
  assert.equal(total.vendedor, 'Vendedora Um')
  assert.equal(total.status, '** NEGOCIAÇÃO') // primeiro em ordem alfabética
  assert.equal(total.cadastro.toISOString().slice(0, 10), '2026-09-01') // mais antiga
  assert.equal(total.previsao.toISOString().slice(0, 10), '2026-12-15') // mais recente
  assert.equal(total.kwh, 2)
  assert.equal(total.valor, 40000)
  assert.equal(total.cards, 2)
  assert.equal(total.contatos, 1) // "Cliente A" e "Cliente A - 12" são o mesmo contato
  assert.equal(total.ticket, 20000)
  const c10 = linhas[4]
  // Cadastro e previsão pelo dia; aceite com a hora (10/11 15:00): 40,625 + 9,375 = 50
  assert.equal(c10.diasAceite, 40.625)
  assert.equal(c10.aceiteFechamento, 9.375)
  assert.equal(c10.diasFechamento, 50)
  assert.equal(linhas[1].diasFechamento, null) // sem previsão: vazio
  assert.equal(linhas.at(-1).cards, 3)
  assert.equal(contato('NADIA MIRIAM CARDOSO - 12'), contato('Nádia Miriam Cardoso'))
})

test('extrato: gera um .xlsx', async () => {
  const buf = await gerarExtratoXlsx(montarLinhasExtrato([card({ codigo: 7 })]))
  assert.equal(buf.subarray(0, 2).toString(), 'PK') // arquivo zip (xlsx)
  assert.ok(buf.length > 1000)
})
