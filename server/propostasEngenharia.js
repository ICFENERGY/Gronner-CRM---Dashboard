/**
 * Aba "Engenharia · Propostas" (public/propostas/index.html): controle das propostas criadas por engenheiro e por dia,
 * no lugar do relatório do Power BI feito com o relatório de propostas do Groner.
 *
 * Um item por proposta (PreProposta gravada no banco), com o card (projeto) cruzado por projetoId para trazer o
 * vendedor responsável, a cidade e o estado. Funções puras: nada de rede nem relógio.
 *
 * SÓ ENTRAM as propostas de cards que estão no funil 08 (Engenharia Projeto) numa das etapas de ETAPAS_FUNIL_08 — o
 * mesmo universo do cabeçalho "Propostas" do funil 08 no Groner (conferido em 02/12/2026: 880 no painel x 878 no
 * Groner, mesma ordem de valor).
 *
 *   engenheiro  = quem criou a proposta no Groner (usuario da PreProposta; "Prop criada por" no Power BI)
 *   vendedor    = vendedor responsável pelo card (sem card gravado: null)
 *   cliente     = nome do negócio (card)
 *   status      = etapa do card no funil 08; ordemStatus = posição dessa etapa no funil (para o filtro sair na ordem)
 *   statusGroner = status principal do card (statusProjeto); etapa = funil principal do card (etapaProjeto)
 *   tipoNegocio = projetoTipo do Groner, exatamente como vem (ex.: "**B2C_Residencial")
 *   valorTotal  = preço da simulação; valorProduto, valorServico, valorKwh (valor do kWh), inversor, placa e
 *                 qtdPlacas também vêm da simulação (gravados a partir de 02/12/2026; propostas gravadas antes ficam
 *                 null até a próxima carga completa de propostas).
 */

import { gronerFunis } from '../shared/gronerFunis.js'

/** Etapas do funil 08 (catálogo do Groner, sem as linhas separadoras): as únicas que a aba considera. */
export const ETAPAS_FUNIL_08 = (Object.entries(gronerFunis.funilEtapas ?? {}).find(([f]) => /^\s*0?8\./.test(f))?.[1] ?? [])
  .map((e) => String(e).trim())
  .filter((e) => e && !/^_+$/.test(e))

const compacto = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const ETAPAS_08_COMPACTAS = ETAPAS_FUNIL_08.map(compacto)

/** Etapa do card no funil 08 ({ etapa, ordem }) ou null se o card não está no funil 08 numa etapa da lista. */
export function etapaFunil08(card) {
  const f = (Array.isArray(card?.fluxos) ? card.fluxos : []).find((x) => /^\s*0?8\./.test(String(x?.funil ?? '')))
  if (!f) return null
  const i = ETAPAS_08_COMPACTAS.indexOf(compacto(f.etapa))
  return i >= 0 ? { etapa: ETAPAS_FUNIL_08[i], ordem: i } : null
}

function texto(v) {
  if (typeof v !== 'string') return v == null ? null : String(v)
  const t = v.trim()
  return t || null
}

function numero(v) {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** "2026-11-17T10:22:33.123" (ou com fuso) -> "2026-11-17". */
function dia(v) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v ?? ''))
  return m ? m[1] : null
}

/**
 * @param propostas propostas gravadas (mapProposta)
 * @param projetos  projetos gravados (para vendedor, cidade e UF)
 * @returns itens ordenados da proposta mais nova para a mais antiga
 */
export function montarPropostasEngenharia(propostas = [], projetos = []) {
  const cards = new Map()
  for (const p of projetos) { const id = numero(p?.id); if (id != null) cards.set(id, p) }
  return propostas
    .filter((pp) => pp && numero(pp.id) != null)
    .map((pp) => ({ pp, card: cards.get(numero(pp.projetoId)) ?? null }))
    .map((x) => ({ ...x, f08: etapaFunil08(x.card) }))
    .filter((x) => x.f08)
    .map(({ pp, card, f08 }) => {
      return {
        codigo: numero(pp.id),
        data: dia(pp.dataInclusao),
        dataHora: texto(pp.dataInclusao),
        engenheiro: texto(pp.vendedorNome),
        vendedor: texto(card?.vendedorResponsavel),
        cliente: texto(pp.projeto) ?? texto(card?.nome),
        cardId: numero(pp.projetoId),
        status: f08.etapa,
        ordemStatus: f08.ordem,
        statusGroner: texto(pp.statusProjeto),
        etapa: texto(pp.etapaProjeto),
        tipoNegocio: texto(pp.projetoTipo),
        modelo: texto(pp.modelo),
        aceita: Boolean(pp.aceita),
        kwp: numero(pp.kwP),
        valorKwh: numero(pp.valorDokWh),
        valorProduto: numero(pp.valorProduto),
        valorServico: numero(pp.valorServico),
        valorTotal: numero(pp.preco) ?? 0,
        inversor: texto(pp.inversor),
        placa: texto(pp.placaNome),
        qtdPlacas: numero(pp.quantidadePlacas),
        cidade: texto(card?.cidade),
        uf: texto(card?.estado),
      }
    })
    .sort((a, b) => String(b.dataHora ?? '').localeCompare(String(a.dataHora ?? '')) || (b.codigo - a.codigo))
}
