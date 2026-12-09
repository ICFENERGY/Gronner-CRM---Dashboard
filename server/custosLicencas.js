/**
 * Aba "Custos de licenças" (public/custos/index.html): espelho, só leitura, do ICF Custo (https://icfcusto.vercel.app,
 * repositório ICFENERGY/Custos-valores). O painel lê a página do ICF Custo e tira dela as listas ORIG_VARS (variáveis:
 * quantidades e preços) e ORIG_ITEMS (licenças e serviços), e refaz as mesmas contas da página.
 *
 * Segurança: o código da página NÃO é executado. extrairListas lê só literais de listas com textos, números,
 * verdadeiro/falso e as constantes de texto declaradas na página (ex.: V_CAMBIO).
 * Edições feitas pela tela do ICF Custo ficam só no navegador de quem editou (localStorage) e não chegam aqui: os
 * valores que valem são os publicados no site.
 *
 * Contas (iguais às do ICF Custo):
 *   custo mensal do item = quantidade × (preço, ou preço ÷ 12 se a cobrança é Anual) × câmbio (se a moeda é US$)
 *   quantidade e preço podem ser número ou o nome de uma variável; "hoje" e "fut" dizem em que cenário o item entra.
 */

/** Lê um literal JS simples (listas, textos, números, true/false, nomes de constantes conhecidas). */
export function lerLiteral(texto, constantes = {}) {
  let i = 0
  const espaco = () => { while (i < texto.length && /\s/.test(texto[i])) i++ }
  const valor = () => {
    espaco()
    const c = texto[i]
    if (c === '[') {
      i++
      const lista = []
      espaco()
      if (texto[i] === ']') { i++; return lista }
      for (;;) {
        lista.push(valor())
        espaco()
        if (texto[i] === ',') { i++; espaco(); if (texto[i] === ']') { i++; return lista } continue }
        if (texto[i] === ']') { i++; return lista }
        throw new Error(`lista mal formada perto de ${i}`)
      }
    }
    if (c === "'" || c === '"') {
      const aspas = c
      i++
      let s = ''
      while (i < texto.length && texto[i] !== aspas) {
        if (texto[i] === '\\') { i++; s += texto[i] ?? '' } else s += texto[i]
        i++
      }
      i++
      return s
    }
    const m = /^-?\d+(?:\.\d+)?(?:e-?\d+)?/i.exec(texto.slice(i))
    if (m) { i += m[0].length; return Number(m[0]) }
    const id = /^[A-Za-z_$][\w$]*/.exec(texto.slice(i))
    if (id) {
      i += id[0].length
      if (id[0] === 'true') return true
      if (id[0] === 'false') return false
      if (id[0] === 'null') return null
      if (Object.hasOwn(constantes, id[0])) return constantes[id[0]]
      throw new Error(`nome desconhecido: ${id[0]}`)
    }
    throw new Error(`valor inesperado perto de ${i}`)
  }
  const v = valor()
  return v
}

/** Texto do literal que começa logo depois de "const NOME=" (acompanha colchetes e aspas). */
function literalDepois(html, nome) {
  const ini = html.search(new RegExp(`const\\s+${nome}\\s*=\\s*\\[`))
  if (ini < 0) throw new Error(`${nome} não encontrado na página do ICF Custo`)
  let i = html.indexOf('[', ini), prof = 0, aspas = null
  const comeco = i
  for (; i < html.length; i++) {
    const c = html[i]
    if (aspas) { if (c === '\\') i++; else if (c === aspas) aspas = null; continue }
    if (c === "'" || c === '"') aspas = c
    else if (c === '[') prof++
    else if (c === ']' && --prof === 0) return html.slice(comeco, i + 1)
  }
  throw new Error(`${nome} sem fim na página do ICF Custo`)
}

/** Constantes de texto simples: const A='x', B='y'; */
function constantesDeTexto(html) {
  const c = {}
  for (const decl of html.matchAll(/const\s+([^;]*?);/g)) {
    for (const m of decl[1].matchAll(/([A-Z_][A-Z0-9_]*)\s*=\s*'([^'\\]*)'/g)) c[m[1]] = m[2]
  }
  return c
}

