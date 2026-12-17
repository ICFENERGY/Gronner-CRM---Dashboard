/**
 * Segmentação comercial da ICF (regras definidas pela gestão comercial), usada no Funil de Vendas Solar e na
 * Operação Comercial:
 *
 * Canal (pela "origem do lead" do Groner):
 *   Expert Indicador = ICF_Expert · Indicador = Agente Indicador · Parceiro = Parceiro Comercial e Parceria Técnica
 *   Licenciado = ICF_Licenciados · Tráfego Pago = Meta Ads, GronerZap, Redes Sociais, site e BotConversa
 *   Prospecção = Prospecção de Campo · Outros = o resto (Feira, Grupo Direto, Cliente Base Manutenção, sem origem…)
 *
 * Tipo de negócio: B2B = CNPJ (lead PJ) · B2C = CPF (lead PF).
 *   B2C Residência = até R$ 35 mil · B2C Alto Padrão = acima de R$ 35 mil · B2B Varejo = todo CNPJ.
 *   B2C sem valor de proposta = "B2C · sem proposta".
 */

const sem = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

export const CANAIS = ['Expert Indicador', 'Indicador', 'Parceiro', 'Licenciado', 'Tráfego Pago', 'Prospecção', 'Outros']

export function canalIcf(origem) {
  const o = sem(origem)
  if (!o) return 'Outros'
  if (/EXPERT/.test(o)) return 'Expert Indicador'
  if (/INDICA/.test(o)) return 'Indicador'
  if (/LICENCIAD/.test(o)) return 'Licenciado'
  if (/PARCEIR|PARCERIA/.test(o)) return 'Parceiro'
  if (/META|GRONERZAP|REDES SOCIAIS|INSTAGRAM|FACEBOOK|GOOGLE|LINKEDIN|SITE|BOTCONVERSA|TRAFEGO/.test(o)) return 'Tráfego Pago'
  if (/PROSPECC?AO/.test(o)) return 'Prospecção'
  return 'Outros'
}

export const LIMITE_RESIDENCIA = 35000

/** B2B (CNPJ) ou B2C (CPF). Sem PF/PJ no card, usa o tipo do negócio como pista. */
export function pessoaIcf(tipoLead, tipo) {
  const t = sem(tipoLead)
  if (t === 'PJ') return 'B2B'
  if (t === 'PF') return 'B2C'
  return /B2B|INDUSTR|COMERC|RURAL|USINA/.test(sem(tipo)) ? 'B2B' : 'B2C'
}

export const TIPOS_NEGOCIO = ['B2C · Residência', 'B2C · Alto Padrão', 'B2B · Varejo', 'B2C · sem proposta']

/** Tipo de negócio para os filtros: B2C pela faixa de valor da proposta; B2B é sempre Varejo. */
export function tipoNegocioIcf(pessoa, valor) {
  if (pessoa === 'B2B') return 'B2B · Varejo'
  const v = Number(valor) || 0
  if (v <= 0) return 'B2C · sem proposta'
  return v <= LIMITE_RESIDENCIA ? 'B2C · Residência' : 'B2C · Alto Padrão'
}
