/*
 * Expandir quadros (modo foco), o mesmo do Funil de Vendas Solar, para qualquer página do painel.
 * Uso: Expandir.aplicar('.mr-card')  — cada quadro precisa de um <h2> como primeiro título.
 * Cada quadro ganha o botão ⤢ no título; aberto, ocupa a tela (fecha no ✕, Esc ou clique fora). Dentro do painel, a
 * página pede { tipo: 'foco' } para o iframe ocupar a tela visível (IndicadoresFrame). O quadro recebe os eventos
 * 'quadro-aberto' e 'quadro-fechado' (para gráficos que precisam se redesenhar, como o mapa).
 */
(function () {
  var CSS = [
    '.ex-h2 { position: relative; padding-left: 40px !important; padding-right: 40px !important; }',
    '.ex-btn { all: unset; box-sizing: border-box; position: absolute; top: 50%; right: 6px; transform: translateY(-50%); width: 28px; height: 26px;',
    '  display: grid; place-items: center; border-radius: 5px; color: #fff; font-size: 15px; line-height: 1; cursor: pointer; opacity: .8; }',
    '.ex-btn:hover { opacity: 1; background: rgba(255,255,255,.15); }',
    '.ex-btn:focus-visible { outline: 2px solid var(--icf-brand, #01c38e); outline-offset: 1px; opacity: 1; }',
    '.ex-fundo { position: fixed; inset: 0; z-index: 990; background: rgba(8, 20, 32, .62); }',
    '.ex-fundo[hidden] { display: none; }',
    '.ex-aberto { position: fixed !important; inset: 18px; z-index: 1000; overflow: auto; box-shadow: 0 18px 50px rgba(0,0,0,.35); max-height: none !important; }',
    '.ex-aberto > h2 { position: sticky !important; top: 0; z-index: 2; font-size: 19px !important; padding-top: 11px !important; padding-bottom: 11px !important; }',
    'html.ex-foco, html.ex-foco body { overflow: hidden; }',
    '@media (max-width: 760px) { .ex-aberto { inset: 0; border-radius: 0 !important; } }',
  ].join('\n');

  var aberto = null, fundo = null;
  var dentroDoPainel = window.parent !== window;
  function avisar(ativo) { if (dentroDoPainel) window.parent.postMessage({ tipo: 'foco', ativo: ativo }, window.location.origin); }
  function botao(card) { return card.querySelector(':scope > h2 > .ex-btn'); }
  function rotular(b, card, abrir) {
    b.textContent = abrir ? '✕' : '⤢';
    b.title = abrir ? 'Fechar (Esc)' : 'Expandir';
    b.setAttribute('aria-label', (abrir ? 'Fechar o quadro ' : 'Expandir o quadro ') + card.dataset.titulo);
    b.setAttribute('aria-expanded', String(abrir));
  }
  function fechar() {
    if (!aberto) return;
    var card = aberto; aberto = null;
    card.classList.remove('ex-aberto');
    document.documentElement.classList.remove('ex-foco');
    fundo.hidden = true;
    rotular(botao(card), card, false);
    avisar(false);
    botao(card).focus({ preventScroll: true });
    card.dispatchEvent(new CustomEvent('quadro-fechado', { bubbles: true }));
  }
  function abrir(card) {
    if (aberto) fechar();
    aberto = card;
    avisar(true);
    card.classList.add('ex-aberto');
    document.documentElement.classList.add('ex-foco');
    fundo.hidden = false;
    card.scrollTop = 0;
    rotular(botao(card), card, true);
    botao(card).focus({ preventScroll: true });
    card.dispatchEvent(new CustomEvent('quadro-aberto', { bubbles: true }));
  }
  function aplicar(seletor) {
    if (!document.getElementById('expandir-css')) {
      var st = document.createElement('style'); st.id = 'expandir-css'; st.textContent = CSS; document.head.appendChild(st);
      fundo = document.createElement('div'); fundo.className = 'ex-fundo'; fundo.hidden = true; document.body.appendChild(fundo);
      fundo.addEventListener('click', fechar);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && aberto) fechar(); });
    }
    document.querySelectorAll(seletor).forEach(function (card) {
      var h = card.querySelector(':scope > h2');
      if (!h || botao(card)) return;
      card.dataset.titulo = h.textContent.trim();
      h.classList.add('ex-h2');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ex-btn';
      rotular(b, card, false);
      b.addEventListener('click', function () { if (aberto === card) fechar(); else abrir(card); });
      h.appendChild(b);
    });
  }
  window.Expandir = { aplicar: aplicar, abrir: abrir, fechar: fechar };
})();
