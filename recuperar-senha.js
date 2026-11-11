(() => {
 const el=id=>document.getElementById(id);
 let token='';
 const alternar=(campo,botao)=>{
  const c=el(campo),b=el(botao),visivel=c.type==='password';c.type=visivel?'text':'password';b.textContent=visivel?'Ocultar':'Mostrar';b.setAttribute('aria-pressed',String(visivel));b.setAttribute('aria-label',visivel?'Ocultar senha':'Mostrar senha');
 };
 el('mostrarSenhaEntrar').onclick=()=>alternar('senhaEntrar','mostrarSenhaEntrar');
 el('mostrarNovaSenhaLink').onclick=()=>{alternar('novaSenhaLink','mostrarNovaSenhaLink');el('confirmarNovaSenhaLink').type=el('novaSenhaLink').type;};
 const ocultarEntrada=()=>{el('senhaEntrar').type='password';el('mostrarSenhaEntrar').textContent='Mostrar';el('mostrarSenhaEntrar').setAttribute('aria-pressed','false');el('mostrarSenhaEntrar').setAttribute('aria-label','Mostrar senha');};
 el('janelaEntrar').addEventListener('close',()=>{ocultarEntrada();el('senhaEntrar').value='';el('painelRedefinirSenha').hidden=true;el('estadoPedirRedefinicao').textContent='';el('formPedirRedefinicao').reset();});
 el('emailEntrar').addEventListener('input',()=>{el('painelRedefinirSenha').hidden=true;el('estadoPedirRedefinicao').textContent='';});
 document.addEventListener('vozamiga:oferecer-redefinicao',e=>{const novo=el('painelRedefinirSenha').hidden;el('painelRedefinirSenha').hidden=false;el('emailRedefinicao').value=e.detail||'';if(novo){el('tituloPedirRedefinicao').tabIndex=-1;el('tituloPedirRedefinicao').focus();}});
 const api=async(url,dados)=>{const r=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados),signal:AbortSignal.timeout(25000)});const d=await r.json();if(!r.ok)throw Error(d.erro||'Não foi possível concluir.');return d;};
 let pedido=0;
 el('formPedirRedefinicao').onsubmit=async e=>{
  e.preventDefault();const g=++pedido,email=el('emailRedefinicao').value.trim(),b=el('enviarLinkRedefinicao');b.disabled=true;el('estadoPedirRedefinicao').textContent='Solicitando o link...';
  try{const d=await api('/api/solicitar-redefinicao',{email});if(g===pedido&&el('janelaEntrar').open)el('estadoPedirRedefinicao').textContent=d.mensagem;}
  catch(e){if(g===pedido&&el('janelaEntrar').open)el('estadoPedirRedefinicao').textContent=e.message;}
  finally{if(g===pedido)b.disabled=false;}
 };
 el('janelaEntrar').addEventListener('close',()=>{pedido++;el('enviarLinkRedefinicao').disabled=false;});
 const modal=el('janelaRedefinirSenha');
 const abrirLink=()=>{
  const hash=location.hash,match=hash.match(/^#redefinir-senha=([a-f0-9]{64})$/);
  if(!hash.startsWith('#redefinir-senha'))return;
  history.replaceState(null,'',location.pathname+location.search);token=match?.[1]||'';
  el('formNovaSenha').reset();el('formNovaSenha').hidden=!token;el('estadoNovaSenha').textContent=token?'':'Link inválido. Solicite um novo link na tela de entrada.';
  if(!modal.open)modal.showModal();
 };
 window.addEventListener('hashchange',abrirLink);abrirLink();
 el('fecharRedefinirSenha').onclick=()=>modal.close();
 modal.addEventListener('close',()=>{token='';el('formNovaSenha').reset();el('novaSenhaLink').type='password';el('confirmarNovaSenhaLink').type='password';el('mostrarNovaSenhaLink').textContent='Mostrar';el('mostrarNovaSenhaLink').setAttribute('aria-pressed','false');});
 el('formNovaSenha').onsubmit=async e=>{
  e.preventDefault();const novaSenha=el('novaSenhaLink').value;
  if(novaSenha!==el('confirmarNovaSenhaLink').value){el('estadoNovaSenha').textContent='As senhas não conferem. Digite a mesma senha nos dois campos.';return;}
  if(!token)return;
  const b=el('confirmarRedefinicao');b.disabled=true;el('estadoNovaSenha').textContent='Salvando a nova senha...';
  try{const d=await api('/api/redefinir-senha',{token,novaSenha});token='';el('formNovaSenha').reset();el('formNovaSenha').hidden=true;el('estadoNovaSenha').textContent=d.mensagem;document.dispatchEvent(new Event('vozamiga:senha-redefinida'));}
  catch(e){el('estadoNovaSenha').textContent=e.message;}
  finally{b.disabled=false;}
 };
})();
