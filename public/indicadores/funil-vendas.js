/*
 * Aba Vendas em uma página só (grupo Vendas de public/indicadores/index.html). Este arquivo desenha:
 *   - o CAMINHO DA VENDA (#vd-caminho): Em negociação -> Ganhos aguardando venda -> Vendas fechadas;
 *   - a parte 1, EM NEGOCIAÇÃO (#vd-funil): funil de verdade (etapas na ordem do funil 04), previsão de fechamento,
 *     negócios por vendedor e o extrato dos cards.
 * A parte 2 (Vendas fechadas) continua no index.html.
 *
 * Dados: /api/indicadores/funil-vendas (montarFunilVendas em server/indicadores.js): um item por card do funil 04, com
 * fase 'negociacao' ou 'ganho' e temVenda (venda já cadastrada). As vendas fechadas vêm do index.html
 * (window.vdVendasDaPagina). Vendedor e Cliente do topo (#es-f-vendedor, #es-f-cliente) valem para a página toda;
 * o index.html chama engFunilVendas.redesenhar() sempre que eles mudam.
 */
(function () {
  var URL = '/api/indicadores/funil-vendas';
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  var NUM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  var PREVISOES = [
    { k: 'mes', rot: 'Previsão para este mês', cor: 'var(--eng-teal)' },
    { k: 'futuro', rot: 'Previsão para os próximos meses', cor: 'var(--cat-1)' },
    { k: 'vencida', rot: 'Previsão já passou', cor: 'var(--eng-red)' },
    { k: 'sem', rot: 'Sem previsão de fechamento', cor: 'var(--eng-gray)' },
  ];
  var S = { dados: null, carregando: false, erro: null, montado: false, etapa: '', previsao: '', fechados: {}, agrupar: true, ganhosAbertos: false };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function br(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '—'; }
  function curtoBRL(v) { return v >= 1e6 ? 'R$ ' + NUM.format(v / 1e6) + ' mi' : v >= 1e3 ? 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil' : BRL.format(v); }
  // "**B2C_Residencial" vira "B2C Residencial"; "** NEGOCIAÇÃO" vira "NEGOCIAÇÃO".
  function limpo(t) { return String(t || '').replace(/^[\s*]+/, '').replace(/_+/g, ' ').replace(/->\s*$/, '').trim(); }
  function el(id) { return document.getElementById(id); }
  function hojeIso() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function soma(l) { return l.reduce(function (s, r) { return s + (r.valorProposta || 0); }, 0); }
  function plural(n, um, varios) { return n.toLocaleString('pt-BR') + ' ' + (n === 1 ? um : varios); }

  function previsaoDe(r, hoje) {
    if (!r.previsaoFechamento) return 'sem';
    if (r.previsaoFechamento < hoje) return 'vencida';
    return r.previsaoFechamento.slice(0, 7) === hoje.slice(0, 7) ? 'mes' : 'futuro';
  }

  function css() {
    if (el('fv-css')) return;
    var s = document.createElement('style');
    s.id = 'fv-css';
    s.textContent = [
      '.fv-dois { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 16px; }',
      '@media (max-width: 1000px) { .fv-dois { grid-template-columns: 1fr; } }',
      '.fv-funil { display: flex; flex-direction: column; gap: 6px; }',
      '.fv-etapa { all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 26px minmax(150px, 220px) 1fr 140px; gap: 10px; align-items: center; padding: 4px 6px; border-radius: 8px; }',
      '.fv-etapa:hover { background: var(--color-bg); }',
      '.fv-etapa:focus-visible { outline: 2px solid var(--icf-brand, currentColor); }',
      '.fv-etapa.is-sel { background: color-mix(in srgb, var(--eng-teal) 14%, transparent); }',
      '.fv-etapa-n { font-size: 11px; font-weight: 700; color: var(--color-fg-muted); text-align: right; font-variant-numeric: tabular-nums; }',
      '.fv-etapa-rot { font-size: 12.5px; font-weight: 650; color: var(--color-fg); }',
      '.fv-etapa-faixa { height: 26px; display: flex; align-items: center; }',
      '.fv-etapa-barra { height: 100%; min-width: 4px; border-radius: 4px; background: var(--eng-teal); display: flex; align-items: center; justify-content: flex-end; padding: 0 8px; box-sizing: border-box; color: #fff; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }',
      '.fv-etapa-barra.is-curta { justify-content: flex-start; background: var(--eng-teal); color: transparent; }',
      '.fv-etapa-fora { margin-left: 8px; font-size: 12px; font-weight: 700; color: var(--color-fg); font-variant-numeric: tabular-nums; }',
      '.fv-etapa-valor { font-size: 12px; color: var(--color-fg-muted); text-align: right; font-variant-numeric: tabular-nums; }',
      '.fv-limpar-etapa { all: unset; cursor: pointer; font-size: 12px; color: var(--eng-teal-text, var(--eng-teal)); text-decoration: underline; }',
      '.fv-prev { display: flex; flex-direction: column; gap: 8px; }',
      '.fv-prev-item { all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 10px 12px; border-radius: 8px; background: var(--color-bg); border-left: 4px solid var(--fv-cor); }',
      '.fv-prev-item:hover { background: color-mix(in srgb, var(--fv-cor) 10%, var(--color-bg)); }',
      '.fv-prev-item:focus-visible { outline: 2px solid var(--icf-brand, currentColor); }',
      '.fv-prev-item.is-sel { background: color-mix(in srgb, var(--fv-cor) 18%, var(--color-bg)); }',
      '.fv-prev-item b { font-size: 13px; color: var(--color-fg); }',
      '.fv-prev-item strong { font-size: 18px; color: var(--color-fg); font-variant-numeric: tabular-nums; grid-row: span 2; align-self: center; }',
      '.fv-prev-item span { font-size: 11.5px; color: var(--color-fg-muted); }',
      '.fv-vend { display: flex; flex-direction: column; gap: 8px; }',
      '.fv-vend-linha { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; gap: 3px; padding: 2px 4px; border-radius: 6px; }',
      '.fv-vend-linha:hover { background: var(--color-bg); }',
      '.fv-vend-linha:focus-visible { outline: 2px solid var(--icf-brand, currentColor); }',
      '.fv-vend-top { display: flex; justify-content: space-between; gap: 10px; font-size: 12.5px; color: var(--color-fg); }',
      '.fv-vend-top b { font-variant-numeric: tabular-nums; white-space: nowrap; }',
      '.fv-vend-top small { color: var(--color-fg-muted); font-weight: 500; margin-left: 6px; }',
      '.fv-trilho { height: 7px; border-radius: 4px; background: var(--color-bg); overflow: hidden; }',
      '.fv-cheio { height: 100%; border-radius: 4px; background: var(--cat-2); }',
      '.fv-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 650; }',
      '.fv-pill--sim { background: color-mix(in srgb, var(--eng-green) 18%, transparent); color: var(--eng-green); }',
      '.fv-pill--nao { background: color-mix(in srgb, var(--eng-orange) 18%, transparent); color: var(--eng-orange); }',
      '.fv-vencida { color: var(--eng-red); font-weight: 650; }',
      '.fv-aviso { padding: 16px; text-align: center; color: var(--color-fg-muted); }',
      '.fv-extrato td.fv-quebra { white-space: normal; min-width: 140px; }',
      '.fv-filtro-ativo { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12.5px; color: var(--color-fg-muted); }',
      '.fv-chip { all: unset; cursor: pointer; padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--eng-teal) 16%, transparent); color: var(--color-fg); font-weight: 650; }',
      '.fv-chip::after { content: " ×"; color: var(--color-fg-muted); }'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---- estrutura fixa da parte 1 ----
  function montar() {
    if (S.montado || !el('vd-funil')) return;
    S.montado = true;
    el('vd-funil').innerHTML =
      '<section class="eng-kpi-row">' +
        kpi('teal', 'Cards em negociação', 'fv-k-qtd', 'no Funil de Vendas (04)') +
        kpi('gray', 'Valor em propostas', 'fv-k-valor', 'proposta aceita; sem ela, a última') +
        kpi('green', 'Com proposta aceita', 'fv-k-aprov', '') +
        kpi('orange', 'Sem proposta aceita', 'fv-k-naprov', '') +
      '</section>' +
      '<div class="fv-filtro-ativo" id="fv-filtro-ativo" hidden></div>' +
      '<div class="fv-dois">' +
        painel('Funil: etapa por etapa', 'fv-n-funil', '<p class="es-extrato-ajuda">Quantos cards há em cada etapa, na ordem em que o negócio anda no Groner, e quanto somam as propostas deles.</p><div class="fv-funil" id="fv-funil"></div>') +
        painel('Previsão de fechamento', 'fv-n-prev', '<p class="es-extrato-ajuda">Data em que o vendedor espera fechar o negócio. Clique para ver só esses cards.</p><div class="fv-prev" id="fv-prev"></div>') +
      '</div>' +
      painel('Negócios por vendedor', 'fv-n-vend', '<p class="es-extrato-ajuda">Cards em negociação de cada vendedor e o valor das propostas. Clique num nome para filtrar a página toda por ele.</p><div class="fv-vend" id="fv-vend"></div>') +
      '<section class="eng-panel"><div class="eng-panel-head"><h2>Cards em negociação</h2><span class="eng-panel-note" id="fv-n-extrato"></span>' +
        '<label class="es-agrupar"><input type="checkbox" id="fv-agrupar" checked> Agrupar por vendedor</label></div>' +
        '<p class="es-extrato-ajuda">Um card por linha, com os filtros acima. <b>Etapa</b> é onde o card está no Funil de Vendas e desde quando. ' +
        'Clique no nome do vendedor para abrir ou fechar o grupo.</p>' +
        '<div class="eng-exec-table-wrap es-extrato-wrap"><table class="eng-exec-table es-extrato fv-extrato"><thead id="fv-thead"></thead>' +
        '<tbody id="fv-tbody"></tbody><tfoot id="fv-tfoot"></tfoot></table></div>' +
      '</section>';

    el('fv-agrupar').addEventListener('change', function () { S.agrupar = el('fv-agrupar').checked; desenhar(); });
    // Cliques: etapa do funil, previsão, vendedor (filtra a página toda), grupo do extrato, chips de filtro e passos do caminho.
    document.addEventListener('click', function (e) {
      var alvo = e.target.closest('[data-fv]');
      if (!alvo || !el('eng-view-sales').contains(alvo)) return;
      var tipo = alvo.dataset.fv, valor = alvo.dataset.valor || '';
      if (tipo === 'etapa') { S.etapa = S.etapa === valor ? '' : valor; desenhar(); }
      else if (tipo === 'previsao') { S.previsao = S.previsao === valor ? '' : valor; desenhar(); }
      else if (tipo === 'vendedor') {
        var sel = el('es-f-vendedor');
        sel.value = sel.value === valor ? '' : valor;
        sel.dispatchEvent(new Event('change'));
      } else if (tipo === 'grupo') {
        if (S.fechados[valor]) delete S.fechados[valor]; else S.fechados[valor] = true;
        desenhar();
        var de_novo = el('vd-funil').querySelector('[data-fv="grupo"][data-valor="' + CSS.escape(valor) + '"]');
        if (de_novo) de_novo.focus();
      } else if (tipo === 'ir') {
        var destino = el(valor);
        if (destino) destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (tipo === 'ganhos') { S.ganhosAbertos = !S.ganhosAbertos; desenharCaminho(); }
    });
  }

  function kpi(cor, rotulo, id, sub) {
    return '<div class="eng-kpi eng-kpi--' + cor + '"><div class="eng-kpi-label">' + esc(rotulo.toUpperCase()) + '</div>' +
      '<div class="eng-kpi-value" id="' + id + '">—</div><div class="eng-kpi-sub" id="' + id + '-sub">' + esc(sub) + '</div></div>';
  }
  function painel(titulo, idNota, corpo) {
    return '<section class="eng-panel"><div class="eng-panel-head"><h2>' + esc(titulo) + '</h2><span class="eng-panel-note" id="' + idNota + '"></span></div>' + corpo + '</section>';
  }

  // ---- filtros: Vendedor e Cliente vêm do topo da página ----
  function filtroPagina() {
    return { vendedor: (el('es-f-vendedor') || {}).value || '', cliente: ((el('es-f-cliente') || {}).value || '').trim() };
  }
  function daPagina(lista) {
    var f = filtroPagina();
    return lista.filter(function (r) {
      if (f.vendedor && r.vendedor !== f.vendedor) return false;
      if (f.cliente && semAcento(r.nome).indexOf(semAcento(f.cliente)) < 0) return false;
      return true;
    });
  }

  // ---- caminho da venda ----
  function desenharCaminho() {
    var raiz = el('vd-caminho');
    if (!raiz || !S.dados) return;
    var cards = daPagina(S.dados);
    var neg = cards.filter(function (r) { return r.fase === 'negociacao'; });
    var ganhos = cards.filter(function (r) { return r.fase === 'ganho' && !r.temVenda; });
    var vendas = window.vdVendasDaPagina ? window.vdVendasDaPagina() : [];
    var valorVendas = vendas.reduce(function (s, r) { return s + (r.valorTotal || 0); }, 0);
    function passo(cor, rot, num, unidade, valor, txt, attrs) {
      return '<button type="button" class="vd-passo" style="--vd-cor:' + cor + '" ' + attrs + '>' +
        '<span class="vd-passo-rot">' + esc(rot) + '</span>' +
        '<span class="vd-passo-num">' + num.toLocaleString('pt-BR') + '<small>' + esc(unidade) + '</small></span>' +
        '<span class="vd-passo-valor">' + esc(valor) + '</span>' +
        '<span class="vd-passo-txt">' + txt + '</span></button>';
    }
    raiz.innerHTML =
      passo('var(--eng-teal)', '1 · Em negociação', neg.length, neg.length === 1 ? 'card' : 'cards', BRL.format(soma(neg)) + ' em propostas',
        'No Funil de Vendas (04), ainda sem fechar. Detalhes na parte 1, abaixo.', 'data-fv="ir" data-valor="vd-secao-negociacao"') +
      '<span class="vd-seta" aria-hidden="true">→</span>' +
      passo('var(--eng-orange)', 'Ganhos, aguardando venda', ganhos.length, ganhos.length === 1 ? 'card' : 'cards', BRL.format(soma(ganhos)) + ' em propostas',
        'Negócio ganho no funil (contrato em emissão), mas a venda ainda não foi cadastrada no Groner. Clique para ver quais são.',
        'data-fv="ganhos" aria-expanded="' + S.ganhosAbertos + '" aria-controls="vd-ganhos"') +
      '<span class="vd-seta" aria-hidden="true">→</span>' +
      passo('var(--eng-green)', '2 · Vendas fechadas', vendas.length, vendas.length === 1 ? 'venda' : 'vendas', BRL.format(valorVendas) + ' vendidos',
        'Vendas cadastradas no Groner. Detalhes na parte 2, abaixo.', 'data-fv="ir" data-valor="vd-secao-vendas"');

    var lista = el('vd-ganhos');
    if (!lista) {
      lista = document.createElement('section');
      lista.id = 'vd-ganhos';
      lista.className = 'eng-panel vd-ganhos';
      raiz.insertAdjacentElement('afterend', lista);
    }
    lista.hidden = !S.ganhosAbertos;
    if (S.ganhosAbertos) {
      lista.innerHTML = '<div class="eng-panel-head"><h2>Ganhos aguardando venda</h2><span class="eng-panel-note">' + plural(ganhos.length, 'card', 'cards') +
        ' · ' + BRL.format(soma(ganhos)) + '</span></div>' +
        '<p class="es-extrato-ajuda">Cards na etapa de negócio ganho do Funil de Vendas sem venda cadastrada. Quando a venda for lançada no Groner, o card sai daqui e entra em Vendas fechadas.</p>' +
        '<div class="eng-exec-table-wrap"><table class="eng-exec-table es-extrato"><thead><tr><th>Cliente</th><th>Vendedor</th><th>Etapa</th><th class="num">Valor da proposta</th></tr></thead><tbody>' +
        (ganhos.length ? ganhos.sort(function (a, b) { return String(b.entradaEtapa || '').localeCompare(String(a.entradaEtapa || '')); }).map(function (r) {
          return '<tr><td class="es-cliente"><span class="es-cliente-nome">' + esc(r.nome || '—') + '</span><span class="es-sub">Card ' + esc(r.codigo) + '</span></td>' +
            '<td>' + esc(r.vendedor || '—') + '</td><td><span class="es-cliente-nome">' + esc(limpo(r.etapa)) + '</span>' +
            (r.entradaEtapa ? '<span class="es-sub">desde ' + br(r.entradaEtapa.slice(0, 10)) + '</span>' : '') + '</td>' +
            '<td class="num">' + (r.valorProposta ? BRL.format(r.valorProposta) : '—') + '</td></tr>';
        }).join('') : '<tr><td colspan="4" class="es-sem">Nenhum card com os filtros escolhidos.</td></tr>') +
        '</tbody></table></div>';
    }
  }

  // ---- parte 1 ----
  function desenhar() {
    if (!el('vd-funil')) return;
    css(); montar();
    if (S.erro) { el('vd-funil').insertAdjacentHTML('afterbegin', ''); el('fv-n-funil').textContent = 'Não foi possível carregar: ' + S.erro; return; }
    if (!S.dados) { el('fv-n-funil').textContent = 'Carregando…'; return; }
    desenharCaminho();

    var hoje = hojeIso();
    var neg = daPagina(S.dados).filter(function (r) { return r.fase === 'negociacao'; });
    // Os blocos de etapa e previsão mostram tudo (para dar o contexto); o extrato e os números respeitam a etapa/previsão escolhidas.
    var linhas = neg.filter(function (r) {
      if (S.etapa && r.etapa !== S.etapa) return false;
      if (S.previsao && previsaoDe(r, hoje) !== S.previsao) return false;
      return true;
    });

    // Filtros ativos da parte 1
    var chips = [];
    if (S.etapa) chips.push('<button type="button" class="fv-chip" data-fv="etapa" data-valor="' + esc(S.etapa) + '" title="Tirar o filtro">Etapa: ' + esc(limpo(S.etapa)) + '</button>');
    if (S.previsao) chips.push('<button type="button" class="fv-chip" data-fv="previsao" data-valor="' + S.previsao + '" title="Tirar o filtro">' + esc(PREVISOES.find(function (p) { return p.k === S.previsao; }).rot) + '</button>');
    el('fv-filtro-ativo').hidden = !chips.length;
    el('fv-filtro-ativo').innerHTML = chips.length ? 'Mostrando só: ' + chips.join('') : '';

    // Números
    var aceitas = linhas.filter(function (r) { return r.aprovada; });
    var sem = linhas.filter(function (r) { return !r.aprovada; });
    el('fv-k-qtd').textContent = linhas.length.toLocaleString('pt-BR');
    el('fv-k-valor').textContent = BRL.format(soma(linhas));
    el('fv-k-aprov').textContent = BRL.format(soma(aceitas));
    el('fv-k-aprov-sub').textContent = plural(aceitas.length, 'card', 'cards') + ' com proposta aceita pelo cliente';
    el('fv-k-naprov').textContent = BRL.format(soma(sem));
    el('fv-k-naprov-sub').textContent = plural(sem.length, 'card', 'cards') + ' ainda sem proposta aceita';

    // Funil na ordem das etapas
    var porEtapa = {};
    neg.forEach(function (r) {
      var k = r.etapa;
      if (!porEtapa[k]) porEtapa[k] = { etapa: k, ordem: r.ordemEtapa == null ? 90 : r.ordemEtapa, qtd: 0, valor: 0 };
      porEtapa[k].qtd++; porEtapa[k].valor += r.valorProposta || 0;
    });
    var etapas = Object.keys(porEtapa).map(function (k) { return porEtapa[k]; }).sort(function (a, b) { return a.ordem - b.ordem || b.qtd - a.qtd; });
    var max = Math.max.apply(null, [1].concat(etapas.map(function (e) { return e.qtd; })));
    el('fv-n-funil').textContent = plural(etapas.length, 'etapa', 'etapas');
    el('fv-funil').innerHTML = etapas.length ? etapas.map(function (e, i) {
      var pct = Math.max(3, e.qtd / max * 100), curta = pct < 14;
      return '<button type="button" class="fv-etapa' + (S.etapa === e.etapa ? ' is-sel' : '') + '" data-fv="etapa" data-valor="' + esc(e.etapa) + '" aria-pressed="' + (S.etapa === e.etapa) + '"' +
        ' title="' + esc(limpo(e.etapa) + ': ' + plural(e.qtd, 'card', 'cards') + ' · ' + BRL.format(e.valor)) + '">' +
        '<span class="fv-etapa-n">' + (i + 1) + '</span><span class="fv-etapa-rot">' + esc(limpo(e.etapa)) + '</span>' +
        '<span class="fv-etapa-faixa"><span class="fv-etapa-barra' + (curta ? ' is-curta' : '') + '" style="width:' + pct + '%">' + e.qtd + '</span>' +
        (curta ? '<span class="fv-etapa-fora">' + e.qtd + '</span>' : '') + '</span>' +
        '<span class="fv-etapa-valor">' + curtoBRL(e.valor) + '</span></button>';
    }).join('') : '<p class="fv-aviso">Nenhum card em negociação com os filtros escolhidos.</p>';

    // Previsão de fechamento, em frases
    var porPrev = { mes: [], futuro: [], vencida: [], sem: [] };
    neg.filter(function (r) { return !S.etapa || r.etapa === S.etapa; }).forEach(function (r) { porPrev[previsaoDe(r, hoje)].push(r); });
    el('fv-n-prev').textContent = '';
    el('fv-prev').innerHTML = PREVISOES.map(function (p) {
      var l = porPrev[p.k];
      return '<button type="button" class="fv-prev-item' + (S.previsao === p.k ? ' is-sel' : '') + '" style="--fv-cor:' + p.cor + '" data-fv="previsao" data-valor="' + p.k + '" aria-pressed="' + (S.previsao === p.k) + '">' +
        '<b>' + esc(p.rot) + '</b><strong>' + l.length + '</strong><span>' + (l.length ? BRL.format(soma(l)) + ' em propostas' : 'nenhum card') + '</span></button>';
    }).join('');

    // Vendedores
    var porVend = {};
    linhas.forEach(function (r) { var k = r.vendedor || 'Sem vendedor'; if (!porVend[k]) porVend[k] = { k: k, qtd: 0, valor: 0 }; porVend[k].qtd++; porVend[k].valor += r.valorProposta || 0; });
    var vend = Object.keys(porVend).map(function (k) { return porVend[k]; }).sort(function (a, b) { return b.qtd - a.qtd || b.valor - a.valor; });
    var maxV = Math.max.apply(null, [1].concat(vend.map(function (v) { return v.qtd; })));
    el('fv-n-vend').textContent = plural(vend.length, 'vendedor', 'vendedores');
    el('fv-vend').innerHTML = vend.length ? vend.map(function (v) {
      return '<button type="button" class="fv-vend-linha" data-fv="vendedor" data-valor="' + esc(v.k) + '" title="Filtrar a página por ' + esc(v.k) + '">' +
        '<span class="fv-vend-top"><span>' + esc(v.k) + '</span><b>' + plural(v.qtd, 'card', 'cards') + '<small>' + curtoBRL(v.valor) + '</small></b></span>' +
        '<span class="fv-trilho"><span class="fv-cheio" style="width:' + Math.max(2, v.qtd / maxV * 100) + '%"></span></span></button>';
    }).join('') : '<p class="fv-aviso">Sem cards.</p>';

    desenharExtrato(linhas, hoje);
  }

  function desenharExtrato(linhas, hoje) {
    var total = soma(linhas);
    var comVendedor = !S.agrupar, colunas = comVendedor ? 7 : 6;
    el('fv-thead').innerHTML = '<tr><th>Cliente</th>' + (comVendedor ? '<th>Vendedor</th>' : '') +
      '<th>Etapa</th><th>Previsão de fechamento</th><th>Tipo</th><th class="num">Valor da proposta</th><th>Proposta aceita</th></tr>';
    el('fv-n-extrato').textContent = plural(linhas.length, 'card', 'cards') + ' · ' + BRL.format(total);
    function linha(r) {
      var vencida = r.previsaoFechamento && r.previsaoFechamento < hoje;
      return '<tr>' +
        '<td class="es-cliente"><span class="es-cliente-nome">' + esc(r.nome || '—') + '</span><span class="es-sub">Card ' + esc(r.codigo) +
          (r.cidade ? ' · ' + esc(r.cidade) + (r.uf ? '/' + esc(r.uf) : '') : '') + '</span></td>' +
        (comVendedor ? '<td>' + esc(r.vendedor || '—') + '</td>' : '') +
        '<td class="fv-quebra"><span class="es-cliente-nome">' + esc(limpo(r.etapa)) + '</span>' + (r.entradaEtapa ? '<span class="es-sub">desde ' + br(r.entradaEtapa.slice(0, 10)) + '</span>' : '') + '</td>' +
        '<td' + (vencida ? ' class="fv-vencida" title="A data prevista já passou"' : '') + '>' + (r.previsaoFechamento ? br(r.previsaoFechamento) : '<span class="es-sem">Sem previsão</span>') + '</td>' +
        '<td class="fv-quebra">' + esc(limpo(r.tipoNegocio || r.tipoProjeto) || '—') + '</td>' +
        '<td class="num">' + (r.valorProposta ? BRL.format(r.valorProposta) : '<span class="es-sem">Sem proposta</span>') + '</td>' +
        '<td>' + (r.aprovada ? '<span class="fv-pill fv-pill--sim">Sim</span>' : '<span class="fv-pill fv-pill--nao">Não</span>') + '</td>' +
        '</tr>';
    }
    var html;
    if (!linhas.length) html = '<tr><td colspan="' + colunas + '" class="es-sem">Nenhum card com os filtros escolhidos.</td></tr>';
    else if (S.agrupar) {
      var grupos = {};
      linhas.forEach(function (r) { var k = r.vendedor || 'Sem vendedor'; if (!grupos[k]) grupos[k] = { k: k, l: [], valor: 0 }; grupos[k].l.push(r); grupos[k].valor += r.valorProposta || 0; });
      html = Object.keys(grupos).map(function (k) { return grupos[k]; }).sort(function (a, b) { return b.valor - a.valor || a.k.localeCompare(b.k, 'pt-BR'); }).map(function (g) {
        var aberto = !S.fechados[g.k];
        return '<tr class="es-grupo"><td colspan="' + colunas + '"><button type="button" class="es-grupo-btn" data-fv="grupo" data-valor="' + esc(g.k) + '" aria-expanded="' + aberto + '"><b>' + esc(g.k) + '</b><span>' +
          plural(g.l.length, 'card', 'cards') + '</span><span class="es-grupo-total">' + BRL.format(g.valor) + '</span></button></td></tr>' +
          (aberto ? g.l.sort(function (a, b) { return (b.valorProposta || 0) - (a.valorProposta || 0); }).map(linha).join('') : '');
      }).join('');
    } else html = linhas.slice().sort(function (a, b) { return (b.valorProposta || 0) - (a.valorProposta || 0); }).map(linha).join('');
    el('fv-tbody').innerHTML = html;
    el('fv-tfoot').innerHTML = linhas.length ? '<tr><td colspan="' + (colunas - 2) + '">Total · ' + plural(linhas.length, 'card', 'cards') + '</td><td class="num">' + BRL.format(total) + '</td><td></td></tr>' : '';
  }

  function carregar() {
    if (S.carregando || S.dados) return;
    S.carregando = true;
    fetch(URL, { headers: { accept: 'application/json' } }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (b) { throw new Error(b.error || ('Erro ' + r.status)); });
      return r.json();
    }).then(function (d) {
      S.dados = Array.isArray(d) ? d : [];
      S.erro = null;
      // Vendedor e Cliente do topo passam a listar também os nomes dos cards em negociação.
      window.vdExtras = {
        vendedores: S.dados.map(function (r) { return r.vendedor; }).filter(Boolean),
        clientes: S.dados.map(function (r) { return r.nome; }).filter(Boolean),
      };
      if (window.vdReconstruirFiltros) window.vdReconstruirFiltros();
    }, function (e) { S.erro = e.message; })
      .then(function () { S.carregando = false; desenhar(); });
  }

  window.engFunilVendas = {
    mostrar: function () { css(); montar(); desenhar(); carregar(); },
    redesenhar: function () { if (S.montado) desenhar(); },
  };
})();
