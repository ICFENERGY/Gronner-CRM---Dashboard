/*
 * Metas comerciais (referência de meta da Operação Comercial e do Funil de Vendas Solar).
 * Lê/grava /api/indicadores/metas-comerciais/:ano (mix, tipo de negócio, canal, arquitetura) e lê as metas por
 * vendedor da aba Vendas (/api/indicadores/metas-vendedores/:ano). Gravar pede o mesmo código das metas da aba Vendas.
 *
 *   MetasComerciais.carregar(ano)            → Promise({ ano, dados, vendedores, mixPadrao })
 *   MetasComerciais.abrirEditor(ano, aoSalvar) → editor em tela cheia (12 meses por meta)
 *   MetasComerciais.periodo(serie, meses)     → soma da meta nos meses [{ mes: 1..12, fator }] (null se não há meta)
 *   MetasComerciais.media(serie, meses)       → média da meta nos meses (para taxas, ticket e ciclo)
 */
(function () {
  var BASE = '/api/indicadores';
  var CHAVE_CODIGO = 'indicadores-metas-codigo';
  var TIPOS = ['B2C · Residência', 'B2C · Alto Padrão', 'B2B · Varejo'];
  var CANAIS = ['Expert Indicador', 'Indicador', 'Parceiro', 'Licenciado', 'Tráfego Pago', 'Prospecção'];
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var ARQ = [
    ['contatos', 'Contatos realizados', 'qtd'], ['taxaResposta', 'Taxa de resposta (%)', '%'], ['reunioes', 'Reuniões agendadas', 'qtd'],
    ['qualificadas', 'Oportunidades qualificadas', 'qtd'], ['propostas', 'Propostas enviadas', 'qtd'], ['taxaFechamento', 'Taxa de fechamento (%)', '%'],
    ['ticket', 'Ticket médio (R$)', 'R$'], ['ciclo', 'Ciclo de venda (dias)', 'dias'],
  ];
  var CAMPOS_TIPO = [['cards', 'Cards em negociação (qtd)'], ['funil', 'Valor em funil (R$)'], ['vendas', 'Vendas (R$)']];
  var CAMPOS_CANAL = [['leads', 'Leads'], ['propostas', 'Propostas'], ['vendas', 'Vendas (qtd)']];

  function lerLocal(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function gravarLocal(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function json(r) { if (!r.ok) return r.json().catch(function () { return {}; }).then(function (b) { throw new Error(b.error || ('Erro ' + r.status)); }); return r.json(); }

  function carregar(ano) {
    return Promise.all([
      fetch(BASE + '/metas-comerciais/' + ano, { headers: { accept: 'application/json' } }).then(json),
      fetch(BASE + '/metas-vendedores/' + ano, { headers: { accept: 'application/json' } }).then(json).catch(function () { return { vendedores: [] }; }),
    ]).then(function (r) { return { ano: ano, dados: r[0].dados || null, vendedores: r[1].vendedores || [], mixPadrao: r[0].mixPadrao || {} }; });
  }
  function enviar(ano, dados, codigo) {
    var h = { 'content-type': 'application/json' };
    if (codigo) h['X-Metas-Token'] = codigo;
    return fetch(BASE + '/metas-comerciais/' + ano, { method: 'PUT', headers: h, body: JSON.stringify(dados) });
  }
  function salvar(ano, dados) {
    return enviar(ano, dados, lerLocal(CHAVE_CODIGO)).then(function (r) {
      if (r.status !== 401) return json(r);
      var codigo = window.prompt('Código para editar as metas (o mesmo das metas da aba Vendas):');
      if (!codigo) throw new Error('Código não informado');
      return enviar(ano, dados, codigo).then(function (r2) {
        if (r2.status === 401) throw new Error('Código inválido');
        gravarLocal(CHAVE_CODIGO, codigo);
        return json(r2);
      });
    });
  }

  // ---- contas no período ----
  function periodo(serie, meses) {
    if (!serie) return null;
    var tem = false, s = 0;
    meses.forEach(function (m) { var v = serie[m.mes - 1]; if (v != null) { tem = true; s += v * (m.fator == null ? 1 : m.fator); } });
    return tem ? s : null;
  }
  function media(serie, meses) {
    if (!serie) return null;
    var v = meses.map(function (m) { return serie[m.mes - 1]; }).filter(function (x) { return x != null; });
    return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null;
  }

  // ---- editor ----
  var CSS = '.mc-fundo{position:fixed;inset:0;z-index:2000;background:rgba(8,20,32,.62);display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto}' +
    '.mc-caixa{background:var(--icf-surface,#fff);color:var(--icf-ink,#132d46);border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.35);width:min(1500px,100%);display:flex;flex-direction:column;max-height:calc(100vh - 28px)}' +
    '.mc-topo{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:12px 16px;background:#1b3550;color:#fff;border-radius:10px 10px 0 0}' +
    '.mc-topo h2{margin:0;font-size:17px}.mc-topo select{height:30px;border-radius:4px;border:0;padding:0 8px;font:inherit}' +
    '.mc-abas{display:flex;gap:4px;flex-wrap:wrap;padding:10px 16px 0;border-bottom:1px solid var(--icf-line,#dde5ec)}' +
    '.mc-abas button{font:inherit;font-size:13px;font-weight:700;padding:7px 14px;border:1px solid var(--icf-line,#dde5ec);border-bottom:0;border-radius:6px 6px 0 0;background:var(--icf-inset,#f2f5f8);color:var(--icf-ink,#132d46);cursor:pointer}' +
    '.mc-abas button[aria-selected=true]{background:#1b3550;color:#fff;border-color:#1b3550}' +
    '.mc-corpo{padding:12px 16px;overflow:auto;flex:1}.mc-nota{font-size:12px;color:var(--icf-ink-3,#5f7284);margin:0 0 8px}' +
    '.mc-tab{border-collapse:collapse;font-size:12.5px;min-width:100%}.mc-tab th,.mc-tab td{padding:3px 4px;border-bottom:1px solid var(--icf-line,#e3e9ee);white-space:nowrap}' +
    '.mc-tab th{position:sticky;top:0;background:var(--icf-inset,#f2f5f8);font-size:11.5px;color:var(--icf-ink-3,#5f7284);z-index:1}' +
    '.mc-tab td.r{font-weight:600;padding-right:10px}.mc-tab tr.g td{background:#1b3550;color:#fff;font-weight:700;padding:5px 8px}' +
    '.mc-tab input{width:86px;height:26px;padding:0 6px;font:inherit;font-size:12.5px;text-align:right;border:1px solid var(--icf-line-strong,#c9d6e2);border-radius:4px;background:var(--icf-surface,#fff);color:inherit}' +
    '.mc-tab button.rep{font:inherit;font-size:11px;padding:2px 6px;border-radius:4px;border:1px solid var(--icf-line-strong,#c9d6e2);background:var(--icf-surface,#fff);color:inherit;cursor:pointer}' +
    '.mc-mix{display:flex;flex-wrap:wrap;gap:14px;margin-bottom:12px}.mc-mix label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700}.mc-mix input{width:110px;height:30px;padding:0 8px;font:inherit;text-align:right;border:1px solid var(--icf-line-strong,#c9d6e2);border-radius:4px;background:var(--icf-surface,#fff);color:inherit}' +
    '.mc-rodape{display:flex;gap:10px;align-items:center;justify-content:flex-end;padding:10px 16px;border-top:1px solid var(--icf-line,#dde5ec)}' +
    '.mc-rodape span{margin-right:auto;font-size:12.5px;color:var(--icf-ink-3,#5f7284)}' +
    '.mc-btn{height:34px;padding:0 16px;font:inherit;font-size:13px;font-weight:700;border-radius:6px;cursor:pointer;border:1px solid var(--icf-line-strong,#c9d6e2);background:var(--icf-surface,#fff);color:var(--icf-ink,#132d46)}' +
    '.mc-btn.pri{background:#1b3550;border-color:#1b3550;color:#fff}.mc-btn:disabled{opacity:.6;cursor:wait}' +
    '.mc-x{all:unset;cursor:pointer;font-size:18px;padding:2px 8px;border-radius:4px}.mc-x:hover{background:rgba(255,255,255,.15)}';

  function num(v) { if (v == null || String(v).trim() === '') return null; var t = String(v).trim().replace(/\s|R\$|%/g, ''); if (/,/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); var n = Number(t); return isFinite(n) ? n : NaN; }
  function mostra(v) { return v == null ? '' : String(v).replace('.', ','); }
  function avisarFoco(ativo) { if (window.parent !== window) window.parent.postMessage({ tipo: 'foco', ativo: ativo }, window.location.origin); }

  function abrirEditor(anoInicial, aoSalvar) {
    if (!document.getElementById('mc-css')) { var st = document.createElement('style'); st.id = 'mc-css'; st.textContent = CSS; document.head.appendChild(st); }
    var fundo = document.createElement('div'); fundo.className = 'mc-fundo';
    document.body.appendChild(fundo); document.documentElement.style.overflow = 'hidden'; avisarFoco(true);
    var ano = anoInicial, aba = 'tipo', atual = null;
    var anoAgora = new Date().getFullYear(), anos = [anoAgora - 1, anoAgora, anoAgora + 1];
    if (anos.indexOf(ano) < 0) anos.push(ano);
    function fechar() { fundo.remove(); document.documentElement.style.overflow = ''; avisarFoco(false); document.removeEventListener('keydown', tecla); }
    function tecla(e) { if (e.key === 'Escape') fechar(); }
    document.addEventListener('keydown', tecla);
    fundo.addEventListener('click', function (e) { if (e.target === fundo) fechar(); });

    function linhaMeses(chave, rotulo, serie) {
      return '<tr><td class="r">' + esc(rotulo) + '</td>' + MESES.map(function (m, i) {
        return '<td><input inputmode="decimal" data-k="' + esc(chave) + '" data-m="' + i + '" value="' + esc(mostra(serie ? serie[i] : null)) + '" aria-label="' + esc(rotulo + ' · ' + m) + '"></td>';
      }).join('') + '<td><button type="button" class="rep" data-rep="' + esc(chave) + '" title="Repetir o valor de janeiro (ou do 1º mês preenchido) em todos os meses">= todos</button></td></tr>';
    }
    function cab() { return '<thead><tr><th>Meta</th>' + MESES.map(function (m) { return '<th>' + m + '</th>'; }).join('') + '<th></th></tr></thead>'; }
    function corpoAba(d, mixPadrao) {
      if (aba === 'tipo') {
        return '<p class="mc-nota">Objetivo do mix: % do funil operacional (cards em negociação) em cada tipo de negócio. Abaixo, metas de cada mês. Deixe em branco o que não tiver meta.</p>' +
          '<div class="mc-mix">' + TIPOS.map(function (t) { var v = d.mix && d.mix[t] != null ? d.mix[t] : mixPadrao[t]; return '<label>' + esc(t) + ' (%)<input inputmode="decimal" data-mix="' + esc(t) + '" value="' + esc(mostra(v)) + '"></label>'; }).join('') + '</div>' +
          '<table class="mc-tab">' + cab() + '<tbody>' + TIPOS.map(function (t) {
            return '<tr class="g"><td colspan="14">' + esc(t) + '</td></tr>' + CAMPOS_TIPO.map(function (c) { return linhaMeses('tipoNegocio|' + t + '|' + c[0], c[1], d.tipoNegocio && d.tipoNegocio[t] && d.tipoNegocio[t][c[0]]); }).join('');
          }).join('') + '</tbody></table>';
      }
      if (aba === 'canal') {
        return '<p class="mc-nota">Metas de cada mês por canal (canal pela origem do lead).</p><table class="mc-tab">' + cab() + '<tbody>' + CANAIS.map(function (k) {
          return '<tr class="g"><td colspan="14">' + esc(k) + '</td></tr>' + CAMPOS_CANAL.map(function (c) { return linhaMeses('canal|' + k + '|' + c[0], c[1], d.canal && d.canal[k] && d.canal[k][c[0]]); }).join('');
        }).join('') + '</tbody></table>';
      }
      if (aba === 'arq') {
        return '<p class="mc-nota">Metas de cada mês para os indicadores da arquitetura da Operação Comercial (empresa toda). Taxas em %.</p><table class="mc-tab">' + cab() + '<tbody>' +
          ARQ.map(function (a) { return linhaMeses('arquitetura|' + a[0], a[1], d.arquitetura && d.arquitetura[a[0]]); }).join('') + '</tbody></table>';
      }
      return '<p class="mc-nota">As metas por vendedor são as da aba <b>Vendas</b> (valor mínimo e previsto de vendas por mês). Para mudar, use o editor de metas de lá. Cadastradas para ' + ano + ':</p>' +
        (atual.vendedores.length ? '<table class="mc-tab">' + cab() + '<tbody>' + atual.vendedores.map(function (v) {
          return '<tr class="g"><td colspan="14">' + esc(v.vendedor) + '</td></tr>' + [['valorPrevisto', 'Previsto (R$)'], ['valorMinimo', 'Mínimo (R$)']].map(function (c) {
            return '<tr><td class="r">' + c[1] + '</td>' + MESES.map(function (m, i) { var x = v[c[0]] && v[c[0]][i]; return '<td style="text-align:right">' + (x ? Number(x).toLocaleString('pt-BR') : '') + '</td>'; }).join('') + '<td></td></tr>';
          }).join('');
        }).join('') + '</tbody></table>' : '<p class="mc-nota">Nenhum vendedor com meta cadastrada neste ano.</p>');
    }
    // Lê os campos da aba aberta para o objeto (antes de trocar de aba ou salvar).
    function lerCampos(d) {
      var ruim = null;
      [].forEach.call(fundo.querySelectorAll('input[data-k]'), function (inp) {
        var p = inp.dataset.k.split('|'), i = +inp.dataset.m, v = num(inp.value);
        if (isNaN(v)) { ruim = ruim || inp; return; }
        var alvo = d;
        for (var j = 0; j < p.length - 1; j++) { alvo[p[j]] = alvo[p[j]] || {}; alvo = alvo[p[j]]; }
        var k = p[p.length - 1]; alvo[k] = alvo[k] || Array(12).fill(null); alvo[k][i] = v;
      });
      [].forEach.call(fundo.querySelectorAll('input[data-mix]'), function (inp) { var v = num(inp.value); if (isNaN(v)) { ruim = ruim || inp; return; } d.mix = d.mix || {}; d.mix[inp.dataset.mix] = v; });
      return ruim;
    }
    function desenhar(msg) {
      var d = atual.dados;
      fundo.innerHTML = '<div class="mc-caixa" role="dialog" aria-modal="true" aria-label="Metas comerciais">' +
        '<div class="mc-topo"><h2>Metas comerciais</h2><label>Ano <select id="mc-ano">' + anos.sort().map(function (a) { return '<option' + (a === ano ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select></label><button type="button" class="mc-x" id="mc-fechar" aria-label="Fechar">✕</button></div>' +
        '<div class="mc-abas" role="tablist">' + [['tipo', 'Tipo de negócio e mix'], ['canal', 'Por canal'], ['arq', 'Arquitetura'], ['vend', 'Por vendedor']].map(function (a) {
          return '<button type="button" role="tab" data-aba="' + a[0] + '" aria-selected="' + (aba === a[0]) + '">' + a[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="mc-corpo">' + corpoAba(d, atual.mixPadrao) + '</div>' +
        '<div class="mc-rodape"><span id="mc-msg">' + esc(msg || (atual.existe ? 'Metas de ' + ano + ' carregadas.' : 'Ainda não há metas para ' + ano + '.')) + '</span><button type="button" class="mc-btn" id="mc-cancelar">Fechar</button><button type="button" class="mc-btn pri" id="mc-salvar">Salvar metas de ' + ano + '</button></div></div>';
      fundo.querySelector('#mc-fechar').onclick = fechar; fundo.querySelector('#mc-cancelar').onclick = fechar;
      fundo.querySelector('#mc-ano').onchange = function (e) { ano = +e.target.value; iniciar(); };
      [].forEach.call(fundo.querySelectorAll('[data-aba]'), function (b) { b.onclick = function () { var r = lerCampos(atual.dados); if (r) { r.focus(); fundo.querySelector('#mc-msg').textContent = 'Valor inválido no campo destacado.'; return; } aba = b.dataset.aba; desenhar(); }; });
      [].forEach.call(fundo.querySelectorAll('[data-rep]'), function (b) {
        b.onclick = function () {
          var ins = [].filter.call(fundo.querySelectorAll('input[data-k]'), function (i) { return i.dataset.k === b.dataset.rep; });
          var base = ins.filter(function (i) { return i.value.trim() !== ''; })[0];
          if (base) ins.forEach(function (i) { i.value = base.value; });
        };
      });
      fundo.querySelector('#mc-salvar').onclick = function () {
        var r = lerCampos(atual.dados), msg = fundo.querySelector('#mc-msg'), b = this;
        if (r) { r.focus(); msg.textContent = 'Valor inválido no campo destacado.'; return; }
        b.disabled = true; msg.textContent = 'Salvando…';
        salvar(ano, atual.dados).then(function () { atual.existe = true; msg.textContent = 'Metas de ' + ano + ' salvas.'; if (aoSalvar) aoSalvar(ano); }, function (e) { msg.textContent = 'Não foi possível salvar: ' + e.message; })
          .then(function () { b.disabled = false; });
      };
    }
    function iniciar() {
      fundo.innerHTML = '<div class="mc-caixa"><div class="mc-corpo">Carregando as metas de ' + ano + '…</div></div>';
      carregar(ano).then(function (r) { atual = { dados: r.dados || {}, existe: Boolean(r.dados), vendedores: r.vendedores, mixPadrao: r.mixPadrao }; desenhar(); },
        function (e) { fundo.innerHTML = '<div class="mc-caixa"><div class="mc-corpo">Não foi possível carregar as metas: ' + esc(e.message) + ' <button type="button" class="mc-btn" id="mc-cancelar">Fechar</button></div></div>'; fundo.querySelector('#mc-cancelar').onclick = fechar; });
    }
    iniciar();
  }

  window.MetasComerciais = { carregar: carregar, salvar: salvar, abrirEditor: abrirEditor, periodo: periodo, media: media, TIPOS: TIPOS, CANAIS: CANAIS };
})();
