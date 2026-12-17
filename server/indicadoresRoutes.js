/**
 * Rotas do painel de indicadores (public/indicadores/index.html e aba Vendas):
 *   GET /api/indicadores/cards       formato de docs/data_cards.json
 *   GET /api/indicadores/eng-resumo  formato de docs/data_eng_resumo.json
 *   GET /api/indicadores/sales       formato de docs/data_sales.json
 *   GET /api/indicadores/funil-vendas  cards do funil 04: em negociação, ganhos (com/sem venda) e perdidos — abas Vendas e Funil de Vendas Solar
 *   POST /api/indicadores/funil-vendas/extrato  Excel do Extrato Geral (aba Funil de Vendas Solar); corpo { codigos: [...] }
 *   GET /api/indicadores/propostas-engenharia  propostas criadas (por engenheiro e dia) — aba Engenharia · Propostas
 *   POST /api/indicadores/propostas-engenharia/excel  Excel da Visão detalhada (aba Engenharia · Propostas); corpo { codigos: [...] }
 *   GET /api/indicadores/operacao-comercial  cadência comercial (prospecção → expansão) — server/operacaoComercial.js
 *   GET /api/indicadores/operacao-comercial/cards  nome, etapa, funil e previsão de cada card (lista "Cards do filtro")
 *   GET /api/indicadores/mapa-regional  base do Mapa Regional (planilha importada, sem dados pessoais) — server/mapaRegional.js
 *   POST /api/indicadores/planilha  Excel da tabela que a tela manda (Pieta: SLA por mês; Vendas: Extrato geral) — server/planilha.js
 *   GET /api/indicadores/pieta       chamados da Pieta no formato de ROWS do modelo "SLA de Atendimento" (public/pieta)
 *   GET /api/indicadores/pieta/status  total, cobertura de equipamentos e data da última sincronização
 *   GET /api/indicadores/status      totais, data da última carga e lacunas de cada lista
 *   GET /api/indicadores/metas/:id   meta do vendedor no ano (id = <slug do vendedor>_<ano>)
 *   PUT /api/indicadores/metas/:id   grava a meta
 *   GET /api/indicadores/engenharia/gestao   cards de engenharia com problema, plano sugerido e ação combinada
 *   PUT /api/indicadores/engenharia/acoes/:codigo/:funil   grava a ação combinada (fica até o card sair da etapa)
 *   POST /api/indicadores/engenharia/acoes/:codigo/:funil/concluir   marca a ação como feita
 *   GET /api/indicadores/engenharia/usuarios   pessoas do Groner para escolher o responsável
 *
 * A ação salva também vira Tarefa + comentário no card do Groner (server/gronerAcoes.js), quando `gronerAcoes` está ligado.
 *
 * Leitura SÓ do Neon (loadSyncedEntity): sem fallback para a API do Groner, nem com o
 * banco vazio. Cache curto em memória (2 min).
 *
 * Metas: tabela única, tipo 'config', entidade 'vendas', chave 'meta:<id>' (sem tabela
 * nova). Gravação aceita só vendedor que existe nas vendas; com METAS_TOKEN definido,
 * exige também o cabeçalho X-Metas-Token.
 */
import crypto from 'node:crypto'
import express from 'express'
import { cached, invalidate } from './cache.js'
import { dealsEnriquecido, salesEnriquecido } from './enrichment.js'
import { normalizarProjetoLido } from './mappers.js'
import { getPgSql, jsonb, TABELA_SQL } from './pgSql.js'
import { loadSyncedEntity } from './syncStore.js'
import { ID_META, LACUNAS, montarCards, montarEngResumo, montarFunilVendas, montarSales, validarMeta } from './indicadores.js'
import { lerPietaParaSla, montarChamadosSla, resumoDaCobertura } from './pietaSla.js'
import { buscarPorCodigo, chaveAcao, diaBrasilia, ENTIDADE_ACOES, calendarioColaboradores, juntarAcoes, metricasColaboradores, montarAcordos, previsaoColaboradores, montarGestao, registroAcordo, resumoGestao, validarAcao } from './engenhariaGestao.js'
import { registrarNoGroner } from './gronerAcoes.js'
import { gerarDetalheXlsx, montarPropostasEngenharia } from './propostasEngenharia.js'
import { gerarPlanilhaXlsx, validarPlanilha } from './planilha.js'
import { lerMapaRegional } from './mapaRegional.js'
import { montarOperacaoComercial } from './operacaoComercial.js'
import { MIX_PADRAO, validarMetasComerciais } from './metasComerciais.js'
import { gerarExtratoXlsx, montarLinhasExtrato } from './extratoFunil.js'
import prazosArquivo from './data/sla-etapas.json' with { type: 'json' }

