import test from 'node:test'
import assert from 'node:assert/strict'
import { ETAPAS_FUNIL_08, montarPropostasEngenharia } from '../server/propostasEngenharia.js'
import { mapProposta } from '../server/mappers.js'

// Dados fictícios.
const bruta = {
  id: 501, dataInclusao: '2026-11-17T10:22:33.123', projeto: 'Cliente Teste', projetoId: 9001, projetoTipo: '**B2C_Residencial',
  statusProjeto: 'PROPOSTA CRIADA', etapaProjeto: '04. FUNIL DE VENDAS SOLAR', aceita: false, modelo: 'Proposta ICF Energy ATUAL',
  leadEmail: 'x@exemplo.com', leadCelular: '000', usuario: { nome: ' Engenheira Teste ', senha: 'nunca' },
  simulacao: { kwP: 6.2, preco: 30000, valorProduto: 20000, valorServico: 10000, valorDokWh: 1.25, inversor: ' INVERSOR X 6KW ', placaNome: 'MODULO Y 620W', quantidadePlacas: 10, quantidadeInversores: 1 },
}

test('etapas do funil 08: as sete do catálogo, sem a linha separadora', () => {
  assert.deepEqual(ETAPAS_FUNIL_08, ['CRIAR PROJETO->PROPOSTA', 'PENDÊNCIAS TÉCNICAS->PROJETOS', 'APROVAR PROPOSTA CRIADA', 'PROPOSTA CRIADA APROVADA',
    'CONFERENCIA TÉCNICA - VENDA', 'PENDENCIA TECNICA - VENDA', 'APROVAÇÃO TECNICA - VENDA'])
})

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
  const f08 = (etapa) => [{ funil: '04. FUNIL DE VENDAS SOLAR', etapa: 'PROPOSTA CRIADA' }, { funil: '08. ENGENHARIA PROJETO', etapa }]
  const projetos = [
    { id: 9001, nome: 'Cliente Teste', vendedorResponsavel: 'Vendedor Teste', cidade: 'Cidade Teste', estado: 'SP', fluxos: f08('PROPOSTA CRIADA APROVADA') },
    { id: 9002, nome: 'Outro', vendedorResponsavel: 'V2', fluxos: f08('CRIAR PROJETO->PROPOSTA') },
    { id: 9003, nome: 'Fora do 08', fluxos: [{ funil: '04. FUNIL DE VENDAS SOLAR', etapa: 'NEGOCIAÇÃO' }] },
    { id: 9004, nome: 'Etapa fora da lista', fluxos: f08('CRIAR ABORDAGEM') },
  ]
  const outra = mapProposta({ ...bruta, id: 502, dataInclusao: '2026-11-18T08:00:00', projetoId: 9002, simulacao: { preco: 5000 } })
  const semCard = mapProposta({ ...bruta, id: 503, projetoId: 777 })
  const fora = mapProposta({ ...bruta, id: 504, projetoId: 9003 })
  const abordagem = mapProposta({ ...bruta, id: 505, projetoId: 9004 })
  const lista = montarPropostasEngenharia([mapProposta(bruta), outra, semCard, fora, abordagem], projetos)
  // Só as propostas de cards no funil 08, nas etapas do catálogo
  assert.deepEqual(lista.map((x) => x.codigo), [502, 501])
  const [nova, velha] = lista
  assert.equal(nova.status, 'CRIAR PROJETO->PROPOSTA')
  assert.equal(velha.status, 'PROPOSTA CRIADA APROVADA')
  assert.ok(nova.ordemStatus < velha.ordemStatus) // ordem do funil 08
  assert.equal(velha.statusGroner, 'PROPOSTA CRIADA')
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
