import test from 'node:test'
import assert from 'node:assert/strict'
import { dataDoExcel, gravarArquivo, lerXlsx, semLinhasDeResumo, validarArquivo } from '../server/powerbiArquivos.js'

// Planilha fictícia no formato da exportação do Groner, escrita com a mesma biblioteca do projeto.
async function planilha(cabecalho, linhas, aba = 'Deals') {
  const { default: escrever } = await import('write-excel-file/node')
  const cel = (v) => v == null ? null : v instanceof Date ? { value: v, type: Date, format: 'dd/mm/yyyy hh:mm' } : typeof v === 'number' ? { value: v, type: Number } : { value: String(v), type: String }
  return Buffer.from(await escrever([{ data: [cabecalho.map((c) => ({ value: c })), ...linhas.map((l) => l.map(cel))], sheet: aba }]).toBuffer())
}

test('lerXlsx: lê a aba, converte datas e tira as colunas pessoais', async () => {
  const buf = await planilha(
    ['Código', 'Etapa', 'Contato', 'Contato E-mail', 'Contato Celular', 'Documento do Contato', 'Valor da renda mensal', 'CEP', 'Data de cadastro', 'Proposta Aceita Valor'],
    [[10, '04. FUNIL DE VENDAS SOLAR', 'Cliente Teste', 'x@exemplo.com', '000', '111', 5000, '00000-000', new Date(Date.UTC(2026, 10, 17, 10, 22, 33)), 32180.72],
     [11, '06. CONTRATO', 'Outro', null, null, null, null, null, null, null]],
  )
  const l = lerXlsx(buf)
  assert.equal(l.aba, 'Deals')
  assert.deepEqual(l.colunas, ['Código', 'Etapa', 'Contato', 'Data de cadastro', 'Proposta Aceita Valor'])
  assert.deepEqual(l.linhas[0], { 'Código': 10, 'Etapa': '04. FUNIL DE VENDAS SOLAR', 'Contato': 'Cliente Teste', 'Data de cadastro': '2026-11-17T10:22:33', 'Proposta Aceita Valor': 32180.72 })
  assert.deepEqual(l.linhas[1], { 'Código': 11, 'Etapa': '06. CONTRATO', 'Contato': 'Outro' })
  assert.equal(dataDoExcel(0), null)
})

test('validação e linha de resumo do fim', () => {
  const lido = { aba: 'Sales', colunas: ['Código', 'Valor total'], linhas: [{ 'Código': 1, 'Valor total': 10 }, { 'Código': 2 }, { 'Valor total': 'Ticket Médio: R$ 5,00' }] }
  assert.throws(() => validarArquivo('sales', lido), /sem "Código"/)
  const { lido: limpo, resumos } = semLinhasDeResumo('sales', lido)
  assert.equal(resumos, 1)
  assert.doesNotThrow(() => validarArquivo('sales', limpo))
  assert.throws(() => validarArquivo('sales', limpo, 10), /menos de 80%/) // encolheu demais
  assert.doesNotThrow(() => validarArquivo('sales', limpo, 10, { forcar: true }))
  assert.throws(() => validarArquivo('sales', { ...limpo, linhas: [{ 'Código': 1 }, { 'Código': 1 }] }), /repetido/)
  assert.throws(() => validarArquivo('deals', { aba: 'x', colunas: ['Nome'], linhas: [{ Nome: 'a' }] }), /falta a coluna/)
})

test('gravarArquivo: grava linhas e estado, inativa o que não veio', async () => {
  const chamadas = []
  const pg = {
    upsert: async (l) => { chamadas.push(['upsert', l]) },
    rows: async (sql, params) => { chamadas.push(['rows', sql, params]); return [{ chave: '99' }] },
  }
  const lido = { aba: 'Deals', colunas: ['Código'], linhas: [{ 'Código': 1 }, { 'Código': 2 }] }
  const estado = await gravarArquivo(pg, 'deals', lido, { modificadoEm: '2026-12-08T19:33:49.000Z', agora: new Date('2026-12-09T12:00:00Z') })
  assert.equal(chamadas[0][1].length, 2)
  assert.deepEqual(chamadas[0][1][0], { tipo: 'registro', entidade: 'pbi_deals', chave: '1', dados: { 'Código': 1 }, ativo: true })
  assert.deepEqual(chamadas[1][2], ['pbi_deals', ['1', '2']])
  assert.equal(estado.linhas, 2)
  assert.equal(estado.removidos, 1)
  assert.equal(chamadas[2][1][0].chave, 'status')
})
