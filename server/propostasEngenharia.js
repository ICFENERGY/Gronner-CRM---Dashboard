/**
 * Aba "Engenharia · Propostas" (public/propostas/index.html): controle das propostas criadas por engenheiro e por dia,
 * no lugar do relatório do Power BI feito com o relatório de propostas do Groner.
 *
 * Um item por proposta (PreProposta gravada no banco), com o card (projeto) cruzado por projetoId para trazer o
 * vendedor responsável, a cidade e o estado. Funções puras: nada de rede nem relógio.
 *
 *   engenheiro  = quem criou a proposta no Groner (usuario da PreProposta; "Prop criada por" no Power BI)
 *   vendedor    = vendedor responsável pelo card (sem card gravado: null)
 *   cliente     = nome do negócio (card)
 *   status      = status do card no Groner (statusProjeto); etapa = funil do card (etapaProjeto)
 *   tipoNegocio = projetoTipo do Groner, exatamente como vem (ex.: "**B2C_Residencial")
 *   valorTotal  = preço da simulação; valorProduto, valorServico, valorKwh (valor do kWh), inversor, placa e
 *                 qtdPlacas também vêm da simulação (gravados a partir de 02/12/2026; propostas gravadas antes ficam
 *                 null até a próxima carga completa de propostas).
 */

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
    .map((pp) => {
      const card = cards.get(numero(pp.projetoId)) ?? null
      return {
        codigo: numero(pp.id),
        data: dia(pp.dataInclusao),
        dataHora: texto(pp.dataInclusao),
        engenheiro: texto(pp.vendedorNome),
        vendedor: texto(card?.vendedorResponsavel),
        cliente: texto(pp.projeto) ?? texto(card?.nome),
        cardId: numero(pp.projetoId),
        status: texto(pp.statusProjeto),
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
