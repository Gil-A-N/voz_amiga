'use strict';
const fs=require('node:fs');const path=require('node:path');
module.exports=()=>{
 let config={};const file=path.join(__dirname,'email.config.json');
 try{if(fs.existsSync(file))config=JSON.parse(fs.readFileSync(file,'utf8'));}catch{return null;}
 const host=process.env.VOZ_AMIGA_SMTP_HOST||config.host;
 const user=process.env.VOZ_AMIGA_SMTP_USER||config.usuario;
 const pass=process.env.VOZ_AMIGA_SMTP_PASS||config.senha;
 const accessToken=process.env.VOZ_AMIGA_SMTP_TOKEN||config.accessToken;
 const from=process.env.VOZ_AMIGA_EMAIL_FROM||config.remetente;
 const port=Number(process.env.VOZ_AMIGA_SMTP_PORT||config.porta||587);
 const secure=process.env.VOZ_AMIGA_SMTP_SECURE ? process.env.VOZ_AMIGA_SMTP_SECURE==='true' : config.seguro===true || port===465;
 if(!host||!user||(!pass&&!accessToken)||!from||!Number.isInteger(port)||port<1||port>65535||/[\r\n]/.test(from))return null;
 let nodemailer;try{nodemailer=require('./vendor/nodemailer');}catch{return null;}
 const transporte=nodemailer.createTransport({host,port,secure,requireTLS:!secure,auth:accessToken?{type:'OAuth2',user,accessToken}:{user,pass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false});
 return async(destino,link)=>{
  const resultado=await transporte.sendMail({from:{name:'Voz Amiga',address:from},to:{address:destino},subject:'Redefinição de senha do Voz Amiga',text:`Recebemos uma solicitação para redefinir sua senha do Voz Amiga.\n\nAbra este link no mesmo computador em que o aplicativo está funcionando:\n${link}\n\nO link é válido por 30 minutos e só pode ser usado uma vez. Solicitar o link não altera sua senha. Se não fez este pedido, ignore esta mensagem.\n\nO servidor do aplicativo precisa continuar aberto.\n`});
  if(!resultado.accepted?.length)throw Error('Envio não aceito');
 };
};
