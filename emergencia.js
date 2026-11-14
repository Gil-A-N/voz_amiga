(() => {
  const el = id => document.getElementById(id);
  let dono = 'visitante', contatos = [], selecionado = '', edicao = null, leitura = null;
  const contatosMarcados = new Set();
  let familiares = [], consultaFamilia = 0;
  let usuarioAtual = null, envioAlerta = false, contaAlerta = 0;
  const nomeVisivel = valor => String(valor || '').trim().split(/\s+/u).map((parte, i) => {
    const minuscula = parte.toLocaleLowerCase('pt-BR');
    if (i && /^(da|das|de|do|dos|e)$/u.test(minuscula)) return minuscula;
    return minuscula.replace(/(^|[-'’])(\p{L})/gu, (_, prefixo, letra) => prefixo + letra.toLocaleUpperCase('pt-BR'));
  }).join(' ');
  const compararNome = nome => String(nome || '').trim().replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  const parentescos = { 'filha-filho': 'Filha ou filho', 'neta-neto': 'Neta ou neto', conjuge: 'Cônjuge', cuidador: 'Cuidador(a)', outro: 'Outro' };
  const parentescoContato = contato => {
    const correspondentes = familiares.filter(f => compararNome(f.nome) === compararNome(contato.nome));
    return correspondentes.length === 1 ? (parentescos[correspondentes[0].vinculo] || correspondentes[0].vinculo || '') : '';
  };
  const carregarFamilia = async () => {
    const consulta = ++consultaFamilia, conta = dono;
    try {
      const resposta = await fetch('/api/familia', { credentials: 'same-origin' });
      if (!resposta.ok) return;
      const dados = await resposta.json();
      if (consulta !== consultaFamilia || conta !== dono) return;
      familiares = Array.isArray(dados.familiares) ? dados.familiares : [];
      atualizar();
    } catch { /* Os contatos continuam disponíveis sem conexão. */ }
  };
  const chave = () => `vozAmiga:contatosEmergencia:v2:${dono}`;
  const normalizarTelefone = valor => {
    let n = String(valor).replace(/\D/g, '');
    if (n.length === 10 || n.length === 11) n = '55' + n;
    return /^55[1-9]\d{9,10}$/.test(n) ? n : null;
  };
  const contatoAtual = () => contatos.find(c => c.id === selecionado);
  const limparFormulario = () => {
    edicao = null; el('formContatoEmergencia').reset();
    el('salvarContatoEmergencia').textContent = 'Adicionar contato';
    el('cancelarEdicaoContato').hidden = true;
  };
  const atualizar = () => {
    if (!contatos.some(c => c.id === selecionado)) selecionado = contatos[0]?.id || '';
    const select = el('escolherContatoEmergencia'); select.replaceChildren();
    if (!contatos.length) select.add(new Option('Nenhum contato cadastrado', ''));
    contatos.forEach(c => select.add(new Option(`${nomeVisivel(c.nome)}${parentescoContato(c) ? ' · ' + parentescoContato(c) : ''} · +${c.telefone}`, c.id)));
    select.value = selecionado; select.disabled = !contatos.length;
    const contato = contatoAtual();
    el('avisarFamilia').disabled = !contato;
    el('avisarFamilia').textContent = contato ? `💬 Abrir WhatsApp de ${nomeVisivel(contato.nome)}` : '💬 Abrir WhatsApp do contato';
    el('pedirAjudaSelecionados').disabled = !contatosMarcados.size;
    el('pedirAjudaSelecionados').textContent = `🆘 Pedir ajuda aos contatos selecionados (${contatosMarcados.size})`;
    el('resumoContatoEmergencia').textContent = contato ? `Contato escolhido: ${nomeVisivel(contato.nome)}${parentescoContato(contato) ? ' · ' + parentescoContato(contato) : ''}` : 'Adicione seus familiares ou cuidadores para pedir ajuda.';
    const ligar = el('ligarContatoEmergencia'); ligar.setAttribute('aria-disabled', String(!contato)); ligar.tabIndex = contato ? 0 : -1;
    ligar.textContent = contato ? `📞 Ligar para ${nomeVisivel(contato.nome)}` : '📞 Ligar para o contato escolhido';
    if (contato) ligar.href = `tel:+${contato.telefone}`; else ligar.removeAttribute('href');
    const lista = el('listaContatosEmergencia'); lista.replaceChildren();
    contatos.forEach(c => {
      const item = document.createElement('div'); item.className = 'cartao-contato-emergencia';
      const nome = document.createElement('strong'); nome.textContent = nomeVisivel(c.nome);
      const telefone = document.createElement('small'); telefone.textContent = `Telefone: +${c.telefone}`;
      const label = document.createElement('label');
      const marcar = document.createElement('input'); marcar.type = 'checkbox'; marcar.checked = contatosMarcados.has(c.id); marcar.dataset.marcarContato = c.id;
      label.append(marcar, document.createTextNode(' Selecionar para pedir ajuda'));
      item.append(nome);
      const parentesco = parentescoContato(c);
      if (parentesco) { const vinculo = document.createElement('small'); vinculo.textContent = `Parentesco: ${parentesco}`; item.append(vinculo); }
      item.append(telefone, label, document.createElement('br'));
      for (const [acao, texto] of [['editar','Editar'],['remover','Remover']]) {
        const botao = document.createElement('button'); botao.type = 'button'; botao.textContent = texto;
        botao.dataset.contato = c.id; botao.dataset.acao = acao; botao.setAttribute('aria-label', `${texto} contato ${nomeVisivel(c.nome)}`);
        botao.style.cssText = 'min-height:44px;margin-right:8px;font:inherit'; item.append(botao);
      }
      lista.append(item);
    });
    if (!contatos.length) el('configContatoEmergencia').open = true;
  };
  const salvar = novos => {
    try { localStorage.setItem(chave(), JSON.stringify(novos)); }
    catch { el('estadoEmergencia').textContent = 'Não foi possível salvar os contatos. Tente novamente.'; return false; }
    contatos = novos; return true;
  };
  const carregar = () => {
    contatos = []; selecionado = ''; contatosMarcados.clear(); el('pedidosContatosEmergencia').replaceChildren(); limparFormulario();
    try {
      const dados = localStorage.getItem(chave());
      if (dados !== null) {
        const salvos = JSON.parse(dados);
        if (Array.isArray(salvos)) contatos = salvos.filter(c => typeof c?.id === 'string' && typeof c.nome === 'string' && normalizarTelefone(c.telefone)).map(c => ({...c,nome:nomeVisivel(c.nome),telefone:normalizarTelefone(c.telefone)}));
      } else {
        const antigo = JSON.parse(localStorage.getItem(`vozAmiga:contatoEmergencia:v1:${dono}`));
        if (antigo?.nome && normalizarTelefone(antigo.telefone)) {
          contatos = [{id:'contato-anterior',nome:nomeVisivel(antigo.nome),telefone:normalizarTelefone(antigo.telefone)}];
          try { localStorage.setItem(chave(), JSON.stringify(contatos)); } catch {}
        }
      }
    } catch { el('estadoEmergencia').textContent = 'Não foi possível ler os contatos salvos.'; }
    if (contatos.length) { try { localStorage.setItem(chave(), JSON.stringify(contatos)); } catch {} }
    atualizar();
  };
  const enviarAlertaLocalizacao = async () => {
    const geracao = contaAlerta;
    if (!usuarioAtual || usuarioAtual.papel !== 'usuario') {
      el('estadoAlertaLocalizacao').textContent = 'Entre na sua conta de usuário para avisar todos os vinculados. Você pode usar os contatos abaixo.'; return;
    }
    if (envioAlerta) return;
    envioAlerta = true; el('reenviarAlertaLocalizacao').disabled = true;
    el('reenviarAlertaLocalizacao').textContent = '📍 Registrando alerta…';
    el('estadoAlertaLocalizacao').textContent = 'Obtendo sua localização. Permita o acesso quando solicitado.';
    let localizacao = null;
    try {
      localizacao = await new Promise(resolve => {
        if (!navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(p => resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,precisao:p.coords.accuracy}), () => resolve(null), {enableHighAccuracy:true,timeout:10000,maximumAge:0});
      });
      if (geracao !== contaAlerta) return;
      const resposta = await fetch('/api/emergencia', {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({localizacao})});
      const dados = await resposta.json();
      if (geracao !== contaAlerta) return;
      if (!resposta.ok) throw new Error(dados.erro || 'Não foi possível registrar o alerta.');
      el('estadoAlertaLocalizacao').textContent = `Alerta registrado para ${dados.destinatarios} familiar(es) ou cuidador(es). ${dados.comLocalizacao ? 'Localização incluída.' : 'Não foi possível obter a localização; o alerta foi enviado sem ela.'} Eles verão o alerta ao acessar o aplicativo. Isso não confirma que alguém já viu o pedido.`;
    } catch (erro) {
      if (geracao === contaAlerta) el('estadoAlertaLocalizacao').textContent = `${erro.message} Use uma ligação ou WhatsApp abaixo.`;
    } finally {
      if (geracao === contaAlerta) { envioAlerta = false; el('reenviarAlertaLocalizacao').disabled = false; el('reenviarAlertaLocalizacao').textContent = '📍 Enviar novo alerta aos vinculados'; }
    }
  };
  let consultaAlertasEmCurso = false;
  const consultarAlertas = async () => {
    if (usuarioAtual?.papel !== 'familiar' || consultaAlertasEmCurso) return;
    const geracao = contaAlerta; consultaAlertasEmCurso = true;
    try {
      const resposta = await fetch('/api/emergencia', {credentials:'same-origin'});
      if (!resposta.ok) return;
      const dados = await resposta.json();
      if (geracao !== contaAlerta) return;
      const painel = el('listaAlertasFamilia');
      const assinatura = JSON.stringify(dados.alertas);
      if (painel.dataset.assinatura === assinatura) return;
      painel.dataset.assinatura = assinatura; painel.replaceChildren();
      el('alertasFamiliaEmergencia').hidden = !dados.alertas.length;
      dados.alertas.slice().reverse().forEach(a => {
        const item = document.createElement('div');
        const nome = document.createElement('strong'); nome.textContent = `${nomeVisivel(a.nome)} pediu ajuda!`;
        const hora = document.createElement('p'); hora.textContent = new Date(a.criadoEm).toLocaleString('pt-BR');
        item.append(nome,hora);
        if (a.localizacao) {
          const link = document.createElement('a'); link.textContent = '📍 Ver localização no mapa';
          link.href = `https://www.google.com/maps?q=${a.localizacao.latitude},${a.localizacao.longitude}`; link.target = '_blank'; link.rel = 'noopener noreferrer';
          const precisao = document.createElement('p'); precisao.textContent = `Precisão aproximada: ${Math.round(a.localizacao.precisao)} metros. Localização capturada no momento do pedido.`;
          item.append(link,precisao);
        } else { const aviso = document.createElement('p'); aviso.textContent = 'Localização indisponível. Entre em contato com a pessoa.'; item.append(aviso); }
        painel.append(item);
      });
    } catch { /* A próxima consulta tenta novamente. */ }
    finally { consultaAlertasEmCurso = false; }
  };
  el('reenviarAlertaLocalizacao').addEventListener('click', enviarAlertaLocalizacao);
  setInterval(consultarAlertas, 5000);
  const abrir = () => {
    el('estadoEmergencia').textContent = ''; carregar(); carregarFamilia();
    if (!el('janelaEmergencia').open) el('janelaEmergencia').showModal();
    enviarAlertaLocalizacao();
  };
  const exigirContato = () => {
    if (contatoAtual()) return true;
    el('estadoEmergencia').textContent = 'Adicione e salve um contato primeiro.';
    el('configContatoEmergencia').open = true; el('nomeContatoEmergencia').focus(); return false;
  };
  el('escolherContatoEmergencia').addEventListener('change', () => { selecionado = el('escolherContatoEmergencia').value; atualizar(); });
  el('listaContatosEmergencia').addEventListener('click', evento => {
    const botao = evento.target.closest('button[data-contato]'); if (!botao) return;
    const contato = contatos.find(c => c.id === botao.dataset.contato); if (!contato) return;
    if (botao.dataset.acao === 'editar') {
      edicao = contato.id; el('nomeContatoEmergencia').value = nomeVisivel(contato.nome); el('telefoneContatoEmergencia').value = contato.telefone;
      el('salvarContatoEmergencia').textContent = 'Salvar alterações'; el('cancelarEdicaoContato').hidden = false;
      el('configContatoEmergencia').open = true; el('nomeContatoEmergencia').focus();
    } else if (confirm(`Remover o contato ${nomeVisivel(contato.nome)}?`)) {
      if (!salvar(contatos.filter(c => c.id !== contato.id))) return;
      contatosMarcados.delete(contato.id); el('pedidosContatosEmergencia').replaceChildren();
      if (edicao === contato.id) limparFormulario(); atualizar(); el('estadoEmergencia').textContent = 'Contato removido.';
    }
  });
  el('listaContatosEmergencia').addEventListener('change', evento => {
    const id = evento.target.dataset.marcarContato;
    if (!id) return;
    if (evento.target.checked) contatosMarcados.add(id); else contatosMarcados.delete(id);
    el('pedidosContatosEmergencia').replaceChildren();
    el('pedirAjudaSelecionados').disabled = !contatosMarcados.size;
    el('pedirAjudaSelecionados').textContent = `🆘 Pedir ajuda aos contatos selecionados (${contatosMarcados.size})`;
    el('estadoEmergencia').textContent = `${contatosMarcados.size} contato(s) selecionado(s).`;
  });
  el('pedirAjudaSelecionados').addEventListener('click', () => {
    const escolhidos = contatos.filter(c => contatosMarcados.has(c.id));
    const painel = el('pedidosContatosEmergencia'); painel.replaceChildren();
    if (!escolhidos.length) { el('estadoEmergencia').textContent = 'Marque pelo menos um contato nos cartões acima.'; return; }
    const orientacao = document.createElement('p'); orientacao.textContent = 'Abra cada conversa e confirme o envio no WhatsApp. Depois, volte para contatar a próxima pessoa.'; painel.append(orientacao);
    escolhidos.forEach(c => {
      const link = document.createElement('a');
      const texto = 'Preciso de ajuda. Por favor, entre em contato comigo. Pedido pelo aplicativo Voz Amiga.';
      link.href = `https://wa.me/${c.telefone}?text=${encodeURIComponent(texto)}`;
      link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = `Enviar pedido para ${nomeVisivel(c.nome)}`;
      painel.append(link);
    });
    el('estadoEmergencia').textContent = `Pedidos preparados para ${escolhidos.length} contato(s). Confirme cada envio no WhatsApp.`;
    painel.scrollIntoView?.({block:'nearest'});
  });
  el('cancelarEdicaoContato').addEventListener('click', limparFormulario);
  el('botaoEmergencia').addEventListener('click', abrir);
  document.addEventListener('vozamiga:emergencia-abrir', abrir);
  el('fecharEmergencia').addEventListener('click', () => el('janelaEmergencia').close());
  el('formContatoEmergencia').addEventListener('submit', evento => {
    evento.preventDefault();
    const nome = nomeVisivel(el('nomeContatoEmergencia').value), telefone = normalizarTelefone(el('telefoneContatoEmergencia').value);
    if (!nome || !telefone) { el('estadoEmergencia').textContent = 'Informe o nome e um telefone brasileiro com DDD.'; return; }
    if (contatos.some(c => c.telefone === telefone && c.id !== edicao)) { el('estadoEmergencia').textContent = 'Este telefone já está cadastrado. Edite o contato existente.'; return; }
    const novo = {id:edicao || `${Date.now()}-${Math.random().toString(36).slice(2)}`,nome,telefone};
    if (!salvar(edicao ? contatos.map(c => c.id === edicao ? novo : c) : [...contatos,novo])) return;
    el('pedidosContatosEmergencia').replaceChildren();
    selecionado = novo.id; limparFormulario(); atualizar(); el('estadoEmergencia').textContent = 'Contato salvo. Você pode adicionar outro contato.';
  });
  el('ligarContatoEmergencia').addEventListener('click', evento => {
    if (!exigirContato()) { evento.preventDefault(); return; }
    el('estadoEmergencia').textContent = 'Confirme a chamada no aplicativo de telefone. No computador, é necessário um aplicativo compatível.';
  });
  el('avisarFamilia').addEventListener('click', () => {
    if (!exigirContato()) return;
    const texto = 'Preciso de ajuda. Por favor, entre em contato comigo. Pedido pelo aplicativo Voz Amiga.';
    const janela = window.open(`https://wa.me/${contatoAtual().telefone}?text=${encodeURIComponent(texto)}`, '_blank');
    if (janela) { janela.opener = null; el('estadoEmergencia').textContent = `Mensagem para ${nomeVisivel(contatoAtual().nome)} preparada. Confirme o envio no WhatsApp. O aplicativo não confirma entrega.`; }
    else el('estadoEmergencia').textContent = 'Não foi possível abrir o WhatsApp. Permita uma nova janela ou ligue para seu contato.';
  });
  el('ouvirEmergencia').addEventListener('click', () => {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) { el('estadoEmergencia').textContent = 'Leia as orientações na tela. A leitura em voz não está disponível.'; return; }
    document.dispatchEvent(new CustomEvent('vozamiga:ler-orientacao', {detail:'Escolha um contato na lista. Use ligar para meu contato para abrir uma chamada, ou pedir ajuda à família para preparar uma mensagem no WhatsApp. Confirme o envio no WhatsApp. Para voltar, escolha Fechar.'})); leitura = true;
  });
  el('janelaEmergencia').addEventListener('close', () => { if (leitura && 'speechSynthesis' in window) speechSynthesis.cancel(); leitura = null; });
  document.addEventListener('vozamiga:conta-alterada', evento => { usuarioAtual = evento.detail || null; contaAlerta++; envioAlerta = false;
    el('reenviarAlertaLocalizacao').disabled = false; el('reenviarAlertaLocalizacao').textContent = '📍 Enviar alerta com minha localização'; el('estadoAlertaLocalizacao').textContent = '';
    el('alertasFamiliaEmergencia').hidden = true; el('listaAlertasFamilia').replaceChildren(); delete el('listaAlertasFamilia').dataset.assinatura;
    dono = evento.detail?.id || 'visitante'; consultaFamilia++; familiares = []; if (el('janelaEmergencia').open) el('janelaEmergencia').close(); carregar(); consultarAlertas(); });
  carregar();
})();
