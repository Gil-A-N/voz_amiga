(() => {
  const el = id => document.getElementById(id);
  const criar = (tag,texto,classe) => {const n=document.createElement(tag);if(texto)n.textContent=texto;if(classe)n.className=classe;return n;};
  const nome = n => String(n||'').trim().replace(/^./u,l=>l.toLocaleUpperCase('pt-BR'));
  const parentescos={'filha-filho':'Filha ou filho','neta-neto':'Neta ou neto',conjuge:'Cônjuge',cuidador:'Cuidador(a)',outro:'Outro'};
  let usuario=null,geracao=0,ocupado=false,modelo=null,pessoaSelecionada="",destinoMimo="";
  const avisosContato=new Map();
  const estado=t=>{el('estadoRedeApoio').textContent=t;};
  const api=async(rota,dados)=>{
    if(rota==='/api/apoio' && usuario?.papel==='familiar' && pessoaSelecionada)rota+='?pessoa='+encodeURIComponent(pessoaSelecionada);
    const r=await fetch(rota,{credentials:'same-origin',...(dados?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}:{})});
    const d=await r.json();if(!r.ok)throw Error(d.erro||'Não foi possível concluir a ação.');return d;
  };
  const estadoLocal=()=>{try{return JSON.parse(localStorage.getItem(`vozAmiga:estado:v2:${usuario.id}`))||{};}catch{return{};}};
  const rotina=()=>{
    const e=estadoLocal(),dia=new Date().toLocaleDateString('sv-SE'),concluidas=e.historico?.[dia]||{};
    const hoje=(e.missoes||[]).filter(m=>!m.inicio || (m.inicio<=dia && (m.fim||m.inicio)>=dia));
    const atividade=m=>({nome:m.nome,hora:m.hora,detalhe:m.tipo==='medicamento'?`${m.medicamento||''} · ${m.dosagem||''}`:m.exame||m.detalhe||'',concluida:Boolean(concluidas[m.id])});
    return {missoes:hoje.filter(m=>m.tipo!=='exames').slice(0,100).map(atividade),exames:hoje.filter(m=>m.tipo==='exames').slice(0,100).map(atividade),recompensas:(e.recompensas||[]).slice(0,100).map(r=>({nome:r.nome,data:r.data,detalhe:`Meta: ${r.pontos} pontos${r.punicao?' · Punição: '+r.punicao:''}`,responsavelId:r.responsavel?.id||'',responsavel:r.responsavel?.nome||''}))};
  };
  const sincronizar=async()=>{if(usuario?.papel==='usuario' && modelo?.temCompartilhamento)await api('/api/apoio/rotina',rotina());};
  let chaveMimo=null;
  const ajustarPerfil = () => {
    const apoio = usuario?.papel === 'familiar';
    el('janelaMimo').close(); el('formMimo').reset(); el('estadoMimo').textContent=''; chaveMimo=null;
    document.body.classList.toggle('modo-apoio', apoio);
    el('painelFamiliar').hidden = !apoio;
    ['abrirMenuMissoes','abrirRecompensas'].forEach(id => el(id).hidden = apoio);
    ['menuMimo','menuPedidosApoio','menuRotinaApoio','menuRecompensasApoio'].forEach(id => el(id).hidden = !apoio);
    el('abrirInicio').innerHTML = apoio ? '<span>⌂</span> Painel de cuidado' : '<span>⌂</span> Início';
    el('tituloFamilia').textContent = apoio ? '👤 Pessoa acompanhada' : '👥 Minha Família';
    el('abrirFamilia').innerHTML = apoio ? '<span>👤</span> Pessoa acompanhada' : '<span>👥</span> Minha Família';
    el('tituloPainelFamiliar').textContent = `Olá, ${nome(usuario?.nome)}!`;
    el('pessoaAcompanhadaPainel').textContent = 'Carregando vínculo...';
    el('contatoPessoaPainel').replaceChildren();
    el('resumoPedidosPainel').textContent = 'Consulte os pedidos recebidos.';
    el('resumoRotinaPainel').textContent = 'A pessoa acompanhada escolhe o que compartilhar.';
    el('resumoRecompensasPainel').textContent = 'Confira os combinados autorizados.';
    el('estadoPainelFamiliar').textContent = '';
    ['janelaMissoes','janelaRecompensas'].forEach(id => {if (apoio && el(id).open) el(id).close();});
  };
  const atualizarPainel = d => {
    if (usuario?.papel !== 'familiar') return;
    const seletor=el('selecionarPessoaApoio');seletor.replaceChildren();
    (d.acompanhados||[]).forEach(p=>seletor.add(new Option(nome(p.nome),p.id)));
    const pessoa = d.pessoas[0];document.dispatchEvent(new CustomEvent('vozamiga:pessoa-selecionada',{detail:pessoa ? {id:pessoa.id,nome:pessoa.nome}:null}));pessoaSelecionada=pessoa?.id||'';seletor.value=pessoaSelecionada;seletor.disabled=!d.acompanhados?.length;
    el('pessoaAcompanhadaPainel').textContent = pessoa ? `Você acompanha ${nome(pessoa.nome)}.` : 'Sua conta ainda não está vinculada. Abra Pessoa acompanhada e informe o código recebido.';
    const contatos = el('contatoPessoaPainel'); contatos.replaceChildren();
    if (pessoa?.telefone) {
      const ligar=criar('a','📞 Ligar para '+nome(pessoa.nome)); ligar.href=`tel:+${pessoa.telefone}`;
      const whats=criar('a','💬 WhatsApp');whats.href=`https://wa.me/${pessoa.telefone}`;whats.target='_blank';whats.rel='noopener noreferrer';contatos.append(ligar,whats);
    }
    const pendentes=d.pedidos.filter(p=>!(p.respostas||[]).some(r=>r.id===usuario.id));
    el('resumoPedidosPainel').textContent = `${pendentes.length} pedido(s) aguardando sua resposta · ${d.pedidos.length} no histórico.`;
    const campos=d.compartilhados;
    el('resumoRotinaPainel').textContent = campos.missoes || campos.exames ? `${campos.missoes?.length||0} missão(ões) · ${campos.exames?.length||0} exame(s) compartilhado(s).` : 'Missões e exames ainda não foram autorizados para sua conta.';
    el('resumoRecompensasPainel').textContent = campos.recompensas ? `${campos.recompensas.length} recompensa(s) compartilhada(s).` : 'Peça à pessoa acompanhada para autorizar Recompensas e combinados na Rede de Apoio.';
    el('estadoPainelFamiliar').textContent = 'Painel atualizado às '+new Date().toLocaleTimeString('pt-BR');
  };
  const renderizar=d=>{
    atualizarPainel(d);
    const pessoas=el('pessoasRedeApoio');pessoas.replaceChildren();
    if(usuario.papel==='usuario'){
      const form=criar('form');form.className='form-nova-missao';const label=criar('label','Meu telefone para a rede de apoio');const campo=criar('input');campo.type='tel';campo.value=d.telefone||'';campo.maxLength=25;label.append(campo);const botao=criar('button','Salvar meu telefone');botao.type='submit';campo.setAttribute('aria-describedby','orientacaoMeuTelefoneApoio');const orientacao=criar('p','Digite aqui o seu número com DDD. Assim, seus familiares e cuidadores vinculados podem ligar ou mandar mensagem para você pelo WhatsApp.');orientacao.id='orientacaoMeuTelefoneApoio';form.append(label,orientacao,botao);
      form.addEventListener('submit',async e=>{e.preventDefault();const g=geracao;botao.disabled=true;try{await api('/api/apoio/perfil',{telefone:campo.value});if(g===geracao){await carregar(true);estado('Seu telefone foi salvo para os vinculados.');}}catch(e){if(g===geracao)estado(e.message);}finally{botao.disabled=false;}});pessoas.append(form);
    }
    if(!d.pessoas.length)pessoas.append(criar('p','Nenhuma pessoa vinculada. Crie o vínculo em Minha Família.'));
    const destinatarios=el('destinatarioPedidoApoio');destinatarios.replaceChildren(new Option('Todos os vinculados',''));
    const recompensas=usuario?.papel==='usuario'?estadoLocal().recompensas||[]:d.compartilhados.recompensas||[];
    d.pessoas.forEach(p=>{
      const card=criar('div','', 'pessoa-apoio');card.append(criar('strong',`${p.principal?'⭐ ':''}${nome(p.nome)}`),criar('p',parentescos[p.vinculo]||p.vinculo||'Familiar'));
      const telefone=p.telefone||'';
      if(telefone){const ligar=criar('a','📞 Ligar');ligar.href=`tel:+${telefone}`;const whats=criar('a','💬 WhatsApp');whats.href=`https://wa.me/${telefone}`;whats.target='_blank';whats.rel='noopener noreferrer';card.append(ligar,whats);}
      else card.append(criar('p','Telefone ainda não cadastrado nesta rede.'));
      if(usuario.papel==='usuario'){
        destinatarios.add(new Option(nome(p.nome),p.id));
        const form=criar('form');form.className='form-nova-missao';
        const telefoneLabel=criar('label',`Telefone de ${nome(p.nome)} com DDD (opcional)`),campo=criar('input');campo.type='tel';campo.value=telefone;campo.maxLength=25;const orientacao=criar('p',`Digite o número de ${nome(p.nome)}, incluindo o DDD. Depois de salvar, use Ligar ou WhatsApp no cartão para falar com essa pessoa.`);orientacao.id=`orientacaoTelefoneApoio-${p.id}`;campo.setAttribute('aria-describedby',orientacao.id);telefoneLabel.append(campo);form.append(telefoneLabel,orientacao);
        const principal=criar('input');principal.type='checkbox';principal.checked=Boolean(p.principal);const lp=criar('label');lp.append(principal,document.createTextNode(' Contato principal'));form.append(lp);
        form.append(criar('p','Permitir que esta pessoa consulte:'));
        const checks={};for(const [key,label] of [['missoes','Missões do dia'],['exames','Informações de exames (sem fotos)'],['recompensas','Recompensas e combinados']]){
          const check=criar('input');check.type='checkbox';check.checked=Boolean(p.permissoes?.[key]);checks[key]=check;const l=criar('label');l.append(check,document.createTextNode(' '+label));form.append(l);
        }
        const salvar=criar('button','Salvar contato e permissões');salvar.type='submit';
        const salvo=avisosContato.get(p.id);
        const aviso=criar('p',salvo?.texto,'confirmacao-salvamento');
        aviso.setAttribute('role','status');aviso.dataset.estado=salvo?.tipo||'';form.append(salvar,aviso);
        const informar=(texto,tipo='')=>{
          if(texto)avisosContato.set(p.id,{texto,tipo});else avisosContato.delete(p.id);
          aviso.dataset.estado=tipo;aviso.textContent=texto;
        };
        form.addEventListener('input',()=>informar(''));
        form.addEventListener('submit',async e=>{
          e.preventDefault();if(salvar.disabled)return;
          const g=geracao;salvar.disabled=true;informar('Salvando...');
          try{
            await api('/api/apoio/configurar',{id:p.id,telefone:campo.value,principal:principal.checked,permissoes:Object.fromEntries(Object.entries(checks).map(([k,c])=>[k,c.checked]))});
          }catch(e){
            if(g===geracao)informar('Não foi possível salvar o contato e as permissões. '+e.message,'erro');
            return;
          }finally{salvar.disabled=false;}
          if(g!==geracao)return;
          informar('✓ Contato e permissões salvos com sucesso.','sucesso');
          await carregar(true);
          if(g===geracao)sincronizar().catch(()=>{});
        });
        card.append(form);
      }
      const combinadas=recompensas.filter(r=>(r.responsavel?.id||r.responsavelId)===p.id);
      if(combinadas.length)card.append(criar('p','🏆 Responsável por: '+combinadas.map(r=>r.nome).join(', ')));
      pessoas.append(card);
    });
    el('formPedidoApoio').hidden=usuario.papel!=='usuario';el('enviarPedidoApoio').disabled=!d.pessoas.length;
    const painel=el('recompensasRedeApoio');painel.replaceChildren();
    const combinados=usuario.papel==='usuario' ? (d.recompensas||[]) : recompensas;
    if(!combinados.length)painel.append(criar('p',usuario.papel==='usuario'?'Cadastre recompensas para combinar com sua rede.':(d.compartilhados.recompensas ? 'Nenhuma recompensa cadastrada para esta pessoa.' : 'Peça à pessoa acompanhada para abrir Rede de Apoio, marcar Recompensas e combinados no seu cartão e salvar.')));
    for (const r of combinados) {
      const card=criar('article','','pessoa-apoio recompensa-apoio');
      const dia=/^\d{4}-\d{2}-\d{2}$/.test(r.data) ? r.data.split('-').reverse().join('/') : 'Não informada';
      card.append(criar('h4',r.nome),criar('p','Data combinada: '+dia));
      if(Number.isFinite(r.pontos))card.append(criar('p','Meta: '+r.pontos+' pontos'));
      card.append(criar('p','Responsável: '+(nome(r.responsavel)||'Ainda não escolhido')));
      if(r.punicao)card.append(criar('p','Punição combinada: '+r.punicao));
      if(r.detalhe)card.append(criar('p',r.detalhe));
      const aviso=criar('p','','confirmacao-salvamento');
      aviso.setAttribute('role','status');
      const confirmarVisual=()=>{
        aviso.dataset.estado='sucesso';
        aviso.textContent=usuario.papel==='familiar' && r.responsavelId===usuario.id
          ? '✓ Você confirmou seu compromisso.'
          : '✓ '+nome(r.responsavel)+' confirmou o compromisso.';
      };
      if(r.confirmadoEm)confirmarVisual();
      const pendente=criar('p','Aguardando confirmação do responsável.');
      if(!r.confirmadoEm && r.responsavelId)card.append(pendente);
      if(r.versao && !r.confirmadoEm){
        const botao=criar('button','Confirmar meu compromisso');
        botao.type='button';
        botao.addEventListener('click',async()=>{
          const g=geracao;
          botao.disabled=true;aviso.dataset.estado='';aviso.textContent='Salvando...';
          try{
            await api('/api/apoio/confirmar-recompensa',{pessoaId:d.pessoas[0].id,id:r.id,versao:r.versao});
            if(g!==geracao)return;
            confirmarVisual();pendente.remove();botao.hidden=true;
            await carregar(true);
          }catch(e){
            if(g!==geracao)return;
            botao.disabled=false;aviso.dataset.estado='erro';aviso.textContent=e.message;
          }
        });
        card.append(botao);
      }
      card.append(aviso);painel.append(card);
    }
    const compartilhados=el('dadosCompartilhadosApoio');compartilhados.replaceChildren();
    if(usuario.papel==='familiar'){
      if(!Object.keys(d.compartilhados).length)compartilhados.append(criar('p','A pessoa acompanhada ainda não autorizou compartilhar informações com você.'));
      for(const [campo,titulo] of [['missoes','Missões compartilhadas'],['exames','Informações de exames']])if(d.compartilhados[campo]){
        compartilhados.append(criar('h3',titulo));if(!d.compartilhados[campo].length)compartilhados.append(criar('p','Nenhum registro disponível.'));
        d.compartilhados[campo].forEach(m=>compartilhados.append(criar('p',`${m.hora||''} · ${m.nome} · ${m.detalhe||''}${m.concluida?' · Concluída':''}`)));
      }
      if(d.compartilhados.atualizadoEm)compartilhados.append(criar('small','Última atualização: '+new Date(d.compartilhados.atualizadoEm).toLocaleString('pt-BR')));
    }
    const historico=el('historicoRedeApoio');historico.replaceChildren();
    if(!d.pedidos.length)historico.append(criar('p','Nenhum pedido registrado.'));
    d.pedidos.slice().reverse().forEach(p=>{
      const item=criar('div','','pedido-apoio');item.append(criar('strong',`${nome(p.nome)} · ${p.tipo}`),criar('p',p.mensagem||'Pedido de ajuda'),criar('small',new Date(p.criadoEm).toLocaleString('pt-BR')));
      if(p.localizacao){const mapa=criar('a','📍 Ver localização');mapa.href=`https://www.google.com/maps?q=${p.localizacao.latitude},${p.localizacao.longitude}`;mapa.target='_blank';mapa.rel='noopener noreferrer';item.append(mapa);}
      const respostas=p.respostas||[];item.append(criar('p',respostas.length?'✅ Vou ajudar: '+respostas.map(r=>nome(r.nome)).join(', '):'Aguardando resposta.'));
      if(usuario.papel==='familiar'){
        const botao=criar('button',respostas.some(r=>r.id===usuario.id)?'✓ Você confirmou que vai ajudar':'✅ Vou ajudar');botao.type='button';botao.disabled=respostas.some(r=>r.id===usuario.id);
        botao.addEventListener('click',async()=>{const g=geracao;botao.disabled=true;try{await api('/api/apoio/responder',{id:p.id});if(g===geracao){await carregar(true);estado('Sua resposta foi registrada. Entre em contato para combinar a ajuda.');}}catch(e){if(g===geracao){botao.disabled=false;estado(e.message);}}});item.append(botao);
      }
      historico.append(item);
    });
  };
  const carregar=async(forcar=false)=>{
    if(!usuario){el('pessoasRedeApoio').replaceChildren();el('historicoRedeApoio').replaceChildren();el('dadosCompartilhadosApoio').replaceChildren();el('recompensasRedeApoio').replaceChildren();el('formPedidoApoio').hidden=true;estado('Entre na sua conta para consultar a rede.');return;}
    if(ocupado)return;
    if(!forcar && el('janelaRedeApoio').contains(document.activeElement) && document.activeElement.matches('input,select,textarea'))return;
    const g=geracao;ocupado=true;
    try{const d=await api('/api/apoio');if(g!==geracao)return;modelo=d;renderizar(d);if(usuario.papel==='usuario')document.dispatchEvent(new CustomEvent('vozamiga:compromissos-recompensa',{detail:d.recompensas||[]}));}catch(e){if(g===geracao){estado(e.message);if(usuario?.papel==='familiar'){el('estadoPainelFamiliar').textContent=e.message;document.dispatchEvent(new CustomEvent('vozamiga:pessoa-selecionada',{detail:null}));}}}finally{ocupado=false;if(g!==geracao && usuario)carregar(true);}
  };
  const abrir=()=>{if(!el('janelaRedeApoio').open)el('janelaRedeApoio').showModal();estado('Carregando sua rede...');carregar(true).then(()=>{if(usuario)estado('Os pedidos são consultados pelas contas abertas neste servidor.');});};
  el('abrirRedeApoio').addEventListener('click',abrir);el('verRedeApoio').addEventListener('click',abrir);
  const abrirParte = async id => {
    if (!el('janelaRedeApoio').open) el('janelaRedeApoio').showModal();
    await carregar(true);
    el(id).scrollIntoView?.({block:'start'});
  };
  for (const [botao,parte] of [['menuPedidosApoio','historicoRedeApoio'],['verPedidosPainel','historicoRedeApoio'],['menuRotinaApoio','dadosCompartilhadosApoio'],['verRotinaPainel','dadosCompartilhadosApoio'],['menuRecompensasApoio','recompensasRedeApoio'],['verRecompensasPainel','recompensasRedeApoio']]) el(botao).addEventListener('click',()=>abrirParte(parte));
  el('abrirRecompensas').addEventListener('click',()=>carregar(true));
  el('atualizarRedeApoio').addEventListener('click',()=>carregar(true));
  const abrirMimo=async()=>{
    if(usuario?.papel!=='familiar')return;
    const g=geracao;
    await carregar(true); if(g!==geracao)return;
    destinoMimo=modelo?.pessoas[0]?.id||'';
    el('destinoMimo').textContent=modelo?.pessoas[0] ? 'Para '+nome(modelo.pessoas[0].nome) : 'Vincule uma pessoa em Pessoa acompanhada para dar um mimo.';
    el('enviarMimo').disabled=!modelo?.pessoas.length;
    el('estadoMimo').textContent=''; chaveMimo=null;
    if(!el('janelaMimo').open)el('janelaMimo').showModal();
  };
  ['menuMimo','darMimoPainel'].forEach(id=>el(id).addEventListener('click',abrirMimo));
  el('fecharMimo').addEventListener('click',()=>el('janelaMimo').close());
  el('formMimo').addEventListener('submit',async e=>{
    e.preventDefault(); if(usuario?.papel!=='familiar'||el('enviarMimo').disabled)return;
    const pontos=Number(el('pontosMimo').value),mensagem=el('mensagemMimo').value;
    if(!Number.isInteger(pontos)||pontos<1||pontos>1000)return;
    const g=geracao,botao=el('enviarMimo');botao.disabled=true;
    // Uma tentativa repetida após falha de rede mantém a mesma identificação.
    chaveMimo ||= crypto.randomUUID();
    try {const d=await api('/api/mimos',{pontos,mensagem,chave:chaveMimo,pessoaId:destinoMimo});if(g!==geracao)return;el('estadoMimo').textContent=`Mimo enviado! ${d.pontos} pontos foram registrados para a pessoa acompanhada.`;chaveMimo=null;el('formMimo').reset();}
    catch(e){if(g===geracao)el('estadoMimo').textContent=e.message;}
    finally{if(g===geracao)botao.disabled=false;}
  });
  el('selecionarPessoaApoio').addEventListener('change',()=>{pessoaSelecionada=el('selecionarPessoaApoio').value;geracao++;modelo=null;el('janelaMimo').close();el('estadoPainelFamiliar').textContent='Carregando pessoa selecionada...';document.dispatchEvent(new CustomEvent('vozamiga:pessoa-selecionada',{detail:null}));carregar(true);});
  document.addEventListener('vozamiga:vinculos-alterados',()=>carregar(true));
  el('formPedidoApoio').addEventListener('submit',async e=>{e.preventDefault();const g=geracao,botao=el('enviarPedidoApoio');botao.disabled=true;try{await api('/api/apoio/pedir',{tipo:el('tipoPedidoApoio').value,destinatario:el('destinatarioPedidoApoio').value,mensagem:el('mensagemPedidoApoio').value});if(g!==geracao)return;el('mensagemPedidoApoio').value='';await carregar(true);estado('Pedido registrado. Acompanhe as respostas no histórico.');}catch(e){if(g===geracao)estado(e.message);}finally{botao.disabled=false;}});
  document.addEventListener('vozamiga:conta-alterada',e=>{usuario=e.detail||null;geracao++;modelo=null;avisosContato.clear();pessoaSelecionada='';ajustarPerfil();el('formPedidoApoio').reset();if(el('janelaRedeApoio').open)el('janelaRedeApoio').close();el('pessoasRedeApoio').replaceChildren();el('historicoRedeApoio').replaceChildren();el('recompensasRedeApoio').replaceChildren();el('dadosCompartilhadosApoio').replaceChildren();el('formPedidoApoio').hidden=true;carregar(true).then(()=>sincronizar()).catch(()=>{});});
  setInterval(()=>{if(usuario){if(el('janelaRedeApoio').open || el('janelaRecompensas').open || usuario.papel==='familiar')carregar();sincronizar().catch(()=>{});}},10000);
})();
