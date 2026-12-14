import test from 'node:test'
import assert from 'node:assert/strict'
import { chaveTexto, localizar, montarMapaRegional, turma, ufDoEstado } from '../server/mapaRegional.js'

test('mapa regional: estado com erro de digitação vira UF', () => {
  assert.equal(ufDoEstado('São Paulo'), 'SP')
  assert.equal(ufDoEstado('Rio de janeiro'), 'RJ')
  assert.equal(ufDoEstado('Pernanbuco'), 'PE')
  assert.equal(ufDoEstado('Espirito Santo'), 'ES')
  assert.equal(ufDoEstado('SC'), 'SC')
  assert.equal(ufDoEstado(''), null)
})

test('mapa regional: acha a cidade pelo nome dentro da UF (sem acento, sem hífen)', () => {
  const sp = localizar('Sao Paulo', 'SP')
  assert.equal(sp.nome, 'São Paulo'); assert.equal(sp.aprox, false)
  assert.equal(localizar('Xangrilá', 'RS').nome, 'Xangri-lá')
  assert.equal(localizar('Brasilia', null).uf, 'DF')
  const bairro = localizar('Barra da Tijuca', 'RJ')
  assert.equal(bairro.aprox, true); assert.equal(bairro.nome, null); assert.equal(bairro.uf, 'RJ')
  assert.equal(localizar('Pendente', null), null)
})

test('mapa regional: turmas e chaves', () => {
  assert.equal(turma('16.0'), '16'); assert.equal(turma('Piscina 1.0'), 'Piscina 1'); assert.equal(turma(''), null)
  assert.equal(chaveTexto('  Água  Boa! '), 'agua boa')
})

test('mapa regional: monta grupos sem dados pessoais', () => {
  // Planilha fictícia, no formato da aba "Expert Licenciados Adesão Geral".
  const linhas = [
    ['NOME', 'E-MAIL', 'DDD TELEFONE', 'CIDADE', 'ESTADO', 'ORIGEM', 'TURMA DE EXPERTS', 'COMPUTADOR E OU NOTEBOOK', 'WAT', 'CERTIFICADOS',
      'TURMA PROVA ENERGY', 'EXPERT VENDA', 'VALOR VENDA', 'EXPERT / LICENCIADO', 'TURMA DIAMONT', 'COMERCIAL', 'REGIONAL', 'PROVA'],
    ['Pessoa Um', 'um@exemplo.com', '11999990000', 'Campinas', 'São Paulo', 'RENATA', '16.0', '', '', '', 'NÃO', '', '', '', 'Não', 'Pendente', '', ''],
    ['Pessoa Dois', 'dois@exemplo.com', '11999990001', 'Campinas', 'Sao Paulo', 'RENATA', '16.0', '', '', '', 'NÃO', '', '', '', 'Não', 'Pendente', '', ''],
    ['Pessoa Três', 'tres@exemplo.com', '', 'Porto Velho', 'Rondonia', 'PROVA', '15.0', '', '', '', '2.0', 'Pessoa Três', '12500.5', '', 'Sim', 'Marcelo', '', 'Aprovados'],
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ]
  const { registros, resumo } = montarMapaRegional(linhas)
  assert.equal(resumo.total, 3)
  assert.equal(registros.length, 2) // as duas de Campinas viram um grupo com n = 2
  const camp = registros.find((r) => r.cid === 'Campinas')
  assert.equal(camp.n, 2); assert.equal(camp.uf, 'SP'); assert.equal(camp.reg, 'Sudeste'); assert.equal(camp.tex, '16'); assert.equal(camp.ten, 'Não')
  const pv = registros.find((r) => r.cid === 'Porto Velho')
  assert.equal(pv.ten, '2'); assert.equal(pv.dia, 'Sim'); assert.equal(pv.com, 'Marcelo'); assert.equal(pv.pro, 'Aprovados'); assert.equal(pv.ven, 1); assert.equal(pv.vv, 12500.5)
  // Nada de nome, e-mail ou telefone nos registros.
  const texto = JSON.stringify(registros)
  for (const pessoal of ['Pessoa', 'exemplo.com', '1199999']) assert.ok(!texto.includes(pessoal), pessoal)
})
