/* Cadastro e entrada no servidor local do Voz Amiga. */
(() => {
  const el = id => document.getElementById(id);
  const mostrar = (id, mensagem) => { el(id).textContent = mensagem; el(id).hidden = false; };
  let usuario = null;
  const atualizarTela = novo => {
    usuario = novo;
    window.vozAmigaUsuario = novo;
    el('formAlterarSenha').reset();
    el('formAlterarSenha').hidden = true;
    el('abrirAlterarSenha').setAttribute('aria-expanded', 'false');
    el('mensagemAlterarSenha').textContent = '';
    el('formConta').reset();
    el('senhaEntrar').value = '';
    el('contaSenha').type = 'password';
    el('mostrarSenha').textContent = 'Mostrar';
    el('mostrarSenha').setAttribute('aria-pressed', 'false');
    el('mostrarSenha').setAttribute('aria-label', 'Mostrar senha');
    document.querySelector('input[name=tipoConta]').dispatchEvent(new Event('change'));
    limparPainelFamilia();
    el('resumoRedeApoio').textContent = 'Sua rede de apoio';
    el('detalheRedeApoio').textContent = 'Abra Minha Família para consultar os vínculos.';
    el('abrirConta').innerHTML = novo ? '<span aria-hidden="true">👤</span> Minha conta' : '<span aria-hidden="true">👤</span> Criar conta';
    el('formConta').hidden = Boolean(novo);
    el('sairConta').hidden = !novo;
    if (novo) {
      el('tituloConta').textContent = 'Minha conta';
      el('subtituloConta').textContent = `${novo.nome} · ${novo.email}`;
      el('mensagemConta').hidden = false;
      el('mensagemConta').textContent = novo.papel === 'familiar'
        ? 'Sua conta de apoio está pronta. Consulte o vínculo em Minha Família.'
        : 'Sua conta está ativa. Sua rotina é salva neste navegador e sincronizada com este servidor.';
      el('boasVindasNome').textContent = `Olá, ${novo.apelido || novo.nome.split(' ')[0]}!`;
    } else {
      el('formConta').hidden = false;
      el('tituloConta').textContent = 'Criar conta';
      el('subtituloConta').textContent = 'Vamos começar com seus dados básicos';
      el('mensagemConta').hidden = true;
      el('boasVindasNome').textContent = 'Olá!';
    }
    document.dispatchEvent(new CustomEvent('vozamiga:conta-alterada', { detail: novo }));
    carregarFamilia();
  };
  const pedir = async (rota, dados) => {
    let resposta;
    try {
      resposta = await fetch(rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(dados) });
    } catch {
      throw new Error('Não foi possível acessar o servidor. Inicie com node server.js e abra http://127.0.0.1:3000.');
    }
    if (!resposta.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Servidor de contas não encontrado. Abra http://127.0.0.1:3000 após executar node server.js; não use Live Server.');
    }
    let resultado;
    try { resultado = await resposta.json(); }
    catch { throw new Error('O servidor retornou uma resposta incompleta. Reinicie node server.js e tente novamente.'); }
    if (!resposta.ok) {const erro=new Error(resultado.erro || 'Tente novamente.');erro.detalhes=resultado;throw erro;}
    return resultado;
  };
  el('formConta').addEventListener('submit', async evento => {
    evento.preventDefault();
    const botao = el('enviarConta'); botao.disabled = true;
    try {
      const resultado = await pedir('/api/signup', {
        nome: el('contaNome').value, email: el('contaEmail').value,
        senha: el('contaSenha').value, sexo: el('contaSexo').value,
        idade: el('contaIdade').value, apelido: el('contaApelido').value,
        papel: document.querySelector('input[name="tipoConta"]:checked').value,
        vinculo: el('contaVinculo').value, convite: el('contaConvite').value
      });
      el('contaSenha').value = '';
      atualizarTela(resultado.usuario);
      el('janelaConta').close();
    } catch (erro) { mostrar('mensagemConta', erro.message); }
    finally { botao.disabled = false; }
  });
  el('entrarConta').addEventListener('click', () => {
    el('janelaConta').close(); el('mensagemEntrar').hidden = true;
    el('janelaEntrar').showModal(); el('emailEntrar').focus();
  });
  el('janelaEntrar').addEventListener('cancel', evento => evento.preventDefault());
  el('fecharEntrar').addEventListener('click', () => el('janelaEntrar').close());
  el('formEntrar').addEventListener('submit', async evento => {
    evento.preventDefault();
    const botao = el('enviarEntrar'); botao.disabled = true;
    try {
      const resultado = await pedir('/api/login', { email: el('emailEntrar').value, senha: el('senhaEntrar').value, manterConectado: el('manterConectado').checked });
      el('senhaEntrar').value = '';
      atualizarTela(resultado.usuario);
      el('janelaEntrar').close();
    } catch (erro) { mostrar('mensagemEntrar', erro.message);if(erro.detalhes?.oferecerRedefinicao)document.dispatchEvent(new CustomEvent('vozamiga:oferecer-redefinicao',{detail:el('emailEntrar').value})); }
    finally { botao.disabled = false; }
  });
  el('sairConta').addEventListener('click', async () => {
    try {
      await pedir('/api/logout', {});
      atualizarTela(null);
      el('janelaConta').close();
    } catch (erro) { mostrar('mensagemConta', erro.message); }
  });
  el('abrirAlterarSenha').addEventListener('click', () => {
    if (!usuario) {
      el('mensagemAlterarSenha').textContent = 'Entre na sua conta para alterar a senha.';
      return;
    }
    const form = el('formAlterarSenha');
    form.hidden = !form.hidden;
    el('abrirAlterarSenha').setAttribute('aria-expanded', String(!form.hidden));
    el('mensagemAlterarSenha').textContent = '';
    if (!form.hidden) el('senhaAtualConfig').focus();
  });
  el('formAlterarSenha').addEventListener('submit', async evento => {
    evento.preventDefault();
    const nova = el('novaSenhaConfig').value;
    if (nova !== el('confirmarSenhaConfig').value) {
      el('mensagemAlterarSenha').textContent = 'A confirmação precisa ser igual à nova senha.';
      return;
    }
    const botao = el('confirmarAlterarSenha');
    botao.disabled = true;
    try {
      await pedir('/api/alterar-senha', { senhaAtual: el('senhaAtualConfig').value, novaSenha: nova });
      el('formAlterarSenha').reset();
      el('formAlterarSenha').hidden = true;
      el('abrirAlterarSenha').setAttribute('aria-expanded', 'false');
      el('mensagemAlterarSenha').textContent = 'Senha alterada com sucesso.';
    } catch (erro) {
      el('mensagemAlterarSenha').textContent = erro.message;
    } finally { botao.disabled = false; }
  });
  el('janelaConfiguracoes').addEventListener('close', () => {
    el('formAlterarSenha').reset();
    el('formAlterarSenha').hidden = true;
    el('abrirAlterarSenha').setAttribute('aria-expanded', 'false');
    el('mensagemAlterarSenha').textContent = '';
  });
  const parentescos = {
    'filha-filho': 'Filha ou filho', 'neta-neto': 'Neta ou neto',
    conjuge: 'Cônjuge', cuidador: 'Cuidador(a)', outro: 'Outro'
  };
  const limparPainelFamilia = () => {
    el('painelUsuarioFamilia').hidden = true;
    el('painelApoioFamilia').hidden = true;
    el('copiarCodigoFamilia').hidden = true;
    el('codigoFamilia').textContent = 'Nenhum código gerado';
    el('mensagemCodigoFamilia').textContent = '';
    el('listaFamiliares').replaceChildren();
    el('estadoFamilia').textContent = 'Entre na sua conta para ver os vínculos.';
  };
  const botaoDesvincular = (id,rotulo) => {
    const b=document.createElement('button');b.type='button';b.textContent='Remover vínculo';
    b.addEventListener('click',async()=>{
      if(!confirm(`Remover o vínculo com ${rotulo}? O código de convite anterior será invalidado.`))return;
      const conta=usuario?.id;b.disabled=true;
      try{await pedir('/api/familia/desvincular',{id});if(usuario?.id!==conta)return;await carregarFamilia();document.dispatchEvent(new Event('vozamiga:vinculos-alterados'));}
      catch(e){if(usuario?.id===conta)el('estadoFamilia').textContent=e.message;}
      finally{b.disabled=false;}
    });return b;
  };
  const carregarFamilia = async () => {
    if (!usuario) { limparPainelFamilia(); return; }
    const idAtual = usuario.id;
    el('estadoFamilia').textContent = 'Carregando vínculos...';
    try {
      const resposta = await fetch('/api/familia', { credentials: 'same-origin' });
      if (!resposta.ok) throw new Error('Não foi possível consultar os vínculos. Reinicie o servidor local e tente novamente.');
      const dados = await resposta.json();
      if (usuario?.id !== idAtual) return;
      el('estadoFamilia').textContent = 'Vínculos desta conta';
      if (dados.papel === 'usuario') {
        el('painelUsuarioFamilia').hidden = false;
        el('painelApoioFamilia').hidden = true;
        el('codigoFamilia').textContent = dados.codigo || 'Nenhum código gerado';
        el('gerarCodigoFamilia').hidden = Boolean(dados.codigo);
        el('copiarCodigoFamilia').hidden = !dados.codigo;
        const lista = el('listaFamiliares');
        lista.replaceChildren();
        for (const familiar of dados.familiares) {
          const linha = document.createElement('div');
          const nome = document.createElement('strong');
          const parentesco = document.createElement('span');
          nome.textContent = familiar.nome;
          parentesco.textContent = parentescos[familiar.vinculo] || familiar.vinculo || 'Vínculo não informado';
          linha.append(nome, parentesco, botaoDesvincular(familiar.id,familiar.nome));
          lista.append(linha);
        }
        if (!dados.familiares.length) lista.textContent = 'Ainda não há familiares vinculados pelo código.';
        el('resumoRedeApoio').textContent = dados.familiares.length === 1 ? '1 pessoa vinculada' : `${dados.familiares.length} pessoas vinculadas`;
        el('detalheRedeApoio').textContent = dados.familiares.length ? 'Veja nomes e parentescos em Minha Família.' : 'Compartilhe seu código para criar um vínculo.';
      } else {
        el('painelApoioFamilia').hidden = false;
        el('painelUsuarioFamilia').hidden = true;
        const pessoas=dados.pessoas||[];
        el('pessoaVinculada').replaceChildren();
        pessoas.forEach(p=>{const linha=document.createElement('p');linha.textContent=`${p.nome} · ${parentescos[p.vinculo]||p.vinculo}`;linha.append(botaoDesvincular(p.id,p.nome));el('pessoaVinculada').append(linha);});
        if(!pessoas.length)el('pessoaVinculada').textContent='Nenhuma pessoa vinculada. Digite o código recebido.';
        el('formVincularFamilia').hidden=false;
        el('resumoRedeApoio').textContent=`${pessoas.length} pessoa(s) acompanhada(s)`;
        el('detalheRedeApoio').textContent='Adicione outras pessoas pelo código e selecione quem acompanhar no painel.';
      }
    } catch (erro) {
      if (usuario?.id === idAtual) el('estadoFamilia').textContent = erro.message;
    }
  };
  document.addEventListener('vozamiga:familia-abrir', carregarFamilia);
  el('gerarCodigoFamilia').addEventListener('click', async () => {
    try {
      const resultado = await pedir('/api/familia/codigo', {});
      el('codigoFamilia').textContent = resultado.codigo;
      await carregarFamilia();
    } catch (erro) { el('estadoFamilia').textContent = erro.message; }
  });
  el('copiarCodigoFamilia').addEventListener('click', async () => {
    const codigo = el('codigoFamilia').textContent.trim();
    if (!usuario || usuario.papel !== 'usuario' || !/^[A-F0-9]{20}$/.test(codigo)) return;
    const idAtual = usuario.id;
    const botao = el('copiarCodigoFamilia');
    botao.disabled = true;
    let copiado = false;
    try {
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(codigo); copiado = true; } catch { /* Usa alternativa local abaixo. */ }
      }
      if (usuario?.id !== idAtual) return;
      if (!copiado) {
        const campo = document.createElement('textarea');
        campo.value = codigo;
        campo.readOnly = true;
        campo.setAttribute('aria-label', 'Código de convite para copiar');
        campo.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;';
        el('janelaFamilia').append(campo);
        try {
          campo.focus(); campo.select();
          copiado = document.execCommand?.('copy') === true;
        } finally { campo.remove(); botao.focus(); }
      }
      el('mensagemCodigoFamilia').textContent = copiado
        ? 'Código copiado! Cole onde deseja compartilhar.'
        : 'Não foi possível copiar automaticamente. Selecione o código e pressione Ctrl+C.';
    } catch {
      if (usuario?.id === idAtual) el('mensagemCodigoFamilia').textContent = 'Selecione o código e pressione Ctrl+C para copiar.';
    } finally { botao.disabled = false; }
  });
  el('formVincularFamilia').addEventListener('submit', async evento => {
    evento.preventDefault();
    try {
      await pedir('/api/familia/vincular', { codigo: el('codigoVincularFamilia').value, vinculo:el('vinculoNovaPessoa').value });
      el('codigoVincularFamilia').value = '';
      await carregarFamilia();
      document.dispatchEvent(new Event('vozamiga:vinculos-alterados'));
    } catch (erro) { el('estadoFamilia').textContent = erro.message; }
  });
  document.addEventListener('vozamiga:senha-redefinida',()=>atualizarTela(null));
  fetch('/api/me', { credentials: 'same-origin' })
    .then(resposta => {
      if (!resposta.headers.get('content-type')?.includes('application/json')) throw new Error('Servidor de contas não encontrado');
      if (!resposta.ok) throw new Error('Não foi possível verificar a sessão');
      return resposta.json();
    })
    .then(resultado => atualizarTela(resultado.usuario))
    .catch(() => mostrar('mensagemConta', 'Para criar sua conta, execute node server.js e abra http://127.0.0.1:3000 (não use Live Server).'));
})();
