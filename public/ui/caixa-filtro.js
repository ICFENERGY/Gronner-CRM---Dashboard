/*
 * Caixa de seleção para filtros (o mesmo modelo do Funil de Vendas Solar), aplicada sobre um <select> comum.
 *
 * O <select> continua na tela como "botão" (mesma aparência e tema da página); ao clicar, abre a lista com
 * caixas de marcar, busca e "Todos". Uma opção marcada: o select fica com ela (o código antigo segue funcionando).
 * Várias: o select mostra "N selecionados" (valor CaixaFiltro.MULTI) e a página lê CaixaFiltro.valores(select).
 * Nada marcado = todos (o select volta para a opção "Todos"/"Todas").
 *
 * Uso: CaixaFiltro.aplicar(select)              — uma vez; sobrevive a trocas das opções (innerHTML)
 *      CaixaFiltro.valores(select) → ['a', 'b'] — [] quando é "todos"
 *      CaixaFiltro.tem(select, valor)            — true se o valor passa no filtro
 *      CaixaFiltro.aplicarTodos(raiz)            — todos os <select data-caixa> dentro de raiz
 *      CaixaFiltro.manter(select, lista)         — depois de refazer as opções, mantém a seleção (sem evento)
 */
(function () {
  var MULTI = '__varios__';
  var abertoAgora = null;

  function css() {
    if (document.getElementById('caixa-filtro-css')) return;
    var st = document.createElement('style');
    st.id = 'caixa-filtro-css';
    st.textContent = [
      '.cf-menu { position: absolute; z-index: 9999; min-width: 200px; max-width: 380px; padding: 8px; border-radius: 8px;',
      '  background: var(--icf-surface, #fff); color: var(--icf-ink, #132d46); border: 1px solid var(--icf-line-strong, #c8d1da);',
      '  box-shadow: 0 10px 28px rgba(19,45,70,.18); font: 13px var(--icf-font, system-ui, sans-serif); }',
      '.cf-menu[hidden] { display: none; }',
      '.cf-menu input[type=search] { box-sizing: border-box; width: 100%; height: 30px; margin: 0 0 6px; padding: 0 8px; font: inherit; font-size: 12.5px;',
      '  color: inherit; background: var(--icf-inset, #f5f7f9); border: 1px solid var(--icf-line-strong, #c8d1da); border-radius: 6px; }',
      '.cf-lista { max-height: 280px; overflow: auto; display: flex; flex-direction: column; }',
      '.cf-menu label { display: flex; align-items: center; gap: 8px; padding: 5px 6px; border-radius: 4px; font-size: 12.5px; cursor: pointer;',
      '  white-space: nowrap; text-transform: none; letter-spacing: normal; font-weight: 500; color: inherit; }',
      '.cf-menu label:hover { background: var(--icf-brand-soft, rgba(1,195,142,.12)); }',
      '.cf-menu label.cf-todos { font-weight: 700; border-bottom: 1px solid var(--icf-line, #e3e8ed); margin-bottom: 4px; padding-bottom: 7px; }',
      '.cf-menu input[type=checkbox] { accent-color: var(--icf-brand-ink, #00805f); width: 15px; height: 15px; margin: 0; flex: none; }',
      '.cf-menu .cf-vazio { padding: 6px; color: var(--icf-ink-3, #64768a); font-size: 12px; }',
      'select.cf-ativo.cf-tem { box-shadow: inset 0 0 0 1px var(--icf-brand, #01c38e); border-color: var(--icf-brand, #01c38e) !important; }',
    ].join('\n');
    document.head.appendChild(st);
  }

  function ehTodos(op) {
    if (!op) return false;
    return op.value === '' || op.value === 'all' || op.value === 'Todos' || op.value === 'todos' || /^Tod[oa]s\b/i.test(op.textContent.trim());
  }
  function opTodos(sel) { return [].find.call(sel.options, ehTodos) || null; }
  function opcoes(sel) { return [].filter.call(sel.options, function (o) { return !ehTodos(o) && o.value !== MULTI && !o.disabled; }); }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Estado atual a partir do select: [] = todos.
  function valores(sel) {
    if (!sel) return [];
    if (sel.__cf && sel.value === MULTI) return Array.from(sel.__cf.marcados);
    var op = sel.options[sel.selectedIndex];
    return !op || ehTodos(op) ? [] : [sel.value];
  }

  // Põe o select no estado da lista marcada (sem disparar eventos).
  function refletir(sel, lista) {
    var cf = sel.__cf;
    var validos = new Set(opcoes(sel).map(function (o) { return o.value; }));
    lista = lista.filter(function (v) { return validos.has(v); });
    cf.marcados = new Set(lista);
    var multi = sel.querySelector('option[value="' + MULTI + '"]');
    if (lista.length > 1) {
      if (!multi) { multi = document.createElement('option'); multi.value = MULTI; multi.hidden = true; sel.appendChild(multi); }
      multi.textContent = lista.length + ' selecionados';
      cf.mexendo = true; sel.value = MULTI; cf.mexendo = false;
    } else {
      if (multi) { cf.mexendo = true; multi.remove(); cf.mexendo = false; }
      var t = opTodos(sel);
      sel.value = lista.length === 1 ? lista[0] : (t ? t.value : '');
    }
    sel.classList.toggle('cf-tem', lista.length > 0);
    cf.assinatura = assinatura(sel);
  }
  function assinatura(sel) { return sel.value + '|' + Array.from(sel.__cf.marcados).join('\u0001') + '|' + sel.options.length; }

  function avisar(sel) {
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function fechar() {
    if (!abertoAgora) return;
    var m = abertoAgora.__cf.menu;
    m.hidden = true;
    abertoAgora.setAttribute('aria-expanded', 'false');
    abertoAgora = null;
  }

  function desenharLista(sel, busca) {
    var cf = sel.__cf, b = semAcento(busca || '');
    var ops = opcoes(sel).filter(function (o) { return !b || semAcento(o.textContent).indexOf(b) >= 0; });
    var marcados = cf.marcados;
    var t = opTodos(sel);
    var rotTodos = t ? t.textContent.trim() : 'Todos';
    cf.lista.innerHTML = (b ? '' : '<label class="cf-todos"><input type="checkbox" data-cf-todos' + (marcados.size ? '' : ' checked') + '> ' + esc(rotTodos) + '</label>') +
      (ops.length ? ops.map(function (o) {
        return '<label><input type="checkbox" value="' + esc(o.value) + '"' + (marcados.has(o.value) ? ' checked' : '') + '> ' + esc(o.textContent.trim()) + '</label>';
      }).join('') : '<div class="cf-vazio">Nada encontrado.</div>');
  }

  function abrir(sel) {
    if (abertoAgora === sel) { fechar(); return; }
    fechar();
    var cf = sel.__cf;
    sincronizar(sel);
    var r = sel.getBoundingClientRect();
    var m = cf.menu;
    m.style.left = Math.max(4, Math.min(r.left + window.scrollX, document.documentElement.clientWidth - 384 + window.scrollX)) + 'px';
    m.style.top = (r.bottom + window.scrollY + 4) + 'px';
    m.style.minWidth = Math.max(200, r.width) + 'px';
    var comBusca = opcoes(sel).length > 8;
    cf.busca.hidden = !comBusca;
    cf.busca.value = '';
    desenharLista(sel, '');
    m.hidden = false;
    sel.setAttribute('aria-expanded', 'true');
    abertoAgora = sel;
    if (comBusca) cf.busca.focus(); else { var c = m.querySelector('input[type=checkbox]'); if (c) c.focus(); }
  }

  // O select mudou por fora (código da página trocou o valor ou as opções): acompanha.
  function sincronizar(sel) {
    var cf = sel.__cf;
    if (cf.mexendo || assinatura(sel) === cf.assinatura) return;
    if (sel.value === MULTI) refletir(sel, Array.from(cf.marcados));
    else {
      var op = sel.options[sel.selectedIndex];
      if (!sel.querySelector('option[value="' + MULTI + '"]') && cf.marcados.size > 1 && cf.trocouOpcoes) {
        // As opções foram refeitas (innerHTML): mantém a seleção múltipla que ainda existir.
        refletir(sel, Array.from(cf.marcados));
      } else refletir(sel, !op || ehTodos(op) ? [] : [sel.value]);
    }
    cf.trocouOpcoes = false;
    if (abertoAgora === sel) desenharLista(sel, cf.busca.value);
  }

  function aplicar(sel, opts) {
    if (!sel || sel.__cf || sel.multiple) return sel;
    css();
    var menu = document.createElement('div');
    menu.className = 'cf-menu';
    menu.hidden = true;
    menu.setAttribute('role', 'group');
    var rotulo = (sel.labels && sel.labels[0] && sel.labels[0].textContent.trim()) || sel.getAttribute('aria-label') || 'Filtro';
    menu.setAttribute('aria-label', rotulo);
    menu.innerHTML = '<input type="search" placeholder="Procurar…" aria-label="Procurar em ' + esc(rotulo) + '"><div class="cf-lista"></div>';
    document.body.appendChild(menu);
    var cf = sel.__cf = { menu: menu, busca: menu.querySelector('input'), lista: menu.querySelector('.cf-lista'), marcados: new Set(), assinatura: '', mexendo: false, trocouOpcoes: false };
    sel.classList.add('cf-ativo');
    sel.setAttribute('aria-haspopup', 'true');
    sel.setAttribute('aria-expanded', 'false');
    refletir(sel, (opts && opts.valores) || valores(sel));

    // O select vira botão: não abre a lista nativa.
    sel.addEventListener('mousedown', function (e) { e.preventDefault(); sel.focus(); abrir(sel); });
    sel.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); abrir(sel); }
      if (e.key === 'Escape') fechar();
    });
    sel.addEventListener('change', function () { if (!cf.mexendo) sincronizar(sel); });
    cf.busca.addEventListener('input', function () { desenharLista(sel, cf.busca.value); });
    menu.addEventListener('keydown', function (e) { if (e.key === 'Escape') { fechar(); sel.focus(); } });
    menu.addEventListener('change', function (e) {
      var c = e.target;
      if (!c || c.type !== 'checkbox') return;
      var lista = Array.from(cf.marcados);
      if (c.hasAttribute('data-cf-todos')) lista = [];
      else if (c.checked) lista.push(c.value);
      else lista = lista.filter(function (v) { return v !== c.value; });
      refletir(sel, lista);
      desenharLista(sel, cf.busca.value);
      avisar(sel);
    });
    new MutationObserver(function () { if (!cf.mexendo) { cf.trocouOpcoes = true; sincronizar(sel); } }).observe(sel, { childList: true, subtree: true });
    // A página redesenhou o filtro enquanto a caixa estava aberta (telas que refazem a barra a cada mudança):
    // reabre a caixa no select novo, para dar para marcar várias opções seguidas.
    if (abertoAgora && abertoAgora !== sel && !document.contains(abertoAgora) && abertoAgora.id && abertoAgora.id === sel.id) {
      var busca = abertoAgora.__cf.busca.value;
      abertoAgora.__cf.menu.remove();
      abertoAgora = null;
      abrir(sel);
      if (busca && !cf.busca.hidden) { cf.busca.value = busca; desenharLista(sel, busca); }
    }
    return sel;
  }

  // Fecha ao clicar fora; acompanha mudanças feitas por código (ex.: "Limpar filtros" que só troca o .value).
  document.addEventListener('mousedown', function (e) {
    if (abertoAgora && !abertoAgora.__cf.menu.contains(e.target) && e.target !== abertoAgora) fechar();
  }, true);
  window.addEventListener('resize', fechar);
  setInterval(function () { document.querySelectorAll('select.cf-ativo').forEach(sincronizar); }, 400);
  // Select removido da página (tela redesenhada): some o menu dele.
  setInterval(function () {
    document.querySelectorAll('.cf-menu').forEach(function (m) {
      if (![].some.call(document.querySelectorAll('select.cf-ativo'), function (s) { return s.__cf && s.__cf.menu === m; })) m.remove();
    });
  }, 2000);

  window.CaixaFiltro = {
    MULTI: MULTI,
    aplicar: aplicar,
    valores: valores,
    tem: function (sel, v) { var l = valores(sel); return !l.length || l.indexOf(String(v == null ? '' : v)) >= 0; },
    aplicarTodos: function (raiz) { (raiz || document).querySelectorAll('select[data-caixa]').forEach(function (s) { aplicar(s); }); },
    definir: function (sel, lista) { if (sel && sel.__cf) { refletir(sel, lista || []); avisar(sel); } },
    // Põe a lista marcada sem avisar a página (para quem refaz as opções do select e quer manter a seleção).
    manter: function (sel, lista) { if (sel && sel.__cf) refletir(sel, lista || []); },
  };
})();