/** { variaveis, itens } tirados da página do ICF Custo. */
export function extrairListas(html) {
  const constantes = constantesDeTexto(html)
  const vars = lerLiteral(literalDepois(html, 'ORIG_VARS'), constantes).map((a) => ({ grupo: a[0], nome: a[1], valor: a[2], un: a[3], tipo: a[4] }))
  const itens = lerLiteral(literalDepois(html, 'ORIG_ITEMS'), constantes).map((a) => ({
    item: a[0], cat: a[1], forn: a[2], plano: a[3], qtd: a[4], val: a[5], moeda: a[6], cob: a[7], hoje: Boolean(a[8]), fut: Boolean(a[9]),
  }))
  return { variaveis: vars.filter((v) => v.nome !== constantes.V_MESES), itens, cambioNome: constantes.V_CAMBIO ?? null }
}

function num(s) {
  s = String(s).trim()
  if (!/^-?[\d.,]+$/.test(s)) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(s)
  return Number.isNaN(n) ? null : n
}

/** Contas da página: custo mensal de cada item e os totais por cenário e categoria. */
export function calcularCustos({ variaveis, itens, cambioNome }) {
  const res = (x) => {
    if (typeof x === 'number') return x
    const v = variaveis.find((y) => y.nome === x)
    return v ? (Number(v.valor) || 0) : num(x)
  }
  const cambio = (() => { const v = variaveis.find((y) => y.nome === cambioNome); return v ? (Number(v.valor) || 0) : 1 })()
  const linhas = itens.map((r) => {
    const qtd = res(r.qtd) ?? 0
    const preco = res(r.val) ?? 0
    const base = qtd * (r.cob === 'Anual' ? preco / 12 : preco)
    const mensal = r.moeda === 'US$' ? base * cambio : base
    return {
      item: r.item, categoria: r.cat || 'Sem categoria', fornecedor: r.forn, plano: r.plano,
      quantidade: qtd, precoUnitario: preco, moeda: r.moeda, cobranca: r.cob, hoje: r.hoje, futuro: r.fut,
      mensal: Math.round(mensal * 100) / 100, anual: Math.round(mensal * 12 * 100) / 100,
      variavelQtd: typeof r.qtd === 'string' ? r.qtd : null, variavelPreco: typeof r.val === 'string' ? r.val : null,
    }
  })
  const soma = (l) => Math.round(l.reduce((s, x) => s + x.mensal, 0) * 100) / 100
  const hoje = linhas.filter((x) => x.hoje), futuro = linhas.filter((x) => x.futuro)
  const categorias = {}
  for (const x of linhas) {
    const c = (categorias[x.categoria] = categorias[x.categoria] || { categoria: x.categoria, hoje: 0, futuro: 0 })
    if (x.hoje) c.hoje += x.mensal
    if (x.futuro) c.futuro += x.mensal
  }
  const maior = hoje.slice().sort((a, b) => b.mensal - a.mensal)[0] ?? null
  return {
    itens: linhas,
    variaveis: variaveis.map((v) => ({ grupo: v.grupo, nome: v.nome, valor: v.valor, unidade: v.un })),
    cambio,
    totais: {
      mensalHoje: soma(hoje), mensalFuturo: soma(futuro),
      anualHoje: Math.round(soma(hoje) * 12 * 100) / 100, anualFuturo: Math.round(soma(futuro) * 12 * 100) / 100,
      itensHoje: hoje.length, itensFuturo: futuro.length,
      pagosUmaVezPorAnoHoje: Math.round(hoje.filter((x) => x.cobranca === 'Anual').reduce((s, x) => s + x.anual, 0) * 100) / 100,
      maiorItemHoje: maior ? { item: maior.item, mensal: maior.mensal } : null,
    },
    categorias: Object.values(categorias).map((c) => ({ ...c, hoje: Math.round(c.hoje * 100) / 100, futuro: Math.round(c.futuro * 100) / 100 }))
      .sort((a, b) => (b.hoje + b.futuro) - (a.hoje + a.futuro)),
  }
}
