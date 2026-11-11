/* Mantém as missões pendentes primeiro e cada grupo em ordem de horário.
   Funciona com os cartões que o script.js coloca dentro de #listaMissoes. */
(() => {
  const lista = document.getElementById('listaMissoes');
  if (!lista) return;

  const horaDaMissao = cartao => {
    const horario = cartao.querySelector('time[datetime]');
    const texto = horario?.getAttribute('datetime') || cartao.textContent || '';
    const resultado = texto.match(/(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
    return resultado ? Number(resultado[1]) * 60 + Number(resultado[2]) : 24 * 60;
  };

  const concluida = cartao => {
    // Reconhece classes/atributos comuns ou o botão que o aplicativo já atualiza.
    if (cartao.matches('.concluida, .concluido, [data-concluida="true"], [data-status="concluida"]')) return true;
    const marcador = cartao.querySelector('[aria-checked="true"], input[type="checkbox"]:checked');
    if (marcador) return true;
    const botoes = [...cartao.querySelectorAll('button, [role="button"]')];
    return botoes.some(b => /\bconclu[ií]d[ao]\b/i.test(b.textContent.trim())
      || /\bconclu[ií]d[ao]\b/i.test(b.getAttribute('aria-label') || ''));
  };

  let aguardando = false;
  const ordenar = () => {
    aguardando = false;
    const atuais = [...lista.children];
    const ordem = atuais.map((cartao, indice) => ({ cartao, indice, hora: horaDaMissao(cartao), feita: concluida(cartao) }));
    ordem.sort((a, b) => Number(a.feita) - Number(b.feita) || a.hora - b.hora || a.indice - b.indice);
    if (ordem.every(({ cartao }, indice) => cartao === atuais[indice])) return;
    // Um fragmento faz uma única atualização visual e preserva os cartões e eventos existentes.
    const fragmento = document.createDocumentFragment();
    ordem.forEach(({ cartao }) => fragmento.appendChild(cartao));
    lista.appendChild(fragmento);
  };
  const agendar = () => {
    if (aguardando) return;
    aguardando = true;
    // Dá tempo para o script.js atualizar pontos, texto e estado do botão.
    setTimeout(ordenar, 0);
  };

  new MutationObserver(agendar).observe(lista, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['class', 'data-concluida', 'data-status', 'datetime', 'aria-checked', 'aria-label', 'checked']
  });
  lista.addEventListener('click', agendar);
  agendar();
})();
