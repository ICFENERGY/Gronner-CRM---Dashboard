import test from 'node:test'
import assert from 'node:assert/strict'
import { canalIcf, pessoaIcf, tipoNegocioIcf } from '../shared/segmentacao.js'

test('segmentação: canal pela origem do lead', () => {
  assert.equal(canalIcf('ICF_Expert'), 'Expert Indicador')
  assert.equal(canalIcf('Agente Indicador'), 'Indicador')
  assert.equal(canalIcf('Parceiro Comercial '), 'Parceiro')
  assert.equal(canalIcf('Parceria Técnica'), 'Parceiro')
  assert.equal(canalIcf('ICF_Licenciados '), 'Licenciado')
  assert.equal(canalIcf('Meta Ads GronerZAP'), 'Tráfego Pago')
  assert.equal(canalIcf('[Meta Ads]'), 'Tráfego Pago')
  assert.equal(canalIcf('Redes Sociais Inst, Face, Site, Google< Linkedin '), 'Tráfego Pago')
  assert.equal(canalIcf('integração site'), 'Tráfego Pago')
  assert.equal(canalIcf('Integração BOTCONVERSA'), 'Tráfego Pago')
  assert.equal(canalIcf('Prospecção de Campo'), 'Prospecção')
  assert.equal(canalIcf('Feira ReefDay'), 'Outros')
  assert.equal(canalIcf('ICF_GRUPO DIRETO'), 'Outros')
  assert.equal(canalIcf(null), 'Outros')
})

test('segmentação: B2B = CNPJ, B2C = CPF pela faixa de valor', () => {
  assert.equal(pessoaIcf('PJ', '**B2C_Residencial'), 'B2B')
  assert.equal(pessoaIcf('PF', 'Industrial'), 'B2C')
  assert.equal(tipoNegocioIcf('B2C', 35000), 'B2C · Residência')
  assert.equal(tipoNegocioIcf('B2C', 35000.01), 'B2C · Alto Padrão')
  assert.equal(tipoNegocioIcf('B2C', 0), 'B2C · sem proposta')
  assert.equal(tipoNegocioIcf('B2B', 0), 'B2B · Varejo')
})
