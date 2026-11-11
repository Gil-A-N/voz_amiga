'use strict';
const crypto=require('node:crypto');
module.exports=({banco,gravar,gravarSessoes,sessoes,scrypt,enderecoPublico,resposta,criarEmail=require('./email')})=>{
 if(!banco.recuperacoesSenha || typeof banco.recuperacoesSenha!=='object' || Array.isArray(banco.recuperacoesSenha))banco.recuperacoesSenha={};
 const falhas=new Map(),pedidos=new Map(),ocupados=new Set();
 const hash=token=>crypto.createHash('sha256').update(token).digest('hex');
 const registrarFalha=email=>{const anterior=falhas.get(email);const n=anterior&&anterior.expira>Date.now()?anterior.n+1:1;falhas.set(email,{n,expira:Date.now()+30*60000});return n>=4;};
 const deveOferecer=email=>{const f=falhas.get(email);return Boolean(f&&f.expira>Date.now()&&f.n>=4);};
 const limparFalhas=email=>falhas.delete(email);
 const limitar=(key,max,janelams)=>{const agora=Date.now();const itens=(pedidos.get(key)||[]).filter(t=>agora-t<janelams);if(itens.length>=max)return false;itens.push(agora);pedidos.set(key,itens);return true;};
 const limpeza=setInterval(()=>{const agora=Date.now();for(const[k,v]of falhas)if(v.expira<agora)falhas.delete(k);for(const[k,v]of pedidos)if(!v.some(t=>agora-t<3600000))pedidos.delete(k);},60000);limpeza.unref();
 async function tratar(rota,d,res){
  if(rota!=='/api/solicitar-redefinicao'&&rota!=='/api/redefinir-senha')return false;
  if(rota==='/api/solicitar-redefinicao'){
   const email=typeof d.email==='string'?d.email.trim().toLowerCase():'';
   if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)){resposta(res,400,{erro:'Informe um e-mail válido.'});return true;}
   if(!limitar('email:'+email,3,15*60000)||!limitar('global',30,3600000)){resposta(res,429,{erro:'Limite de pedidos atingido. Aguarde 15 minutos antes de tentar novamente.'});return true;}
   const enviar=criarEmail();
   if(!enviar){resposta(res,503,{erro:'O envio de e-mails ainda não está configurado nesta instalação. Configure o remetente conforme CONFIGURAR-EMAIL.txt.'});return true;}
   const usuario=banco.usuarios.find(u=>u.email===email);
   const mensagem='Se este e-mail estiver cadastrado, o link de redefinição será enviado. Confira também a pasta de spam.';
   if(!usuario){resposta(res,200,{mensagem});return true;}
   if(ocupados.has(usuario.id)){resposta(res,429,{erro:'Já existe uma solicitação em andamento. Aguarde.'});return true;}
   ocupados.add(usuario.id);
   const token=crypto.randomBytes(32).toString('hex');const chave=hash(token);
   const anterior=banco.recuperacoesSenha[usuario.id];
   const registro={chave,expira:Date.now()+30*60000,versao:usuario.versaoSessao||0,senhaRef:hash(usuario.senha)};
   try{
    for(const[id,r]of Object.entries(banco.recuperacoesSenha))if(r.expira<=Date.now())delete banco.recuperacoesSenha[id];
    // Um pedido novo só invalida o anterior depois que a mensagem for aceita.
    await enviar(usuario.email,`${enderecoPublico}/#redefinir-senha=${token}`);
    if((usuario.versaoSessao||0)!==registro.versao||hash(usuario.senha)!==registro.senhaRef)throw Error('Conta alterada durante o envio');
    banco.recuperacoesSenha[usuario.id]=registro;await gravar();
    resposta(res,200,{mensagem});
   }catch{if(banco.recuperacoesSenha[usuario.id]===registro){if(anterior)banco.recuperacoesSenha[usuario.id]=anterior;else delete banco.recuperacoesSenha[usuario.id];}resposta(res,503,{erro:'Não foi possível enviar o link agora. Confira a configuração de e-mail e tente novamente.'});}
   finally{ocupados.delete(usuario.id);}
   return true;
  }
  if(!limitar('reset-global',30,60000)){resposta(res,429,{erro:'Muitas tentativas. Aguarde um minuto.'});return true;}
  const invalido=()=>resposta(res,400,{erro:'Link inválido, expirado ou já utilizado. Solicite um novo link.'});
  if(typeof d.token!=='string'||!/^[a-f0-9]{64}$/.test(d.token)){invalido();return true;}
  if(typeof d.novaSenha!=='string'||d.novaSenha.length<8||d.novaSenha.length>128){resposta(res,400,{erro:'A nova senha deve ter entre 8 e 128 caracteres.'});return true;}
  const chave=hash(d.token);
  const entrada=Object.entries(banco.recuperacoesSenha).find(([,r])=>r.chave===chave&&r.expira>Date.now());
  const usuario=entrada&&banco.usuarios.find(u=>u.id===entrada[0]);const registro=entrada?.[1];
  if(!usuario||(usuario.versaoSessao||0)!==registro.versao||hash(usuario.senha)!==registro.senhaRef){invalido();return true;}
  const salt=crypto.randomBytes(16).toString('hex');const derivada=await scrypt(d.novaSenha,salt,64);
  // A derivação cede execução: apenas uma confirmação pode consumir o registro.
  if(banco.recuperacoesSenha[usuario.id]!==registro||registro.expira<=Date.now()||(usuario.versaoSessao||0)!==registro.versao||hash(usuario.senha)!==registro.senhaRef){invalido();return true;}
  const anterior={senha:usuario.senha,versao:usuario.versaoSessao};
  usuario.senha=`${salt}:${derivada.toString('hex')}`;usuario.versaoSessao=(usuario.versaoSessao||0)+1;delete banco.recuperacoesSenha[usuario.id];
  try{await gravar();}catch(e){usuario.senha=anterior.senha;usuario.versaoSessao=anterior.versao;banco.recuperacoesSenha[usuario.id]=registro;throw e;}
  for(const[k,s]of sessoes)if(s.id===usuario.id)sessoes.delete(k);
  // A versão persistida da conta também invalida sessões antigas após reiniciar.
  try{await gravarSessoes();}catch{console.error('Não foi possível atualizar o arquivo de sessões após redefinir a senha.');}
  limparFalhas(usuario.email);resposta(res,200,{mensagem:'Senha redefinida. Entre novamente com sua nova senha.'});return true;
 }
 return {tratar,registrarFalha,deveOferecer,limparFalhas};
};
