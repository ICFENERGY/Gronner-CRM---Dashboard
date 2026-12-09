/*
 * Funil de Vendas dentro da aba Vendas (public/indicadores/index.html, visão "sales"), no mesmo padrão visual dela:
 *   - indicadores Em negociação, Propostas aceitas e Ganhos sem venda (cartões eng-kpi);
 *   - roscas "Funil de Vendas · Etapas" e "Previsão de Fechamento" (o mesmo drawSimplePie da página, via window.vdGraficos);
 *   - "Extrato · Funil de Vendas" (mesmo estilo do extrato de vendas).
 *
 * Dados: /api/indicadores/funil-vendas (montarFunilVendas em server/indicadores.js): um item por card do funil 04, com
 * fase 'negociacao' ou 'ganho', temVenda (venda já cadastrada) e ordemEtapa (posição da etapa no funil).
 * Vendedor e Cliente do topo (#es-f-vendedor, #es-f-cliente) filtram também esta parte; Ano, Mês e Status são só das
 * vendas. O index.html chama engFunilVendas.redesenhar() sempre que os filtros mudam.
 */
(function () {
  var URL = '/api/indicadores/funil-vendas';
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  var NUM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  var PREVISOES = [
    { k: 'mes', rot: 'Este mês', cor: 'var(--eng-teal)' },
    { k: 'futuro', rot: 'Próximos meses', cor: 'var(--cat-1)' },
    { k: 'vencida', rot: 'Data já passou', cor: 'var(--eng-red)' },
    { k: 'sem', rot: 'Sem previsão', cor: 'var(--cat-outros)' },
  ];
  var S = { dados: null, carregando: false, erro: null, ligado: false, fechados: {} };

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
      '.fv-extrato td.fv-quebra { white-space: normal; min-width: 140px; }',
      '.fv-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 650; }',
      '.fv-pill--sim { background: color-mix(in srgb, var(--eng-green) 18%, transparent); color: var(--eng-green); }',
      '.fv-pill--nao { background: color-mix(in srgb, var(--eng-orange) 18%, transparent); color: var(--eng-orange); }',
      '.fv-vencida { color: var(--eng-red); font-weight: 650; }',
      '.es-agrupar select { font: inherit; font-size: 12px; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--color-border-line); background: var(--color-panel); color: var(--color-fg); }',
      '.es-agrupar + .es-agrupar { margin-left: 10px; }'
    ].join('\n');
    document.head.appendChild(s);
  }

  function ligar() {
    if (S.ligado || !el('fv-tbody')) return;
    S.ligado = true;
    ['fv-mostrar', 'fv-etapa', 'fv-agrupar'].forEach(function (id) { el(id).addEventListener('change', desenharExtrato); });
    el('fv-tbody').addEventListener('click', function (e) {
      var g = e.target.closest('.es-grupo-btn');
      if (!g) return;
      var nome = g.dataset.grupo;
      if (S.fechados[nome]) delete S.fechados[nome]; else S.fechados[nome] = true;
      desenharExtrato();
      var de_novo = el('fv-tbody').querySelector('.es-grupo-btn[data-grupo="' + CSS.escape(nome) + '"]');
      if (de_novo) de_novo.focus();
    });
  }

  // Vendedor e Cliente do topo valem também aqui.
  function daPagina() {
    var vendedores = window.CaixaFiltro ? CaixaFiltro.valores(el('es-f-vendedor')) : [];
    var cliente = ((el('es-f-cliente') || {}).value || '').trim();
    return (S.dados || []).filter(function (r) {
      if (vendedores.length && vendedores.indexOf(r.vendedor) < 0) return false;
      if (cliente && semAcento(r.nome).indexOf(semAcento(cliente)) < 0) return false;
      return true;
    });
  }

  function desenhar() {
    if (!el('vd-k-neg')) return;
    css(); ligar();
    if (S.erro) { el('vd-k-neg-sub').textContent = 'Não foi possível carregar: ' + S.erro; return; }
    if (!S.dados) { el('vd-k-neg-sub').textContent = 'carregando…'; return; }
    var hoje = hojeIso();
    var cards = daPagina();
    var neg = cards.filter(function (r) { return r.fase === 'negociacao'; });
    var aceitas = neg.filter(function (r) { return r.aprovada; });
    var ganhos = cards.filter(function (r) { return r.fase === 'ganho' && !r.temVenda; });

    // Indicadores
    el('vd-k-neg').textContent = neg.length.toLocaleString('pt-BR');
    el('vd-k-neg-sub').textContent = BRL.format(soma(neg)) + ' em propostas';
    el('vd-k-aceitas').textContent = BRL.format(soma(aceitas));
    el('vd-k-aceitas-sub').textContent = plural(aceitas.length, 'card', 'cards') + ' em negociação';
    el('vd-k-ganhos').textContent = ganhos.length.toLocaleString('pt-BR');
    el('vd-k-ganhos-sub').textContent = BRL.format(soma(ganhos)) + ' · venda não cadastrada';

    // Rosca: etapas do funil, na ordem em que o negócio anda (a legenda segue essa ordem)
    var porEtapa = {};
    neg.forEach(function (r) {
      if (!porEtapa[r.etapa]) porEtapa[r.etapa] = { label: limpo(r.etapa), value: 0, ordem: r.ordemEtapa == null ? 90 : r.ordemEtapa };
      porEtapa[r.etapa].value++;
    });
    var etapas = Object.keys(porEtapa).map(function (k) { return porEtapa[k]; }).sort(function (a, b) { return a.ordem - b.ordem; });
    el('vd-etapas-note').textContent = plural(neg.length, 'card', 'cards') + ' · ' + plural(etapas.length, 'etapa', 'etapas') + ' (na ordem do funil).';
    // Previsão de fechamento: quatro grupos com cor fixa
    var porPrev = {};
    neg.forEach(function (r) { var k = previsaoDe(r, hoje); porPrev[k] = (porPrev[k] || 0) + 1; });
    var prev = PREVISOES.filter(function (p) { return porPrev[p.k]; }).map(function (p) { return { label: p.rot, value: porPrev[p.k], color: p.cor }; });
    el('vd-prev-note').textContent = plural(neg.length, 'card', 'cards') + ' em negociação · data prevista pelo vendedor.';
    if (window.vdGraficos) {
      window.vdGraficos.pizza('#vd-etapas-donut', '#vd-etapas-legend', window.vdGraficos.cores(etapas.map(function (e) { return { label: e.label, value: e.value }; })));
      window.vdGraficos.pizza('#vd-prev-donut', '#vd-prev-legend', prev);
    }

    // Etapas do seletor do extrato
    var sel = el('fv-etapa'), antes = sel.value;
    sel.innerHTML = '<option value="">Todas as etapas</option>' + etapas.map(function (e) { return '<option value="' + esc(e.label) + '">' + esc(e.label) + ' (' + e.value + ')</option>'; }).join('');
    if (etapas.some(function (e) { return e.label === antes; })) sel.value = antes;
    desenharExtrato();
  }

  function desenharExtrato() {
    if (!S.dados || !el('fv-tbody')) return;
    var hoje = hojeIso();
    var mostrar = el('fv-mostrar').value, etapas = window.CaixaFiltro ? CaixaFiltro.valores(el('fv-etapa')) : [], agrupar = el('fv-agrupar').checked;
    el('fv-etapa').disabled = mostrar !== 'negociacao';
    var linhas = daPagina().filter(function (r) {
      if (mostrar === 'ganhos') return r.fase === 'ganho' && !r.temVenda;
      return r.fase === 'negociacao' && (!etapas.length || etapas.indexOf(limpo(r.etapa)) >= 0);
    });
    var total = soma(linhas);
    var comVendedor = !agrupar, colunas = comVendedor ? 8 : 7;
    el('fv-thead').innerHTML = '<tr><th>Cliente</th>' + (comVendedor ? '<th>Vendedor</th>' : '') +
      '<th>Etapa</th><th>Previsão de fechamento</th><th>Tipo</th><th>Cidade / UF</th><th class="num">Valor da proposta</th><th>Proposta aceita</th></tr>';
    el('fv-n-extrato').textContent = plural(linhas.length, 'card', 'cards') + ' · ' + BRL.format(total);
    function linha(r) {
      var vencida = r.previsaoFechamento && r.previsaoFechamento < hoje;
      return '<tr>' +
        '<td class="es-cliente"><span class="es-cliente-nome">' + esc(r.nome || '—') + '</span><span class="es-sub">Card ' + esc(r.codigo) + '</span></td>' +
        (comVendedor ? '<td>' + esc(r.vendedor || '—') + '</td>' : '') +
        '<td class="fv-quebra"><span class="es-cliente-nome">' + esc(limpo(r.etapa)) + '</span>' + (r.entradaEtapa ? '<span class="es-sub">desde ' + br(r.entradaEtapa.slice(0, 10)) + '</span>' : '') + '</td>' +
        '<td' + (vencida ? ' class="fv-vencida" title="A data prevista já passou"' : '') + '>' + (r.previsaoFechamento ? br(r.previsaoFechamento) : '<span class="es-sem">Sem previsão</span>') + '</td>' +
        '<td class="fv-quebra">' + esc(limpo(r.tipoNegocio || r.tipoProjeto) || '—') + '</td>' +
        '<td class="fv-quebra">' + esc(r.cidade || '—') + (r.uf ? ' / ' + esc(r.uf) : '') + '</td>' +
        '<td class="num">' + (r.valorProposta ? BRL.format(r.valorProposta) : '<span class="es-sem">Sem proposta</span>') + '</td>' +
        '<td>' + (r.aprovada ? '<span class="fv-pill fv-pill--sim">Sim</span>' : '<span class="fv-pill fv-pill--nao">Não</span>') + '</td>' +
        '</tr>';
    }
    var porValor = function (a, b) { return (b.valorProposta || 0) - (a.valorProposta || 0); };
    var html;
    if (!linhas.length) html = '<tr><td colspan="' + colunas + '" class="es-sem">Nenhum card com os filtros escolhidos.</td></tr>';
    else if (agrupar) {
      var grupos = {};
      linhas.forEach(function (r) { var k = r.vendedor || 'Sem vendedor'; if (!grupos[k]) grupos[k] = { k: k, l: [], valor: 0 }; grupos[k].l.push(r); grupos[k].valor += r.valorProposta || 0; });
      html = Object.keys(grupos).map(function (k) { return grupos[k]; }).sort(function (a, b) { return b.valor - a.valor || a.k.localeCompare(b.k, 'pt-BR'); }).map(function (g) {
        var aberto = !S.fechados[g.k];
        return '<tr class="es-grupo"><td colspan="' + colunas + '"><button type="button" class="es-grupo-btn" data-grupo="' + esc(g.k) + '" aria-expanded="' + aberto + '"><b>' + esc(g.k) + '</b><span>' +
          plural(g.l.length, 'card', 'cards') + '</span><span class="es-grupo-total">' + BRL.format(g.valor) + '</span></button></td></tr>' +
          (aberto ? g.l.sort(porValor).map(linha).join('') : '');
      }).join('');
    } else html = linhas.slice().sort(porValor).map(linha).join('');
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
      // Vendedor e Cliente do topo passam a listar também os nomes do Funil de Vendas.
      window.vdExtras = {
        vendedores: S.dados.map(function (r) { return r.vendedor; }).filter(Boolean),
        clientes: S.dados.map(function (r) { return r.nome; }).filter(Boolean),
      };
      if (window.vdReconstruirFiltros) window.vdReconstruirFiltros();
    }, function (e) { S.erro = e.message; })
      .then(function () { S.carregando = false; desenhar(); });
  }

  window.engFunilVendas = {
    mostrar: function () { css(); ligar(); desenhar(); carregar(); },
    redesenhar: function () { desenhar(); },
  };
})();