const TTL_MS = 2 * 60 * 1000

function igual(recebido, esperado) {
  const a = Buffer.from(String(recebido ?? ''), 'utf8')
  const b = Buffer.from(String(esperado ?? ''), 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

function responderErro(res, err) {
  if (!err.status || err.status >= 500) console.error('[indicadores]', err.message)
  res.status(err.status || 500).json({ error: err.status && err.status < 500 ? err.message : 'Falha ao montar os indicadores' })
}

/**
 * @param carregar (entidade) => Promise<{ items, sync? } | null> — leitura do Neon
 * @param pg () => cliente de server/pgSql.js (metas)
 * @param prazos tabela de prazo por etapa (server/data/sla-etapas.json)
 */
export function createIndicadoresRouter({
  carregar = loadSyncedEntity,
  pg = getPgSql,
  prazos = prazosArquivo.prazos,
  enriquecimento = salesEnriquecido,
  statusSync = null, // (entidade) => Promise<status|null> — data do último tick (sourceUpdatedAt); null = só a da última carga
  gronerAcoes = null, // () => Promise<{ criarTarefa, comentar, tarefasDoCard, usuarios }> — grava a ação no card do Groner; null = não grava
  carregarPieta = null, // () => { resumoProjetos, registros, resumoEm, estado } — padrão: lê do Neon
  agora = () => Date.now(),
  ttlMs = TTL_MS,
} = {}) {
  const router = express.Router()
  const prefixo = `indicadores-${crypto.randomUUID()}` // cache próprio por roteador (testes isolados)

  const ler = async (entidade) => (await carregar(entidade)) ?? null

  /**
   * Quando os dados foram atualizados de verdade: o manifesto só guarda a última carga COMPLETA (de madrugada);
   * o tick incremental (a cada poucos minutos) grava a data dele no status. Vale a mais recente das duas.
   */
  const atualizadoEm = async (entidade, dados) => {
    const st = statusSync ? await statusSync(entidade).catch(() => null) : null
    const datas = [dados?.sync?.finishedAt, st?.lastSuccessfulRunAt, st?.sourceUpdatedAt].filter((d) => Number.isFinite(Date.parse(d)))
    return datas.length ? datas.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a)) : null
  }

  const projetos = () => cached(`${prefixo}-projetos`, ttlMs, async () => {
    const dados = await ler('projetos')
    const t = agora()
    const items = (dados?.items ?? []).map((p) => normalizarProjetoLido(p, dealsEnriquecido, t))
    return {
      atualizadoEm: await atualizadoEm('projetos', dados),
      cards: montarCards(items, { agora: t, prazos }),
      engResumo: montarEngResumo(items, { agora: t, prazos }),
    }
  })

  const sales = () => cached(`${prefixo}-sales`, ttlMs, async () => {
    // Projetos entram para mostrar em que funil/etapa o card de cada venda está agora (coluna Status do Extrato).
    const [vendas, propostas, projetos] = await Promise.all([ler('vendas'), ler('propostas'), ler('projetos')])
    return {
      atualizadoEm: vendas?.sync?.finishedAt ?? null,
      sales: montarSales(vendas?.items ?? [], { propostas: propostas?.items ?? [], enriquecimento, projetos: projetos?.items ?? [] }),
    }
  })

  const entradasFunil = async () => {
    const [projetos, propostas, vendas] = await Promise.all([ler('projetos'), ler('propostas'), ler('vendas')])
    const t = agora()
    const items = (projetos?.items ?? []).map((p) => normalizarProjetoLido(p, dealsEnriquecido, t))
    return [items, { propostas: propostas?.items ?? [], vendas: vendas?.items ?? [] }]
  }
  const funilVendas = () => cached(`${prefixo}-funil-vendas`, ttlMs, async () => montarFunilVendas(...(await entradasFunil())))
  const propostasEngenharia = () => cached(`${prefixo}-propostas-engenharia`, ttlMs, async () => {
    const [propostas, projetos] = await Promise.all([ler('propostas'), ler('projetos')])
    return montarPropostasEngenharia(propostas?.items ?? [], projetos?.items ?? [])
  })

  const pieta = () => cached(`${prefixo}-pieta`, ttlMs, async () => {
    const lerNeon = async () => {
      const cliente = pg()
      if (!cliente) throw Object.assign(new Error('Banco de dados não configurado'), { status: 503 })
      return lerPietaParaSla(cliente)
    }
    const d = await (carregarPieta ?? lerNeon)()
    const chamados = montarChamadosSla(d.resumoProjetos, d.registros, { agora: new Date(agora()) })
    return { chamados, cobertura: resumoDaCobertura(chamados, { resumoEm: d.resumoEm, estado: d.estado }) }
  })

  const enviar = (res, lista) => {
    res.set('Cache-Control', 'private, max-age=60')
    res.json(lista)
  }

  router.get('/cards', async (_req, res) => {
    try { enviar(res, (await projetos()).cards) } catch (err) { responderErro(res, err) }
  })

  router.get('/eng-resumo', async (_req, res) => {
    try { enviar(res, (await projetos()).engResumo) } catch (err) { responderErro(res, err) }
  })

  router.get('/sales', async (_req, res) => {
    try { enviar(res, (await sales()).sales) } catch (err) { responderErro(res, err) }
  })

  router.get('/funil-vendas', async (_req, res) => {
    try { enviar(res, await funilVendas()) } catch (err) { responderErro(res, err) }
  })

  // Excel do Extrato Geral: a tela manda os códigos dos cards que estão com os filtros dela; sem códigos, o funil inteiro.
  router.post('/funil-vendas/extrato', async (req, res) => {
    try {
      const pedidos = Array.isArray(req.body?.codigos) ? new Set(req.body.codigos.map(Number).filter(Number.isFinite)) : null
      if (pedidos && pedidos.size > 20000) return res.status(400).json({ error: 'Códigos demais' })
      const itens = (await funilVendas()).filter((c) => c.fase !== 'ganho' && (!pedidos || pedidos.has(c.codigo)))
      const arquivo = await gerarExtratoXlsx(montarLinhasExtrato(itens))
      const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', `attachment; filename="extrato-funil-vendas-solar-${hoje}.xlsx"`)
      res.set('Cache-Control', 'no-store')
      res.send(arquivo)
    } catch (err) { responderErro(res, err) }
  })

  router.get('/propostas-engenharia', async (_req, res) => {
    try { enviar(res, await propostasEngenharia()) } catch (err) { responderErro(res, err) }
  })

  // Excel da Visão detalhada: a tela manda os números das propostas que estão com os filtros dela, na ordem da tabela.
  router.post('/propostas-engenharia/excel', async (req, res) => {
    try {
      const todas = await propostasEngenharia()
      const codigos = Array.isArray(req.body?.codigos) ? req.body.codigos.map(Number).filter(Number.isFinite) : null
      if (codigos && codigos.length > 20000) return res.status(400).json({ error: 'Códigos demais' })
      const porCodigo = new Map(todas.map((p) => [p.codigo, p]))
      const linhas = codigos ? codigos.map((c) => porCodigo.get(c)).filter(Boolean) : todas
      const arquivo = await gerarDetalheXlsx(linhas)
      const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', `attachment; filename="engenharia-propostas-${hoje}.xlsx"`)
      res.set('Cache-Control', 'no-store')
      res.send(arquivo)
    } catch (err) { responderErro(res, err) }
  })

  // Excel genérico: a tela manda a tabela que já mostra (com os filtros dela); aqui só se monta o arquivo.
  router.post('/planilha', async (req, res) => {
    try {
      const def = validarPlanilha(req.body)
      const arquivo = await gerarPlanilhaXlsx(def)
      const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', `attachment; filename="${def.nome}-${hoje}.xlsx"`)
      res.set('Cache-Control', 'no-store')
      res.send(arquivo)
    } catch (err) { responderErro(res, err) }
  })

  // Mapa Regional: base importada da planilha (scripts/importar-mapa-regional.mjs), sem nome, e-mail nem telefone.
  const mapaRegional = () => cached(`${prefixo}-mapa-regional`, ttlMs, async () => {
    const cliente = pg()
    if (!cliente) throw Object.assign(new Error('Banco de dados não configurado'), { status: 503 })
    const base = await lerMapaRegional(cliente)
    if (!base) throw Object.assign(new Error('Planilha do mapa regional ainda não importada'), { status: 404 })
    return base
  })
  // Operação Comercial: uma linha por card (sem nome/contato), com as marcas do funil comercial. O nome, a etapa e o funil
  // de cada card (lista "Cards do filtro") vêm em /operacao-comercial/cards, carregada só quando a lista é aberta.
  const operacaoComercial = () => cached(`${prefixo}-operacao-comercial`, ttlMs, async () => {
    const [projetosLidos, propostas, vendas] = await Promise.all([ler('projetos'), ler('propostas'), ler('vendas')])
    return { atualizadoEm: await atualizadoEm('projetos', projetosLidos), ...montarOperacaoComercial(projetosLidos?.items ?? [], propostas?.items ?? [], vendas?.items ?? []) }
  })
  router.get('/operacao-comercial', async (_req, res) => {
    try { const { cards, ...resto } = await operacaoComercial(); enviar(res, resto) } catch (err) { responderErro(res, err) }
  })
  router.get('/operacao-comercial/cards', async (_req, res) => {
    try { const d = await operacaoComercial(); enviar(res, { atualizadoEm: d.atualizadoEm, campos: ['id', 'nome', 'etapa', 'funil', 'previsao'], linhas: d.cards }) } catch (err) { responderErro(res, err) }
  })

  router.get('/mapa-regional', async (_req, res) => {
    try { enviar(res, await mapaRegional()) } catch (err) { responderErro(res, err) }
  })

  router.get('/pieta', async (_req, res) => {
    try { enviar(res, (await pieta()).chamados) } catch (err) { responderErro(res, err) }
  })

  router.get('/pieta/status', async (_req, res) => {
    try { res.set('Cache-Control', 'private, max-age=60'); res.json({ fonte: 'neon', ...(await pieta()).cobertura }) } catch (err) { responderErro(res, err) }
  })

  router.get('/status', async (_req, res) => {
    try {
      const [p, s] = await Promise.all([projetos(), sales()])
      const aviso = p.cards.length
        ? null
        : 'Ainda não há projetos no banco: cards e resumo da engenharia ficam vazios até a carga de projetos.'
      res.json({
        fonte: 'neon',
        geradoEm: new Date(agora()).toISOString(),
        aviso,
        cards: { total: p.cards.length, atualizadoEm: p.atualizadoEm, lacunas: LACUNAS.cards },
        eng_resumo: { total: p.engResumo.length, atualizadoEm: p.atualizadoEm, lacunas: LACUNAS.eng_resumo },
        sales: { total: s.sales.length, atualizadoEm: s.atualizadoEm, lacunas: LACUNAS.sales },
        metas: { armazenamento: pg() ? 'neon' : null, edicaoProtegida: Boolean(process.env.METAS_TOKEN) },
      })
    } catch (err) { responderErro(res, err) }
  })

  const clientePg = () => {
    const cliente = pg()
    if (!cliente) throw Object.assign(new Error('Armazenamento das metas não configurado'), { status: 503 })
    return cliente
  }

  const idDaMeta = (req) => {
    const id = String(req.params.id ?? '')
    if (!ID_META.test(id)) throw Object.assign(new Error('Identificador de meta inválido'), { status: 400 })
    return id
  }

  router.get('/metas/:id', async (req, res) => {
    try {
      const id = idDaMeta(req)
      const linhas = await clientePg().rows(
        `select dados from ${TABELA_SQL} where tipo = 'config' and entidade = 'vendas' and chave = $1`,
        [`meta:${id}`],
      )
      const dados = jsonb(linhas[0]?.dados) ?? null
      res.set('Cache-Control', 'no-store')
      res.json({ id, existe: Boolean(dados), dados })
    } catch (err) { responderErro(res, err) }
  })

  router.put('/metas/:id', async (req, res) => {
    try {
      const token = process.env.METAS_TOKEN
      if (token && !igual(req.get('X-Metas-Token'), token)) return res.status(401).json({ error: 'Código das metas inválido' })
      const id = idDaMeta(req)
      const vendedores = [...new Set((await sales()).sales.map((s) => s.vendedor).filter(Boolean))]
      const dados = validarMeta(id, req.body, vendedores)
      await clientePg().upsert([{ tipo: 'config', entidade: 'vendas', chave: `meta:${id}`, dados }])
      res.json({ id, ok: true, dados })
    } catch (err) { responderErro(res, err) }
  })

  // ---- Metas comerciais do ano (Operação Comercial e Funil de Vendas Solar) e metas dos vendedores ----
  const anoDaRota = (req) => {
    const ano = Number(req.params.ano)
    if (!Number.isInteger(ano) || ano < 2020 || ano > 2100) throw Object.assign(new Error('Ano inválido'), { status: 400 })
    return ano
  }
  router.get('/metas-comerciais/:ano', async (req, res) => {
    try {
      const ano = anoDaRota(req)
      const linhas = await clientePg().rows(`select dados from ${TABELA_SQL} where tipo = 'config' and entidade = 'vendas' and chave = $1`, [`metas-comercial:${ano}`])
      const dados = jsonb(linhas[0]?.dados) ?? null
      res.set('Cache-Control', 'no-store')
      res.json({ ano, existe: Boolean(dados), dados, mixPadrao: MIX_PADRAO })
    } catch (err) { responderErro(res, err) }
  })
  router.put('/metas-comerciais/:ano', async (req, res) => {
    try {
      const token = process.env.METAS_TOKEN
      if (token && !igual(req.get('X-Metas-Token'), token)) return res.status(401).json({ error: 'Código das metas inválido' })
      const ano = anoDaRota(req)
      const dados = validarMetasComerciais(ano, req.body)
      await clientePg().upsert([{ tipo: 'config', entidade: 'vendas', chave: `metas-comercial:${ano}`, dados }])
      res.json({ ano, ok: true, dados })
    } catch (err) { responderErro(res, err) }
  })
  // Metas por vendedor do ano (as mesmas da aba Vendas: valor mínimo e previsto de vendas por mês).
  router.get('/metas-vendedores/:ano', async (req, res) => {
    try {
      const ano = anoDaRota(req)
      const linhas = await clientePg().rows(`select dados from ${TABELA_SQL} where tipo = 'config' and entidade = 'vendas' and chave like $1`, [`meta:%${ano}`])
      const lista = linhas.map((l) => jsonb(l.dados)).filter((d) => d && d.vendedor && Number(d.ano) === ano)
        .map((d) => ({ vendedor: d.vendedor, valorMinimo: d.valorMinimo, valorPrevisto: d.valorPrevisto }))
      res.set('Cache-Control', 'no-store')
      res.json({ ano, vendedores: lista })
    } catch (err) { responderErro(res, err) }
  })

  // ---- Gestão diária da Engenharia ----
  const escritaLiberada = (req) => {
    const token = process.env.METAS_TOKEN
    return !token || igual(req.get('X-Metas-Token'), token)
  }

  const gestao = async () => {
    const p = await projetos()
    const itens = montarGestao(p.cards, { prazos })
    const daEng = new Map(itens.map((i) => [chaveAcao(i.codigo, i.funil), i]))
    // Card em qualquer funil (busca pelo código): o da Engenharia quando houver, senão o card avulso.
    const acharCard = (codigo, funil) => daEng.get(chaveAcao(codigo, funil)) ?? buscarPorCodigo(p.cards, codigo, { prazos }).find((i) => i.funil === funil) ?? null
    return { atualizadoEm: p.atualizadoEm, itens, acharCard, cards: p.cards }
  }

  // Busca pelo código: o card em todos os funis em que está, com a ação aberta de cada posição (se ainda na mesma etapa).
  router.get('/engenharia/buscar/:codigo', async (req, res) => {
    try {
      const codigo = String(req.params.codigo)
      if (!/^\d{1,9}$/.test(codigo)) return res.status(400).json({ error: 'Código inválido' })
      const { cards } = await gestao()
      const linhas = await clientePg().todas('config', ENTIDADE_ACOES)
      const abertas = new Map(linhas.filter((x) => x.chave.startsWith(`acao:${codigo}:`) && x.dados && !x.dados.concluida).map((x) => [x.chave, x.dados]))
      const mesma = (a, b) => String(a ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '') === String(b ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      const itens = buscarPorCodigo(cards, codigo, { prazos }).map(({ prioridade: _p, ...resto }) => {
        const a = abertas.get(chaveAcao(resto.codigo, resto.funil)) ?? null
        return { ...resto, acao: a && mesma(a.etapa, resto.etapa) ? a : null }
      })
      res.set('Cache-Control', 'no-store')
      res.json({ codigo, itens })
    } catch (err) { responderErro(res, err) }
  })

  router.get('/engenharia/gestao', async (_req, res) => {
    try {
      const { atualizadoEm, itens: daEng, acharCard } = await gestao()
      const linhas = await clientePg().todas('config', ENTIDADE_ACOES)
        .then((l) => l.filter((x) => x.chave.startsWith('acao:')))
      // Ação aberta em card fora da Engenharia (combinada pela busca do código): o card entra na lista como avulso.
      const chavesEng = new Set(daEng.map((i) => chaveAcao(i.codigo, i.funil)))
      const avulsos = linhas.filter((x) => x.dados && !x.dados.concluida && !chavesEng.has(x.chave))
        .map((x) => acharCard(x.dados.codigo, x.dados.funil)).filter((i) => i && i.avulso)
      const itens = daEng.concat(avulsos)
      const { abertas, resolver } = juntarAcoes(itens, linhas, { agora: new Date(agora()) })
      if (resolver.length) await clientePg().upsert(resolver.map((r) => ({ tipo: 'config', entidade: ENTIDADE_ACOES, chave: r.chave, dados: r.dados })))
      res.set('Cache-Control', 'no-store')
      res.json({
        atualizadoEm,
        resumo: resumoGestao(daEng),
        acoes: abertas,
        itens: itens.map(({ prioridade: _p, ...resto }) => ({ ...resto, acao: abertas[chaveAcao(resto.codigo, resto.funil)] ?? null })),
      })
    } catch (err) { responderErro(res, err) }
  })

  const usuariosGroner = () => cached(`${prefixo}-usuarios`, 10 * 60 * 1000, async () => {
    if (!gronerAcoes) return []
    return (await gronerAcoes()).usuarios()
  })

  router.get('/engenharia/usuarios', async (_req, res) => {
    try { res.set('Cache-Control', 'private, max-age=300'); res.json(await usuariosGroner()) } catch (err) { responderErro(res, err) }
  })

  router.put('/engenharia/acoes/:codigo/:funil', async (req, res) => {
    try {
      if (!escritaLiberada(req)) return res.status(401).json({ error: 'Código de edição inválido' })
      const { codigo, funil } = req.params
      const { acharCard } = await gestao()
      const card = acharCard(codigo, funil)
      const campos = validarAcao({ codigo, funil }, req.body, card)
      const chave = chaveAcao(codigo, funil)
      const antes = (await clientePg().todas('config', ENTIDADE_ACOES)).find((x) => x.chave === chave)?.dados
      const agoraIso = new Date(agora()).toISOString()
      const aberta = antes && !antes.concluida ? antes : null
      const dados = {
        ...campos, codigo: Number(codigo), funil, etapa: card.etapa, concluida: false,
        criadaEm: aberta ? aberta.criadaEm : agoraIso, atualizadaEm: agoraIso,
        // Atraso e ação comum são tarefas diferentes no Groner: só reaproveita a tarefa se for do mesmo tipo.
        tarefaId: aberta && Boolean(aberta.atraso) === Boolean(campos.atraso) ? aberta.tarefaId ?? null : null,
      }
      // 1) Salva no painel (Neon) primeiro: o combinado nunca se perde se o Groner estiver lento ou fora.
      await clientePg().upsert([{ tipo: 'config', entidade: ENTIDADE_ACOES, chave, dados }])
      // 2) Grava no card do Groner (tarefa com prazo e responsável + comentário do que foi combinado).
      if (gronerAcoes) {
        const responsavelId = Number(req.body?.responsavelId) || null
        const registro = await registrarNoGroner({
          deps: await gronerAcoes(), item: card, acao: campos.acao, responsavel: campos.responsavel, responsavelId,
          prazo: campos.prazo, tarefaId: dados.tarefaId, agora: new Date(agora()), motivoAtraso: campos.motivoAtraso ?? null,
        })
        Object.assign(dados, { tarefaId: registro.tarefaId, gronerEm: registro.gronerEm, gronerErro: registro.gronerErro, responsavelId })
        await clientePg().upsert([{ tipo: 'config', entidade: ENTIDADE_ACOES, chave, dados }])
      }
      // 3) Registra o acordo no dia em que foi feito (tela "Acordos do dia"); falha aqui não desfaz o combinado.
      try {
        const agoraData = new Date(agora())
        const probe = registroAcordo({ card, acao: campos.acao, responsavel: campos.responsavel, prazo: campos.prazo, agora: agoraData })
        const antesDia = (await clientePg().todas('config', ENTIDADE_ACOES)).find((x) => x.chave === probe.chave)?.dados
        const reg = registroAcordo({ card, acao: campos.acao, responsavel: campos.responsavel, prazo: campos.prazo, agora: agoraData, antes: antesDia, tarefaId: dados.tarefaId ?? null, atraso: Boolean(campos.atraso), motivoAtraso: campos.motivoAtraso ?? null })
        await clientePg().upsert([{ tipo: 'config', entidade: ENTIDADE_ACOES, chave: reg.chave, dados: reg.dados }])
      } catch (err) { console.error('[indicadores] registro do acordo', err.message) }
      res.json({ ok: true, dados })
    } catch (err) { responderErro(res, err) }
  })

  router.get('/engenharia/acordos', async (req, res) => {
    try {
      const hoje = diaBrasilia(new Date(agora()))
      const dia = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/
      const de = dia.test(String(req.query.de ?? '')) ? String(req.query.de) : hoje
      const ate = dia.test(String(req.query.ate ?? '')) ? String(req.query.ate) : de
      if (ate < de) return res.status(400).json({ error: 'Período inválido: a data final é anterior à inicial' })
      if (Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`) > 92 * 86400_000) return res.status(400).json({ error: 'Período máximo de 92 dias' })
      const linhas = await clientePg().todas('config', ENTIDADE_ACOES)
      // ?por=prazo: cada acordo no dia combinado (prazo) em vez do dia em que foi registrado.
      const por = req.query.por === 'prazo' ? 'prazo' : 'registro'
      const itens = montarAcordos(linhas, { de, ate, hoje, por })
      const conta = (s) => itens.filter((i) => i.status === s).length
      res.set('Cache-Control', 'no-store')
      res.json({
        de, ate, hoje, por, itens,
        resumo: {
          total: itens.length, feitas: conta('feita'), abertas: conta('aberta'), vencidas: itens.filter((i) => i.vencida).length, saiu: conta('saiu'), atualizados: conta('atualizado'),
          verdes: itens.filter((i) => i.cor === 'verde').length, amarelos: itens.filter((i) => i.cor === 'amarelo').length, vermelhos: itens.filter((i) => i.cor === 'vermelho').length,
        },
      })
    } catch (err) { responderErro(res, err) }
  })

  router.get('/engenharia/colaboradores', async (req, res) => {
    try {
      const hoje = diaBrasilia(new Date(agora()))
      // ?mes=AAAA-MM: o mês inteiro (até hoje, se for o mês corrente); senão os últimos `dias` dias.
      const mes = /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(String(req.query.mes ?? '')) ? String(req.query.mes) : null
      if (mes && `${mes}-01` > hoje) return res.status(400).json({ error: 'Mês ainda não começou' })
      // ?de=&ate= (AAAA-MM-DD, até 62 dias): o período escolhido em "Acordos do dia" (usado no PDF).
      const dia = (v) => (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(v ?? '')) ? String(v) : null)
      const pDe = dia(req.query.de), pAte = dia(req.query.ate)
      const nDias = Math.min(31, Math.max(3, Number(req.query.dias) || 14))
      let de = mes ? `${mes}-01` : diaBrasilia(new Date(agora() - (nDias - 1) * 86400_000))
      const fimMes = mes ? new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10) : hoje
      let ate = fimMes < hoje ? fimMes : hoje
      if (!mes && pDe && pAte) {
        if (pDe > pAte) return res.status(400).json({ error: 'Período inválido' })
        ate = pAte < hoje ? pAte : hoje
        const min = new Date(Date.parse(`${ate}T12:00:00Z`) - 61 * 86400_000).toISOString().slice(0, 10)
        de = pDe < min ? min : pDe
        if (de > ate) de = ate
      }
      const linhas = await clientePg().todas('config', ENTIDADE_ACOES)
      const itens = montarAcordos(linhas, { de: '0000-01-01', ate: '9999-12-31', hoje })
      res.set('Cache-Control', 'no-store')
      res.json({ hoje, ...metricasColaboradores(itens), calendario: calendarioColaboradores(linhas, { de, ate }), ...(ate === hoje ? { previsao: previsaoColaboradores(linhas, { hoje, dias: 7 }) } : {}) })
    } catch (err) { responderErro(res, err) }
  })

  router.post('/engenharia/acoes/:codigo/:funil/concluir', async (req, res) => {
    try {
      if (!escritaLiberada(req)) return res.status(401).json({ error: 'Código de edição inválido' })
      const { codigo, funil } = req.params
      const chave = chaveAcao(codigo, funil)
      const atual = (await clientePg().todas('config', ENTIDADE_ACOES)).find((x) => x.chave === chave)?.dados
      if (!atual || atual.concluida) return res.status(404).json({ error: 'Não há ação aberta para este card' })
      const dados = { ...atual, concluida: true, concluidaEm: new Date(agora()).toISOString(), motivo: 'marcada como feita' }
      await clientePg().upsert([{ tipo: 'config', entidade: ENTIDADE_ACOES, chave, dados }])
      let groner = null
      if (gronerAcoes && atual.tarefaId) {
        const { acharCard } = await gestao()
        const card = acharCard(codigo, funil)
        groner = await registrarNoGroner({
          deps: await gronerAcoes(), item: card ?? { codigo: Number(codigo), funil, etapa: atual.etapa, problema: '' }, acao: atual.acao,
          responsavel: atual.responsavel, prazo: atual.prazo, tarefaId: atual.tarefaId, tipo: 'feito', agora: new Date(agora()),
        })
      }
      res.json({ ok: true, groner })
    } catch (err) { responderErro(res, err) }
  })

  router.invalidar = () => {
    invalidate(`${prefixo}-projetos`)
    invalidate(`${prefixo}-sales`)
    invalidate(`${prefixo}-pieta`)
  }

  return router
}
