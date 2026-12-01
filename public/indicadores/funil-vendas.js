/*
 * Funil de Vendas (aba "Funil de Vendas" do grupo Vendas), no lugar da página "Funil de Vendas" do Power BI feita com o
 * Arquivo Deals. Lê /api/indicadores/funil-vendas: um item por card que está no funil 04 numa etapa de negociação
 * (as etapas de negócio ganho, que viram venda, ficam de fora). Regras em montarFunilVendas (server/indicadores.js).
 *
 * Filtros (Ano, Mês, Status, Vendedor, Cliente) valem para a página inteira. Ano e mês são os da abertura do card.
 * Clicar numa barra de Status ou de Vendedor aplica o filtro.
 */
(function () {
  var URL = '/api/indicadores/funil-vendas';
  var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  var MES_ABR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  var NUM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  var S = { dados: null, carregando: false, erro: null, montado: false, fechados: {}, agrupar: true, espera: null };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function br(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '—'; }
  function curtoBRL(v) { return v >= 1e6 ? 'R$ ' + NUM.format(v / 1e6) + ' mi' : v >= 1e3 ? 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil' : BRL.format(v); }
  // "**B2C_Residencial" vira "B2C Residencial"; etapa "** NEGOCIAÇÃO" vira "NEGOCIAÇÃO".
  function limpo(t) { return String(t || '').replace(/^[\s*]+/, '').replace(/_+/g, ' ').replace(/->\s*$/, '').trim(); }
  function raiz() { return document.getElementById('eng-view-funvendas'); }
  function el(id) { return document.getElementById(id); }
  function hojeIso() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }

  function css() {
    if (document.getElementById('fv-css')) return;
    var s = document.createElement('style');
    s.id = 'fv-css';
    s.textContent = [
      '#eng-view-funvendas { display: flex; flex-direction: column; gap: 16px; }',
      '#eng-view-funvendas[hidden] { display: none; }',
      '.fv-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }',
      '.fv-barras { display: flex; flex-direction: column; gap: 8px; }',
      '.fv-barras--scroll { max-height: 330px; overflow: auto; padding-right: 4px; }',
      '.fv-barra { all: unset; box-sizing: border-box; display: flex; flex-direction: column; gap: 3px; width: 100%; }',
      'button.fv-barra { cursor: pointer; border-radius: 6px; padding: 2px 4px; margin: -2px -4px; width: calc(100% + 8px); }',
      'button.fv-barra:hover { background: var(--color-bg); }',
      'button.fv-barra:focus-visible { outline: 2px solid var(--icf-brand, currentColor); }',
      'button.fv-barra.is-sel { background: color-mix(in srgb, var(--eng-teal) 14%, transparent); }',
      '.fv-barra-top { display: flex; justify-content: space-between; gap: 10px; font-size: 12.5px; color: var(--color-fg); }',
      '.fv-barra-top b { font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }',
      '.fv-barra-top small { color: var(--color-fg-muted); font-weight: 500; margin-left: 6px; }',
      '.fv-trilho { height: 7px; border-radius: 4px; background: var(--color-bg); overflow: hidden; }',
      '.fv-cheio { height: 100%; border-radius: 4px; background: var(--fv-cor, var(--eng-teal)); }',
      '.fv-colunas { display: flex; align-items: flex-end; gap: 6px; height: 170px; padding-top: 18px; overflow-x: auto; }',
      '.fv-col { flex: 1 0 34px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 4px; }',
      '.fv-col-valor { font-size: 11px; font-weight: 650; color: var(--color-fg); font-variant-numeric: tabular-nums; }',
      '.fv-col-barra { width: 70%; min-height: 2px; border-radius: 4px 4px 0 0; background: var(--fv-cor, var(--eng-teal)); }',
      '.fv-col-rot { font-size: 10.5px; color: var(--color-fg-muted); white-space: nowrap; }',
      '.fv-prev-resumo { display: flex; gap: 10px; margin-bottom: 12px; }',
      '.fv-prev-resumo div { flex: 1; padding: 8px 10px; border-radius: 8px; background: var(--color-bg); }',
      '.fv-prev-resumo b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; color: var(--color-fg); }',
      '.fv-prev-resumo span { font-size: 11px; color: var(--color-fg-muted); }',
      '.fv-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 650; }',
      '.fv-pill--sim { background: color-mix(in srgb, var(--eng-green) 18%, transparent); color: var(--eng-green); }',
      '.fv-pill--nao { background: color-mix(in srgb, var(--eng-orange) 18%, transparent); color: var(--eng-orange); }',
      '.fv-vencida { color: var(--eng-red); font-weight: 650; }',
      '.fv-aviso { padding: 24px; text-align: center; color: var(--color-fg-muted); }',
      '.fv-extrato td.fv-quebra { white-space: normal; min-width: 140px; }'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---- estrutura fixa (montada uma vez) ----
  function montar() {
    if (S.montado) return;
    S.montado = true;
    var opMes = MESES.map(function (m, i) { return '<option value="' + (i + 1) + '">' + m + '</option>'; }).join('');
    raiz().innerHTML =
      '<section class="eng-filterbar"><div class="eng-filters-row">' +
        '<label class="eng-field"><span>Ano</span><select id="fv-f-ano"><option value="">Todos</option></select></label>' +
        '<label class="eng-field"><span>Mês</span><select id="fv-f-mes"><option value="">Todos</option>' + opMes + '</select></label>' +
        '<label class="eng-field" title="Etapa do card no Funil de Vendas (04)"><span>Status</span><select id="fv-f-status"><option value="">Todos</option></select></label>' +
        '<label class="eng-field"><span>Vendedor</span><select id="fv-f-vendedor"><option value="">Todos</option></select></label>' +
        '<label class="eng-field"><span>Cliente</span><input id="fv-f-cliente" type="search" list="fv-clientes" placeholder="Todos" title="Digite parte do nome do cliente" autocomplete="off"><datalist id="fv-clientes"></datalist></label>' +
        '<button id="fv-limpar" class="eng-clear-btn" type="button">Limpar filtros</button>' +
      '</div><div class="eng-filter-summary" id="fv-resumo"></div></section>' +
      '<section class="eng-kpi-row">' +
        kpi('teal', 'Quantidade', 'fv-k-qtd', 'cards em negociação') +
        kpi('gray', 'Valor das propostas', 'fv-k-valor', 'soma das propostas dos cards') +
        kpi('green', 'Propostas aprovadas', 'fv-k-aprov', '') +
        kpi('orange', 'Propostas não aprovadas', 'fv-k-naprov', '') +
        kpi('teal', 'Ticket médio (proposta)', 'fv-k-ticket', 'valor ÷ cards') +
        kpi('gray', 'Potência proposta', 'fv-k-kwp', 'kWp somados') +
      '</section>' +
      '<div class="fv-grid">' +
        painel('Status no funil', 'fv-n-status', '<div class="fv-barras fv-barras--scroll" id="fv-status"></div>') +
        painel('Negócios por vendedor', 'fv-n-vend', '<div class="fv-barras fv-barras--scroll" id="fv-vend"></div>') +
        painel('Tipo de projeto', 'fv-n-tipo', '<div class="fv-barras fv-barras--scroll" id="fv-tipo"></div>') +
        painel('Tipo de negócio', 'fv-n-neg', '<div class="fv-barras fv-barras--scroll" id="fv-neg"></div>') +
      '</div>' +
      '<div class="es-tres-col">' +
        painel('Previsão de fechamento', 'fv-n-prev', '<div class="fv-prev-resumo" id="fv-prev-resumo"></div><div class="fv-colunas" id="fv-prev"></div>') +
        painel('Cards abertos por mês', 'fv-n-abertos', '<div class="fv-colunas" id="fv-abertos"></div>') +
        painel('Cidades', 'fv-n-cid', '<div class="fv-barras fv-barras--scroll" id="fv-cid"></div>') +
      '</div>' +
      '<section class="eng-panel"><div class="eng-panel-head"><h2>Extrato geral</h2><span class="eng-panel-note" id="fv-n-extrato"></span>' +
        '<label class="es-agrupar"><input type="checkbox" id="fv-agrupar" checked> Agrupar por vendedor</label></div>' +
        '<p class="es-extrato-ajuda">Um card por linha, com os filtros acima. <b>Status</b> é a etapa do card no Funil de Vendas (04) e desde quando está nela. ' +
        'Valor = proposta aceita; sem proposta aceita, a última proposta. Clique no nome do vendedor para abrir ou fechar o grupo.</p>' +
        '<div class="eng-exec-table-wrap es-extrato-wrap"><table class="eng-exec-table es-extrato fv-extrato"><thead id="fv-thead"></thead>' +
        '<tbody id="fv-tbody"></tbody><tfoot id="fv-tfoot"></tfoot></table></div>' +
      '</section>';

    ['fv-f-ano', 'fv-f-mes', 'fv-f-status', 'fv-f-vendedor'].forEach(function (id) { el(id).addEventListener('change', desenhar); });
    el('fv-f-cliente').addEventListener('input', function () { clearTimeout(S.espera); S.espera = setTimeout(desenhar, 200); });
    el('fv-limpar').addEventListener('click', function () {
      ['fv-f-ano', 'fv-f-mes', 'fv-f-status', 'fv-f-vendedor', 'fv-f-cliente'].forEach(function (id) { el(id).value = ''; });
      desenhar();
    });
    el('fv-agrupar').addEventListener('change', function () { S.agrupar = el('fv-agrupar').checked; desenharExtrato(filtrados()); });
    raiz().addEventListener('click', function (e) {
      var b = e.target.closest('[data-fv-filtro]');
      if (b) {
        var alvo = el(b.dataset.fvFiltro);
        alvo.value = alvo.value === b.dataset.valor ? '' : b.dataset.valor;
        desenhar();
        return;
      }
      var g = e.target.closest('.es-grupo-btn');
      if (g) {
        var nome = g.dataset.grupo;
        if (S.fechados[nome]) delete S.fechados[nome]; else S.fechados[nome] = true;
        desenharExtrato(filtrados());
        var de_novo = raiz().querySelector('.es-grupo-btn[data-grupo="' + CSS.escape(nome) + '"]');
        if (de_novo) de_novo.focus();
      }
    });
  }

  function kpi(cor, rotulo, id, sub) {
    return '<div class="eng-kpi eng-kpi--' + cor + '"><div class="eng-kpi-label">' + esc(rotulo.toUpperCase()) + '</div>' +
      '<div class="eng-kpi-value" id="' + id + '">—</div><div class="eng-kpi-sub" id="' + id + '-sub">' + esc(sub) + '</div></div>';
  }
  function painel(titulo, idNota, corpo) {
    return '<section class="eng-panel"><div class="eng-panel-head"><h2>' + esc(titulo) + '</h2><span class="eng-panel-note" id="' + idNota + '"></span></div>' + corpo + '</section>';
  }

  // ---- filtros ----
  function opcoes() {
    var d = S.dados || [];
    function preencher(id, valores, rotulo) {
      var sel = el(id), antes = sel.value;
      sel.innerHTML = '<option value="">Todos</option>' + valores.map(function (v) { return '<option value="' + esc(v) + '">' + esc(rotulo ? rotulo(v) : v) + '</option>'; }).join('');
      if (valores.map(String).indexOf(antes) >= 0) sel.value = antes;
    }
    var unicos = function (campo) { var m = {}; d.forEach(function (r) { if (r[campo] != null && r[campo] !== '') m[r[campo]] = 1; }); return Object.keys(m); };
    preencher('fv-f-ano', unicos('ano').sort(function (a, b) { return b - a; }));
    var contagem = {}; d.forEach(function (r) { contagem[r.etapa] = (contagem[r.etapa] || 0) + 1; });
    preencher('fv-f-status', unicos('etapa').sort(function (a, b) { return contagem[b] - contagem[a]; }), function (v) { return limpo(v) + ' (' + contagem[v] + ')'; });
    preencher('fv-f-vendedor', unicos('vendedor').sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }));
    el('fv-clientes').innerHTML = unicos('nome').sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }).map(function (c) { return '<option value="' + esc(c) + '"></option>'; }).join('');
  }

  function filtros() {
    return { ano: el('fv-f-ano').value, mes: el('fv-f-mes').value, status: el('fv-f-status').value, vendedor: el('fv-f-vendedor').value, cliente: el('fv-f-cliente').value.trim() };
  }
  function filtrados() {
    var f = filtros();
    return (S.dados || []).filter(function (r) {
      if (f.ano && String(r.ano || '') !== f.ano) return false;
      if (f.mes && String(r.mes || '') !== f.mes) return false;
      if (f.status && r.etapa !== f.status) return false;
      if (f.vendedor && r.vendedor !== f.vendedor) return false;
      if (f.cliente && semAcento(r.nome).indexOf(semAcento(f.cliente)) < 0) return false;
      return true;
    });
  }

  // ---- blocos ----
  function agrupar(linhas, chave) {
    var m = {};
    linhas.forEach(function (r) { var k = chave(r) || '(sem informação)'; if (!m[k]) m[k] = { k: k, qtd: 0, valor: 0 }; m[k].qtd++; m[k].valor += r.valorProposta || 0; });
    return Object.keys(m).map(function (k) { return m[k]; });
  }

  function barras(id, grupos, opt) {
    opt = opt || {};
    var max = Math.max.apply(null, [1].concat(grupos.map(function (g) { return g.qtd; })));
    el(id).innerHTML = grupos.length ? grupos.map(function (g) {
      var tag = opt.filtro ? 'button type="button" data-fv-filtro="' + opt.filtro + '" data-valor="' + esc(g.k) + '" aria-pressed="' + (el(opt.filtro).value === g.k) + '"' : 'div';
      var fecha = opt.filtro ? 'button' : 'div';
      var sel = opt.filtro && el(opt.filtro).value === g.k ? ' is-sel' : '';
      return '<' + tag + ' class="fv-barra' + sel + '" title="' + esc(limpo(g.k) + ': ' + g.qtd + ' card(s) · ' + BRL.format(g.valor)) + '">' +
        '<span class="fv-barra-top"><span>' + esc(opt.rotulo ? opt.rotulo(g.k) : limpo(g.k)) + '</span><b>' + g.qtd.toLocaleString('pt-BR') + '<small>' + curtoBRL(g.valor) + '</small></b></span>' +
        '<span class="fv-trilho"><span class="fv-cheio" style="width:' + Math.max(2, g.qtd / max * 100) + '%' + (opt.cor ? ';--fv-cor:' + opt.cor : '') + '"></span></span></' + fecha + '>';
    }).join('') : '<p class="fv-aviso">Sem cards no filtro.</p>';
  }

  function colunas(id, dados, cor) {
    var max = Math.max.apply(null, [1].concat(dados.map(function (d) { return d.v; })));
    el(id).innerHTML = dados.length ? dados.map(function (d) {
      return '<div class="fv-col" title="' + esc(d.dica || (d.r + ': ' + d.v)) + '"><span class="fv-col-valor">' + d.v + '</span>' +
        '<span class="fv-col-barra" style="height:' + Math.max(2, d.v / max * 100) + '%;' + (d.cor || cor ? '--fv-cor:' + (d.cor || cor) : '') + '"></span>' +
        '<span class="fv-col-rot">' + esc(d.r) + '</span></div>';
    }).join('') : '<p class="fv-aviso">Sem dados no filtro.</p>';
  }

  function desenharExtrato(linhas) {
    var total = linhas.reduce(function (s, r) { return s + (r.valorProposta || 0); }, 0);
    var hoje = hojeIso();
    // Agrupado por vendedor, a coluna Vendedor repetiria o nome do grupo: só aparece na lista corrida.
    var comVendedor = !S.agrupar;
    var colunasTotal = comVendedor ? 8 : 7;
    el('fv-thead').innerHTML = '<tr><th>Cliente</th>' + (comVendedor ? '<th>Vendedor</th>' : '') +
      '<th>Status</th><th>Previsão de fechamento</th><th>Tipo</th><th>Cidade / UF</th><th class="num">Valor da proposta</th><th>Aprovada</th></tr>';
    el('fv-n-extrato').textContent = linhas.length.toLocaleString('pt-BR') + ' card(s) · ' + BRL.format(total);
    function linha(r) {
      var vencida = r.previsaoFechamento && r.previsaoFechamento < hoje;
      return '<tr>' +
        '<td class="es-cliente"><span class="es-cliente-nome">' + esc(r.nome || '—') + '</span><span class="es-sub">Card ' + esc(r.codigo) + (r.qtdPropostas ? ' · ' + r.qtdPropostas + ' proposta(s)' : '') + '</span></td>' +
        (comVendedor ? '<td>' + esc(r.vendedor || '—') + '</td>' : '') +
        '<td class="fv-quebra"><span class="es-cliente-nome">' + esc(limpo(r.etapa)) + '</span>' + (r.entradaEtapa ? '<span class="es-sub">desde ' + br(r.entradaEtapa.slice(0, 10)) + '</span>' : '') + '</td>' +
        '<td' + (vencida ? ' class="fv-vencida" title="Previsão já passou"' : '') + '>' + (r.previsaoFechamento ? br(r.previsaoFechamento) : '<span class="es-sem">Sem previsão</span>') + '</td>' +
        '<td class="fv-quebra">' + esc(limpo(r.tipoNegocio || r.tipoProjeto) || '—') + '</td>' +
        '<td class="fv-quebra">' + esc(r.cidade || '—') + (r.uf ? ' / ' + esc(r.uf) : '') + '</td>' +
        '<td class="num">' + (r.valorProposta ? BRL.format(r.valorProposta) : '<span class="es-sem">Sem proposta</span>') + '</td>' +
        '<td>' + (r.aprovada ? '<span class="fv-pill fv-pill--sim">Sim</span>' : '<span class="fv-pill fv-pill--nao">Não</span>') + '</td>' +
        '</tr>';
    }
    var html;
    if (!linhas.length) html = '<tr><td colspan="' + colunasTotal + '" class="es-sem">Nenhum card com os filtros escolhidos.</td></tr>';
    else if (S.agrupar) {
      html = agrupar(linhas, function (r) { return r.vendedor || 'Sem vendedor'; }).sort(function (a, b) { return b.valor - a.valor || a.k.localeCompare(b.k, 'pt-BR'); }).map(function (g) {
        var aberto = !S.fechados[g.k];
        var doGrupo = linhas.filter(function (r) { return (r.vendedor || 'Sem vendedor') === g.k; });
        return '<tr class="es-grupo"><td colspan="' + colunasTotal + '"><button type="button" class="es-grupo-btn" data-grupo="' + esc(g.k) + '" aria-expanded="' + aberto + '"><b>' + esc(g.k) + '</b><span>' +
          g.qtd.toLocaleString('pt-BR') + ' card(s)</span><span class="es-grupo-total">' + BRL.format(g.valor) + '</span></button></td></tr>' + (aberto ? doGrupo.map(linha).join('') : '');
      }).join('');
    } else html = linhas.map(linha).join('');
    el('fv-tbody').innerHTML = html;
    el('fv-tfoot').innerHTML = linhas.length ? '<tr><td colspan="' + (colunasTotal - 2) + '">Total · ' + linhas.length.toLocaleString('pt-BR') + ' card(s)</td><td class="num">' + BRL.format(total) + '</td><td></td></tr>' : '';
  }

  function desenhar() {
    var r = raiz();
    if (!r) return;
    css(); montar();
    if (S.erro) { el('fv-resumo').textContent = 'Não foi possível carregar o Funil de Vendas: ' + S.erro; return; }
    if (!S.dados) { el('fv-resumo').textContent = 'Carregando o Funil de Vendas…'; return; }
    var linhas = filtrados();
    var f = filtros();
    var algum = f.ano || f.mes || f.status || f.vendedor || f.cliente;
    el('fv-resumo').textContent = (algum ? 'Filtros aplicados — exibindo ' + linhas.length + ' de ' + S.dados.length : 'Sem filtros — exibindo todos os ' + S.dados.length) +
      ' card(s) em negociação no Funil de Vendas (04). Ano e mês: abertura do card.';

    // KPIs
    var valor = 0, aprov = 0, naprov = 0, kwp = 0, nAprov = 0;
    linhas.forEach(function (x) { valor += x.valorProposta || 0; if (x.aprovada) { aprov += x.valorProposta || 0; nAprov++; } else naprov += x.valorProposta || 0; kwp += x.kwp || 0; });
    el('fv-k-qtd').textContent = linhas.length.toLocaleString('pt-BR');
    el('fv-k-valor').textContent = BRL.format(valor);
    el('fv-k-aprov').textContent = BRL.format(aprov);
    el('fv-k-aprov-sub').textContent = nAprov + ' card(s) com proposta aceita';
    el('fv-k-naprov').textContent = BRL.format(naprov);
    el('fv-k-naprov-sub').textContent = (linhas.length - nAprov) + ' card(s) sem proposta aceita';
    el('fv-k-ticket').textContent = BRL.format(linhas.length ? valor / linhas.length : 0);
    el('fv-k-kwp').textContent = NUM.format(kwp) + ' kWp';

    // Barras
    var porQtd = function (a, b) { return b.qtd - a.qtd || b.valor - a.valor; };
    var st = agrupar(linhas, function (x) { return x.etapa; }).sort(porQtd);
    el('fv-n-status').textContent = st.length + ' etapa(s) · clique para filtrar';
    barras('fv-status', st, { filtro: 'fv-f-status' });
    var vd = agrupar(linhas, function (x) { return x.vendedor; }).sort(porQtd);
    el('fv-n-vend').textContent = vd.length + ' vendedor(es) · clique para filtrar';
    barras('fv-vend', vd, { filtro: 'fv-f-vendedor', cor: 'var(--cat-2)', rotulo: function (k) { return k; } });
    var tp = agrupar(linhas, function (x) { return x.tipoProjeto; }).sort(porQtd);
    el('fv-n-tipo').textContent = tp.length + ' tipo(s)';
    barras('fv-tipo', tp, { cor: 'var(--cat-3)' });
    var ng = agrupar(linhas, function (x) { return x.tipoNegocio; }).sort(porQtd);
    el('fv-n-neg').textContent = ng.length + ' tipo(s) · pela proposta';
    barras('fv-neg', ng, { cor: 'var(--cat-4)' });

    // Previsão de fechamento: com e sem previsão; por mês (as vencidas em vermelho)
    var hoje = hojeIso(), mesHoje = hoje.slice(0, 7);
    var com = linhas.filter(function (x) { return x.previsaoFechamento; });
    var venc = com.filter(function (x) { return x.previsaoFechamento < hoje; }).length;
    el('fv-prev-resumo').innerHTML = '<div><b>' + com.length + '</b><span>com previsão</span></div><div><b>' + (linhas.length - com.length) + '</b><span>sem previsão (em aberto)</span></div>' +
      '<div><b class="fv-vencida">' + venc + '</b><span>previsão já passou</span></div>';
    var pm = {};
    com.forEach(function (x) { var k = x.previsaoFechamento.slice(0, 7); pm[k] = (pm[k] || 0) + 1; });
    var mesesPrev = Object.keys(pm).sort();
    el('fv-n-prev').textContent = mesesPrev.length + ' mês(es)';
    colunas('fv-prev', mesesPrev.map(function (k) {
      return { r: MES_ABR[Number(k.slice(5, 7)) - 1] + '/' + k.slice(2, 4), v: pm[k], cor: k < mesHoje ? 'var(--eng-red)' : null, dica: MESES[Number(k.slice(5, 7)) - 1] + ' de ' + k.slice(0, 4) + ': ' + pm[k] + ' card(s)' + (k < mesHoje ? ' (já passou)' : '') };
    }), 'var(--eng-teal)');

    // Cards abertos por mês (os 18 mais recentes)
    var am = {};
    linhas.forEach(function (x) { if (x.ano && x.mes) { var k = x.ano + '-' + String(x.mes).padStart(2, '0'); am[k] = (am[k] || 0) + 1; } });
    var todos = Object.keys(am).sort(), ult = todos.slice(-18);
    el('fv-n-abertos').textContent = todos.length > 18 ? 'últimos 18 de ' + todos.length + ' mês(es)' : todos.length + ' mês(es)';
    colunas('fv-abertos', ult.map(function (k) { return { r: MES_ABR[Number(k.slice(5, 7)) - 1] + '/' + k.slice(2, 4), v: am[k], dica: MESES[Number(k.slice(5, 7)) - 1] + ' de ' + k.slice(0, 4) + ': ' + am[k] + ' card(s) abertos' }; }), 'var(--cat-1)');

    // Cidades (15 com mais cards)
    var cid = agrupar(linhas.filter(function (x) { return x.cidade; }), function (x) { return x.cidade + (x.uf ? ' / ' + x.uf : ''); }).sort(porQtd);
    el('fv-n-cid').textContent = cid.length + ' cidade(s)';
    barras('fv-cid', cid.slice(0, 15), { cor: 'var(--cat-5)', rotulo: function (k) { return k; } });

    desenharExtrato(linhas);
  }

  function carregar() {
    if (S.carregando || S.dados) return;
    S.carregando = true;
    fetch(URL, { headers: { accept: 'application/json' } }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (b) { throw new Error(b.error || ('Erro ' + r.status)); });
      return r.json();
    }).then(function (d) { S.dados = Array.isArray(d) ? d : []; S.erro = null; opcoes(); }, function (e) { S.erro = e.message; })
      .then(function () { S.carregando = false; desenhar(); });
  }

  window.engFunilVendas = {
    mostrar: function () { css(); montar(); desenhar(); carregar(); },
  };
})();
