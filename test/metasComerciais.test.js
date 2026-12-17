import test from 'node:test'
import assert from 'node:assert/strict'
import { validarMetasComerciais } from '../server/metasComerciais.js'

test('metas comerciais: aceita só as chaves conhecidas, 12 meses e taxas até 100%', () => {
  const m = validarMetasComerciais(2027, {
    mix: { 'B2C · Residência': 20, 'Inventado': 50 },
    tipoNegocio: { 'B2B · Varejo': { funil: [1e6, '', null, 0, 1, 2, 3, 4, 5, 6, 7, 8] } },
    canal: { 'Tráfego Pago': { leads: Array(12).fill(100) } },
    arquitetura: { taxaResposta: Array(12).fill(30) },
    extra: 'ignorado',
  })
  assert.equal(m.ano, 2027)
  assert.equal(m.mix['B2C · Residência'], 20)
  assert.equal(m.mix.Inventado, undefined)
  assert.deepEqual(m.tipoNegocio['B2B · Varejo'].funil.slice(0, 4), [1e6, null, null, 0])
  assert.equal(m.tipoNegocio['B2C · Residência'].cards.length, 12)
  assert.equal(m.canal['Tráfego Pago'].leads[0], 100)
  assert.equal(m.canal.Outros, undefined)
  assert.equal(m.extra, undefined)
  assert.throws(() => validarMetasComerciais(2027, { arquitetura: { taxaResposta: Array(12).fill(120) } }), /inválido/)
  assert.throws(() => validarMetasComerciais(2027, { canal: { Parceiro: { leads: [1, 2] } } }), /12 meses/)
  assert.throws(() => validarMetasComerciais(1999, {}), /Ano/)
})
