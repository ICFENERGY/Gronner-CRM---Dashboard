import test from 'node:test'
import assert from 'node:assert/strict'
import { montarPropostasEngenharia } from '../server/propostasEngenharia.js'
import { mapProposta } from '../server/mappers.js'

// Dados fictícios.
const bruta = {
  id: 501, dataInclusao: '2026-11-17T10:22:33.123', projeto: 'Cliente Teste', projetoId: 9001, projetoTipo: '**B2C_Residencial',
  statusProjeto: 'PROPOSTA CRIADA', etapaProjeto: '04. FUNIL DE VENDAS SOLAR', aceita: false, modelo: 'Proposta ICF Energy ATUAL',
  leadEmail: 'x@exemplo.com', leadCelular: '000', usuario: { nome: ' Engenheira Teste ', senha: 'nunca' },
  simulacao: { kwP: 6.2, preco: 30000, valorProduto: 20000, valorServico: 10000, valorDokWh: 1.25, inversor: ' INVERSOR X 6KW ', placaNome: 'MODULO Y 620W', quantidadePlacas: 10, quantidadeInversores: 1 },
}

test('mapProposta guarda valores e kit da simulação, sem contato do cliente', () => {
  const m = mapProposta(bruta)
  assert.equal(m.valorProduto, 20000)
  assert.equal(m.valorServico, 10000)
  assert.equal(m.valorDokWh, 1.25)
  assert.equal(m.inversor, 'INVERSOR X 6KW')
  assert.equal(m.placaNome, 'MODULO Y 620W')
  assert.equal(m.quantidadePlacas, 10)
  assert.equal(m.vendedorNome, 'Engenheira Teste')
  assert.ok(!('leadCelular' in m))
})

test('propostas da engenharia: engenheiro = quem criou, vendedor/cidade do card, tipo exatamente como vem', () => {
  const projetos = [{ id: 9001, nome: 'Cliente Teste', vendedorResponsavel: 'Vendedor Teste', cidade: 'Cidade Teste', estado: 'SP' }]
  const outra = mapProposta({ ...bruta, id: 502, dataInclusao: '2026-11-18T08:00:00', projetoId: 777, simulacao: { preco: 5000 } })
  const [nova, velha] = montarPropostasEngenharia([mapProposta(bruta), outra], projetos)
  assert.equal(nova.codigo, 502) // mais nova primeiro
  assert.equal(nova.vendedor, null) // card não gravado
  assert.equal(nova.valorProduto, null) // proposta sem o campo: null, não zero
  assert.equal(velha.codigo, 501)
  assert.equal(velha.data, '2026-11-17')
  assert.equal(velha.engenheiro, 'Engenheira Teste')
  assert.equal(velha.vendedor, 'Vendedor Teste')
  assert.equal(velha.cidade, 'Cidade Teste')
  assert.equal(velha.uf, 'SP')
  assert.equal(velha.tipoNegocio, '**B2C_Residencial')
  assert.equal(velha.valorTotal, 30000)
  assert.equal(velha.valorKwh, 1.25)
  assert.equal(velha.qtdPlacas, 10)
})
