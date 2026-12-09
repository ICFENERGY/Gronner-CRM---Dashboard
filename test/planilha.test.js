import test from 'node:test'
import assert from 'node:assert/strict'
import { gerarPlanilhaXlsx, LIMITES, validarPlanilha } from '../server/planilha.js'

const def = {
  nome: 'Pieta SLA por mês',
  abas: [
    { nome: 'SLA por mês', colunas: [{ titulo: 'Mês' }, { titulo: 'Atendidos', tipo: 'numero' }, { titulo: '% atendido', tipo: 'pct' }],
      linhas: [['2026-10', 8, 0.8], ['2026-11', 3, 0.5]], rodape: ['Total', 11, 0.6875] },
    { nome: 'Chamados: finalizados', colunas: [{ titulo: 'Data', tipo: 'data' }, { titulo: 'Valor', tipo: 'moeda' }], linhas: [['2026-11-03', 1234.5], [null, 'x']] },
  ],
}

test('planilha: valida, limpa nomes e aceita as colunas', () => {
  const d = validarPlanilha(def)
  assert.equal(d.nome, 'pieta-sla-por-mes')
  assert.equal(d.abas[1].nome, 'Chamados  finalizados') // ":" não vale em nome de aba do Excel
  assert.deepEqual(d.abas[0].rodape, ['Total', 11, 0.6875])
  assert.equal(d.abas[0].colunas[1].tipo, 'numero')
})

test('planilha: recusa corpo ruim com erro 400', () => {
  for (const ruim of [null, {}, { abas: [] }, { abas: [{ colunas: [] }] }, { abas: [{ colunas: [{ titulo: 'a' }], linhas: ['não é lista'] }] },
    { abas: Array.from({ length: LIMITES.abas + 1 }, () => ({ colunas: [{ titulo: 'a' }] })) }]) {
    assert.throws(() => validarPlanilha(ruim), (e) => e.status === 400)
  }
})

test('planilha: gera .xlsx com as duas abas e o rodapé', async () => {
  const { unzipSync, strFromU8 } = await import('fflate')
  const buf = await gerarPlanilhaXlsx(validarPlanilha(def))
  assert.equal(buf.subarray(0, 2).toString(), 'PK')
  const zip = unzipSync(new Uint8Array(buf))
  const wb = strFromU8(zip['xl/workbook.xml'])
  assert.ok(wb.includes('SLA por mês') && wb.includes('Chamados  finalizados'))
  const textos = strFromU8(zip['xl/sharedStrings.xml'] ?? new Uint8Array())
  assert.ok(textos.includes('Total') && textos.includes('2026-10'))
})
