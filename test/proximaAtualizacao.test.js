import test from 'node:test'
import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'

// Faixa "Atualizado às" do painel (TypeScript do front, carregado pelo tsx).
const p = await tsImport('../src/lib/proximaAtualizacao.ts', import.meta.url)
const t = (iso) => Date.parse(iso)

test('ultimaSincronizacao pega a mais recente entre entidades e campos', () => {
  const status = {
    configured: true,
    entities: {
      projetos: { finishedAt: '2026-11-26T18:12:26.031Z', lastSuccessfulRunAt: '2026-11-30T11:31:28.569Z' },
      vendas: { finishedAt: '2026-11-30T11:31:53.413Z' },
      propostas: { finishedAt: '2026-11-17T06:31:02.988Z' },
      tarefas: null,
    },
  }
  assert.equal(p.ultimaSincronizacao(status), t('2026-11-30T11:31:53.413Z'))
  assert.equal(p.ultimaSincronizacao({ entities: {} }), null)
  assert.equal(p.ultimaSincronizacao(null), null)
  assert.equal(p.ultimaSincronizacao({ entities: { x: { finishedAt: 'lixo' } } }), null)
})

test('horaOuDataBrasilia: só a hora no mesmo dia, data e hora em outro dia', () => {
  const agora = t('2026-11-30T12:00:00Z') // 09:00 em Brasília
  assert.equal(p.horaOuDataBrasilia(t('2026-11-30T11:31:00Z'), agora), '08:31')
  assert.equal(p.horaOuDataBrasilia(t('2026-11-29T21:33:00Z'), agora), '29/11 18:33')
  // 02:00 UTC do dia 30 ainda é dia 29 em Brasília
  assert.equal(p.horaOuDataBrasilia(t('2026-11-30T02:00:00Z'), t('2026-11-30T02:30:00Z')), '23:00')
})

test('decidirRecarga: atualização manual fora do horário agendado vira aviso', () => {
  const agora = t('2026-11-30T11:40:00Z') // 08:40; anterior = 06:00
  const { anterior } = p.proximaAtualizacao(agora)
  assert.equal(p.horaBrasilia(anterior), '06:00')
  const base = t('2026-11-30T09:01:00Z')
  assert.equal(p.decidirRecarga({ agora, abertaEm: t('2026-11-30T11:00:00Z'), base, real: base, anterior }), 'nada')
  assert.equal(p.decidirRecarga({ agora, abertaEm: t('2026-11-30T11:00:00Z'), base, real: t('2026-11-30T11:31:53Z'), anterior }), 'avisar')
})

test('decidirRecarga: horário agendado só recarrega depois que a base dele terminou', () => {
  const agora = t('2026-11-30T12:03:00Z') // 09:03; anterior = 09:00
  const { anterior } = p.proximaAtualizacao(agora)
  const abertaEm = t('2026-11-30T11:50:00Z')
  const base = t('2026-11-30T11:31:00Z')
  assert.equal(p.decidirRecarga({ agora, abertaEm, base, real: base, anterior }), 'nada')
  assert.equal(p.decidirRecarga({ agora, abertaEm, base, real: t('2026-11-30T12:01:10Z'), anterior }), 'recarregar')
})

test('decidirRecarga sem status do servidor: recarrega pelo relógio, uma vez', () => {
  const { anterior } = p.proximaAtualizacao(t('2026-11-30T12:03:00Z'))
  const antes = t('2026-11-30T11:50:00Z')
  assert.equal(p.decidirRecarga({ agora: t('2026-11-30T12:01:00Z'), abertaEm: antes, base: null, real: null, anterior }), 'nada')
  assert.equal(p.decidirRecarga({ agora: t('2026-11-30T12:03:00Z'), abertaEm: antes, base: null, real: null, anterior }), 'recarregar')
  // Já recarregou (aberta depois do horário + espera): não recarrega de novo
  assert.equal(p.decidirRecarga({ agora: t('2026-11-30T12:04:00Z'), abertaEm: t('2026-11-30T12:03:00Z'), base: null, real: null, anterior }), 'nada')
})
