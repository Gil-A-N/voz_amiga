/* Ficha declarada pelo usuário; consulta restrita a vinculados autorizados. */
(() => {
  const el=id=>document.getElementById(id);
  const criar=(tag,texto)=>{const n=document.createElement(tag);if(texto!==undefined)n.textContent=texto;return n;};
  const dialogo=el('janelaFichaSaude'),form=el('formFichaSaude'),campos=el('camposFichaSaude');
  const status=texto=>{el('estadoFichaSaude').textContent=texto;};
  const confirmacao=el('confirmacaoFichaSaude');
  const resultadoSalvamento=(texto='',estado='')=>{confirmacao.dataset.estado=estado;confirmacao.textContent=texto;};
  let usuario=null,geracao=0,revisao=0,alvo=null,consulta=0,linhaId=0;
  const api=async(rota,dados)=>{
    const r=await fetch(rota,{credentials:'same-origin',signal:AbortSignal.timeout(12000),...(dados?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}:{})});
    const d=await r.json();if(!r.ok)throw Error(d.erro||'Não foi possível consultar a ficha.');return d;
  };
  const grupos=[{select:'saudeContinuos',grupo:'grupoContinuosSaude',lista:'listaContinuosSaude',botao:'adicionarContinuoSaude',campo:'continuos'},{select:'saudeAtuais',grupo:'grupoAtuaisSaude',lista:'listaAtuaisSaude',botao:'adicionarAtualSaude',campo:'atuais'}];
  function adicionar(grupo,item={}){
    const lista=el(grupo.lista);if(lista.children.length>=20){status('Cada lista aceita até 20 medicamentos.');return;}
    const row=criar('fieldset');row.className='medicamento-ficha';row.append(criar('legend','Medicamento'));
    for(const [key,label,exemplo] of [['nome','Nome do medicamento','Nome que consta na receita'],['dosagem','Dosagem informada','Ex.: informação que consta na receita'],['uso','Horários ou forma de uso informados (opcional)','Como está usando, conforme a orientação recebida']]){
      const id=`saude-medicamento-${++linhaId}`;const l=criar('label',label);l.htmlFor=id;const input=criar('input');input.id=id;input.dataset.campo=key;input.maxLength=100;input.value=item[key]||'';input.placeholder=exemplo;input.required=key!=='uso';row.append(l,input);
    }
    const remover=criar('button','Remover este medicamento');remover.type='button';remover.onclick=()=>{row.remove();if(!lista.children.length && el(grupo.select).value==='sim')adicionar(grupo);};row.append(remover);lista.append(row);
  }
  function atualizarGrupos(){
    el('grupoCondicoesSaude').hidden=el('saudeCondicoesEstado').value!=='sim';
    for(const g of grupos){const ativo=el(g.select).value==='sim';el(g.grupo).hidden=!ativo;if(ativo&&!el(g.lista).children.length)adicionar(g);for(const campo of el(g.lista).querySelectorAll('input,button'))campo.disabled=!ativo;}
  }
  for(const g of grupos){el(g.select).addEventListener('change',atualizarGrupos);el(g.botao).onclick=()=>adicionar(g);}
  el('saudeCondicoesEstado').addEventListener('change',atualizarGrupos);
  function preencher(d){
    form.reset();el('listaContinuosSaude').replaceChildren();el('listaAtuaisSaude').replaceChildren();
    const f=d.ficha||{};revisao=f.revisao||0;
    el('saudeIdade').value=d.pessoa.idade??'';
    el('saudeTipoSanguineo').value=f.tipoSanguineo||'naoInformado';el('saudeMarcapasso').value=f.marcapasso||'naoInformado';
    el('saudeCondicoesEstado').value=f.condicoesEstado||'naoInformado';
    for(const c of form.querySelectorAll('[name=condicaoSaude]'))c.checked=f.condicoes?.includes(c.value)||false;
    el('saudeOutrasCondicoes').value=f.outrasCondicoes||'';el('saudeAlergias').value=f.alergias||'';el('saudeObservacoes').value=f.observacoes||'';el('saudeCompartilhar').checked=f.compartilhar===true;
    for(const g of grupos){el(g.select).value=f[g.campo]?.resposta||'naoInformado';for(const item of f[g.campo]?.itens||[])adicionar(g,item);}
    atualizarGrupos();
  }
  el('abrirFichaSaude').onclick=async()=>{
    if(!usuario){el('entrarConta').click();return;}
    if(usuario.papel!=='usuario')return;
    const g=++geracao;campos.disabled=true;form.reset();el('listaContinuosSaude').replaceChildren();el('listaAtuaisSaude').replaceChildren();atualizarGrupos();status('Carregando sua ficha...');
    if(!dialogo.open)dialogo.showModal();el('tituloFichaSaude').tabIndex=-1;el('tituloFichaSaude').focus({preventScroll:true});dialogo.scrollTop=0;
    try{const d=await api('/api/saude');if(g!==geracao||!dialogo.open)return;preencher(d);campos.disabled=false;dialogo.scrollTop=0;status(d.ficha?`Última atualização: ${new Date(d.ficha.atualizadoEm).toLocaleString('pt-BR')}.`:'Sua ficha ainda não foi preenchida. Responda os campos que desejar.');}
    catch(e){if(g===geracao)status(e.message+' Feche e abra a ficha para tentar novamente.');}
  };
  el('fecharFichaSaude').onclick=()=>dialogo.close();
  dialogo.addEventListener('close',()=>{resultadoSalvamento();geracao++;campos.disabled=true;form.reset();el('listaContinuosSaude').replaceChildren();el('listaAtuaisSaude').replaceChildren();});
  form.onsubmit=async e=>{
    e.preventDefault();if(usuario?.papel!=='usuario'||campos.disabled||!form.reportValidity())return;
    const medicamentos=g=>({resposta:el(g.select).value,itens:el(g.select).value==='sim'?[...el(g.lista).children].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(c=>[c.dataset.campo,c.value.trim()]))):[]});
    const dados={revisao,idade:el('saudeIdade').value===''?null:Number(el('saudeIdade').value),tipoSanguineo:el('saudeTipoSanguineo').value,marcapasso:el('saudeMarcapasso').value,condicoesEstado:el('saudeCondicoesEstado').value,condicoes:[...form.querySelectorAll('[name=condicaoSaude]:checked')].map(c=>c.value),outrasCondicoes:el('saudeOutrasCondicoes').value,continuos:medicamentos(grupos[0]),atuais:medicamentos(grupos[1]),alergias:el('saudeAlergias').value,observacoes:el('saudeObservacoes').value,compartilhar:el('saudeCompartilhar').checked};
    const g=geracao;campos.disabled=true;resultadoSalvamento('Salvando suas informações…');
    try{const d=await api('/api/saude',dados);if(g!==geracao)return;revisao=d.ficha.revisao;usuario.idade=d.pessoa.idade;if(window.vozAmigaUsuario?.id===usuario.id)window.vozAmigaUsuario.idade=d.pessoa.idade;status(`Última atualização: ${new Date(d.ficha.atualizadoEm).toLocaleString('pt-BR')}.`);resultadoSalvamento('✓ Suas informações foram salvas com sucesso.', 'sucesso');}
    catch(e){if(g===geracao)resultadoSalvamento(e.message,'erro');}
    finally{if(g===geracao)campos.disabled=false;}
  };
  const respostas={sim:'Sim',nao:'Não',naoInformado:'Não informado'};
  function renderizar(d){
    const area=el('conteudoSaudeFamiliar');area.replaceChildren();const f=d.ficha;
    el('tituloSaudeFamiliar').textContent=`Informações importantes de ${d.pessoa.nome}`;
    const dl=criar('dl');dl.className='resumo-ficha-saude';
    const item=(titulo,valor)=>{dl.append(criar('dt',titulo),criar('dd',valor));};
    item('Idade',d.pessoa.idade==null?'Não informada':`${d.pessoa.idade} anos`);
    item('Tipo sanguíneo',f.tipoSanguineo==='naoInformado'?'Não informado':f.tipoSanguineo);
    item('Marcapasso',respostas[f.marcapasso]||'Não informado');
    item('Condições de saúde',f.condicoesEstado==='sim'?[...f.condicoes,f.outrasCondicoes].filter(Boolean).join(' • '):f.condicoesEstado==='nao'?'A pessoa informou que não tem condições de saúde a registrar.':'Não informado');
    area.append(dl);
    for(const [campo,titulo] of [['continuos','Medicamentos de uso contínuo'],['atuais','Outros medicamentos em uso no momento']]){
      area.append(criar('h4',titulo));const grupo=f[campo];
      if(grupo.resposta!=='sim'){area.append(criar('p',grupo.resposta==='nao'?'A pessoa informou que não usa.':'Não informado.'));continue;}
      const lista=criar('ul');for(const m of grupo.itens)lista.append(criar('li',`${m.nome} — Dosagem: ${m.dosagem}${m.uso?' — Uso informado: '+m.uso:''}`));area.append(lista);
    }
    for(const [nome,valor] of [['Alergias e reações conhecidas',f.alergias],['Outras informações',f.observacoes]]){area.append(criar('h4',nome),criar('p',valor||'Não informado.'));}
    area.append(criar('p',`Informações preenchidas pelo usuário. Última atualização: ${new Date(f.atualizadoEm).toLocaleString('pt-BR')}.`));
  }
  async function consultar(){
    if(usuario?.papel!=='familiar'||!alvo)return;
    const id=alvo.id,g=++consulta;
    try{const d=await api('/api/saude?pessoa='+encodeURIComponent(id));if(g!==consulta||alvo?.id!==id||usuario?.papel!=='familiar')return;renderizar(d);}
    catch(e){if(g===consulta){el('conteudoSaudeFamiliar').replaceChildren(criar('p',e.message));}}
  }
  document.addEventListener('vozamiga:pessoa-selecionada',e=>{
    if(usuario?.papel!=='familiar')return;
    const mudou=alvo?.id!==e.detail?.id;alvo=e.detail||null;
    if(mudou||!alvo){consulta++;el('tituloSaudeFamiliar').textContent='Informações importantes de saúde';el('conteudoSaudeFamiliar').textContent=alvo?'Carregando ficha da pessoa selecionada...':'Selecione uma pessoa vinculada para consultar a ficha.';}
    consultar();
  });
  document.addEventListener('vozamiga:conta-alterada',e=>{
    usuario=e.detail||null;geracao++;consulta++;alvo=null;
    el('abrirFichaSaude').hidden=Boolean(usuario && usuario.papel!=='usuario');if(dialogo.open)dialogo.close();form.reset();campos.disabled=true;status('');
    el('tituloSaudeFamiliar').textContent='Informações importantes de saúde';el('conteudoSaudeFamiliar').textContent='Selecione uma pessoa vinculada para consultar a ficha.';
  });
})();
