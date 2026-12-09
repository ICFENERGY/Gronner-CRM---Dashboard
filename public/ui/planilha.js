/*
 * Botões "Baixar Excel" das telas estáticas: manda a tabela que a tela já mostra para POST /api/indicadores/planilha
 * (server/planilha.js) e baixa o .xlsx que volta. Uso: baixarPlanilha({ nome, abas: [...] }, botao, aoTerminar).
 */
(function () {
  window.baixarPlanilha = function (def, botao, aoTerminar) {
    var rotulo = botao ? botao.textContent : '';
    if (botao) { botao.disabled = true; botao.textContent = 'Gerando…'; }
    fetch('/api/indicadores/planilha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(def) })
      .then(function (r) {
        if (!r.ok) return r.json().catch(function () { return {}; }).then(function (x) { throw new Error(x.error || ('Erro ' + r.status)); });
        var nome = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'planilha.xlsx';
        return r.blob().then(function (blob) {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = nome;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
          if (aoTerminar) aoTerminar(null);
        });
      })
      .catch(function (e) { if (aoTerminar) aoTerminar(e); else window.alert('Não foi possível gerar o Excel: ' + e.message); })
      .then(function () { if (botao) { botao.disabled = false; botao.textContent = rotulo; } });
  };
})();
