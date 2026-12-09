import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { calcularCustos, extrairListas, lerLiteral } from '../server/custosLicencas.js'

test('lerLiteral: listas, textos, números, booleanos e constantes; recusa código', () => {
  assert.deepEqual(lerLiteral("[['a',1,2.5,true,false,X],[]]", { X: 'câmbio' }), [['a', 1, 2.5, true, false, 'câmbio'], []])
  assert.throws(() => lerLiteral("[alert(1)]"), /nome desconhecido|inesperado/)
})

test('ICF Custo: lê a página publicada e refaz as contas', () => {
  const c = calcularCustos(extrairListas(fs.readFileSync(new URL('./fixtures/icfcusto.html', import.meta.url), 'utf8')))
  assert.equal(c.itens.length, 13)
  assert.equal(c.cambio, 5.07)
  // Variáveis: 3 contas ChatGPT Padrão × R$ 130
  assert.equal(c.itens.find((x) => x.item === 'ChatGPT Business - Padrão').mensal, 390)
  // Item anual entra dividido por 12
  assert.equal(c.itens.find((x) => x.item === 'Hostinger VPS').mensal, 70.2)
  assert.equal(c.totais.mensalHoje, 2092.5)
  assert.equal(c.totais.mensalFuturo, 2044.5)
  assert.equal(c.totais.anualHoje, 25110)
})

test('calcularCustos: moeda em US$ usa o câmbio', () => {
  const c = calcularCustos({ cambioNome: 'Câmbio', variaveis: [{ nome: 'Câmbio', valor: 5 }], itens: [{ item: 'X', cat: 'IA', qtd: 2, val: 10, moeda: 'US$', cob: 'Mensal', hoje: true, fut: false }] })
  assert.equal(c.totais.mensalHoje, 100)
  assert.equal(c.totais.mensalFuturo, 0)
})
