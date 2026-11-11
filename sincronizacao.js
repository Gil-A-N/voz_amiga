/* Cópia local imediata + sincronização versionada; conflitos exigem escolha explícita. */
(() => {
  const painel=document.createElement('aside');painel.id='estadoSincronizacao';painel.setAttribute('aria-live','polite');
  painel.style.cssText='padding:12px 20px;background:#e9f5ff;color:#163b56;border-bottom:1px solid #b9d8ec;font:16px system-ui;position:relative;z-index:20';
  document.body.prepend(painel);
  let usuario=null,geracao=0,ocupado=false,conflito=null;
  const key=id=>`vozAmiga:estado:v2:${id}`;
  const meta=id=>`vozAmiga:sync:v1:${id}`;
  const ler=(k,padrao=null)=>{try{return JSON.parse(localStorage.getItem(k))||padrao;}catch{return padrao;}};
  const aviso=t=>{painel.textContent=t;};
  const requisitar=async(method,dados)=>{
    const r=await fetch('/api/estado',{method,credentials:'same-origin',signal:AbortSignal.timeout(12000),...(dados?{headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}:{})});
    const d=await r.json();if(!r.ok && r.status!==409)throw Error(d.erro||'Servidor indisponível.');return {status:r.status,d};
  };
  const conteudo=e=>Boolean(e && (e.missoes?.length || e.recompensas?.length || Object.keys(e.historico||{}).length));
  const aplicar=(id,estado)=>{localStorage.setItem(key(id),JSON.stringify(estado));document.dispatchEvent(new Event('vozamiga:estado-remoto'));};
  const mostrarConflito=(id,remoto)=>{
    conflito={id,remoto};aviso('Há versões diferentes da rotina. Sua cópia local foi preservada. Escolha qual versão usar: ');
    const resumir=e=>`${e?.missoes?.length||0} missões, ${e?.recompensas?.length||0} recompensas, ${Object.keys(e?.historico||{}).length} dias no histórico`;
    const resumo=document.createElement('p');resumo.textContent=`Neste navegador: ${resumir(ler(key(id)))}. No servidor: ${resumir(remoto.estado)}.`;painel.append(resumo);
    const escolha=(titulo,usarLocal)=>{
      const b=document.createElement('button');b.type='button';b.textContent=titulo;b.style.margin='6px';
      b.onclick=()=>{
        if(usuario?.id!==id || !conflito)return;
        try{
          const local=ler(key(id));
          // Preserva ambas as versões antes de qualquer substituição.
          localStorage.setItem(`vozAmiga:conflito:${id}:${Date.now()}`,JSON.stringify({local,servidor:remoto.estado}));
          if(!usarLocal)aplicar(id,remoto.estado);
          localStorage.setItem(meta(id),JSON.stringify({revisao:remoto.revisao,pendente:usarLocal}));
          conflito=null;aviso('Resolvendo sincronização...');sincronizar();
        }catch{aviso('Não foi possível preservar a cópia. Libere espaço antes de resolver o conflito.');}
      };painel.append(b);
    };
    escolha('Usar versão do servidor',false);escolha('Enviar minha versão local',true);
  };
  async function sincronizar(){
    if(!usuario || ocupado || conflito)return;
    if(usuario.papel==='familiar'){aviso('Conta de apoio conectada. Mantenha o aplicativo aberto para consultar pedidos e alertas.');return;}
    const id=usuario.id,g=geracao;ocupado=true;
    try{
      const {d:remoto}=await requisitar('GET');if(g!==geracao)return;
      let estado=ler(key(id)),m=ler(meta(id));
      if(!estado){estado={versao:2,missoes:[],recompensas:[],historico:{}};localStorage.setItem(key(id),JSON.stringify(estado));}
      if(remoto.estado && JSON.stringify(remoto.estado)===JSON.stringify(estado)){
        localStorage.setItem(meta(id),JSON.stringify({revisao:remoto.revisao,pendente:false}));
      }else if(remoto.estado && (!m ? conteudo(estado) : m.pendente && m.revisao!==remoto.revisao)){
        mostrarConflito(id,remoto);return;
      }else if(remoto.estado && (!m || !m.pendente)){
        aplicar(id,remoto.estado);localStorage.setItem(meta(id),JSON.stringify({revisao:remoto.revisao,pendente:false}));
      }else{
        const snapshot=JSON.stringify(estado);
        const resultado=await requisitar('POST',{revisao:remoto.revisao,estado});if(g!==geracao)return;
        if(resultado.status===409){mostrarConflito(id,resultado.d);return;}
        const alterou=localStorage.getItem(key(id))!==snapshot;
        localStorage.setItem(meta(id),JSON.stringify({revisao:resultado.d.revisao,pendente:alterou}));
        if(alterou){aviso('Alterações locais aguardando sincronização.');return;}
      }
      aviso('Rotina sincronizada com este servidor. Mantenha o aplicativo aberto para lembretes.');
      document.dispatchEvent(new Event('vozamiga:migrar-fotos'));
    }catch(e){if(g===geracao)aviso('Sincronização pendente: '+e.message+' Sua cópia local permanece neste navegador.');}
    finally{ocupado=false;if(g!==geracao && usuario)sincronizar();}
  }
  window.vozAmigaSync={registrar(id){
    if(id==='visitante')return;
    const m=ler(meta(id),{revisao:0});localStorage.setItem(meta(id),JSON.stringify({...m,pendente:true}));
    if(!conflito)aviso('Alteração salva neste navegador; sincronização pendente.');
  }};
  document.addEventListener('vozamiga:rotina-salva',()=>sincronizar());
  document.addEventListener('vozamiga:conta-alterada',e=>{
    usuario=e.detail||null;geracao++;conflito=null;
    aviso(usuario?'Verificando rotina no servidor...':'Modo visitante: dados guardados somente neste navegador.');
    if(usuario)setTimeout(sincronizar,0);
  });
  window.addEventListener('storage',e=>{if(usuario && (e.key===key(usuario.id)||e.key===meta(usuario.id)))sincronizar();});
  window.addEventListener('online',sincronizar);
  setInterval(sincronizar,10000);
  aviso('Modo visitante: dados guardados somente neste navegador.');
})();
