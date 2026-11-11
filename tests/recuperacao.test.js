'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const tls=require('node:tls');const net=require('node:net');const {spawn,execFileSync}=require('node:child_process');
const portaLivre=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
test('recuperação por SMTP TLS, quarta falha, uso único, expiração e sessões revogadas',{timeout:30000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'voz-reset-'));const cert=path.join(dir,'cert.pem'),key=path.join(dir,'key.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost'],{stdio:'ignore'});
 const mensagens=[];let rejeitar=false;
 const smtp=tls.createServer({cert:fs.readFileSync(cert),key:fs.readFileSync(key)},socket=>{
  socket.on('error',()=>{});socket.write('220 localhost teste SMTP\r\n');let buffer='',emDados=false,mail=[];
  socket.on('data',chunk=>{buffer+=chunk.toString();let pos;while((pos=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,pos);buffer=buffer.slice(pos+2);
   if(emDados){if(line==='.'){emDados=false;mensagens.push(mail.join('\r\n'));mail=[];socket.write('250 queued\r\n');}else mail.push(line);continue;}
   if(/^EHLO|^HELO/.test(line))socket.write('250-localhost\r\n250-AUTH PLAIN\r\n250 SIZE 200000\r\n');
   else if(/^AUTH/.test(line))socket.write('235 authenticated\r\n');
   else if(/^MAIL FROM|^RCPT TO/.test(line))socket.write(rejeitar?'550 rejected\r\n':'250 ok\r\n');
   else if(line==='DATA'){emDados=true;socket.write('354 send data\r\n');}
   else if(line==='QUIT'){socket.end('221 bye\r\n');}else socket.write('250 ok\r\n');
  }});
 });
 await new Promise(resolve=>smtp.listen(0,'127.0.0.1',resolve));const porta=await portaLivre();const base=`http://127.0.0.1:${porta}`;let processo;
 const env={...process.env,VOZ_AMIGA_PORT:String(porta),VOZ_AMIGA_DATA_DIR:path.join(dir,'dados'),VOZ_AMIGA_SMTP_HOST:'localhost',VOZ_AMIGA_SMTP_PORT:String(smtp.address().port),VOZ_AMIGA_SMTP_SECURE:'true',VOZ_AMIGA_SMTP_USER:'remetente@example.test',VOZ_AMIGA_SMTP_PASS:'senha-de-teste',VOZ_AMIGA_EMAIL_FROM:'remetente@example.test',NODE_EXTRA_CA_CERTS:cert};
 const api=async(route,data,cookie='')=>{const r=await fetch(base+route,{method:data===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',Cookie:cookie},...(data===undefined?{}:{body:JSON.stringify(data)})});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 const iniciar=async()=>{processo=spawn(process.execPath,[path.join(__dirname,'../server.js')],{env,stdio:'ignore'});let ok=false;for(let i=0;i<100;i++){try{await api('/api/me');ok=true;break;}catch{await new Promise(r=>setTimeout(r,25));}}assert.ok(ok,'servidor iniciou');};
 const parar=async()=>{if(processo){processo.kill();await new Promise(r=>processo.once('exit',r));processo=null;}};
 const extrairToken=raw=>{let texto=raw.replace(/=\r\n/g,'').replace(/=([A-Fa-f0-9]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));const match=texto.match(/#redefinir-senha=([a-f0-9]{64})/);assert.ok(match,'mensagem contém link');return match[1];};
 try{
  await iniciar();const user=await api('/api/signup',{nome:'Pessoa Teste',email:'pessoa@example.test',senha:'Antiga12345'});const uid=user.data.usuario.id;
  for(let i=1;i<=4;i++){const r=await api('/api/login',{email:'pessoa@example.test',senha:'errada'});assert.equal(r.status,401);assert.equal(r.data.oferecerRedefinicao,i===4);}
  const login=await api('/api/login',{email:'pessoa@example.test',senha:'Antiga12345',manterConectado:true});assert.equal(login.status,200);
  assert.equal((await api('/api/login',{email:'pessoa@example.test',senha:'errada'})).data.oferecerRedefinicao,false);
  const primeiro=await api('/api/solicitar-redefinicao',{email:'pessoa@example.test'});assert.equal(primeiro.status,200);assert.equal(mensagens.length,1);const token1=extrairToken(mensagens[0]);assert.equal(JSON.stringify(primeiro.data).includes(token1),false);
  const desconhecido=await api('/api/solicitar-redefinicao',{email:'nao-existe@example.test'});assert.deepEqual(desconhecido.data,primeiro.data);assert.equal(mensagens.length,1);
  assert.equal((await api('/api/solicitar-redefinicao',{email:'pessoa@example.test'})).status,200);const token=extrairToken(mensagens[1]);assert.notEqual(token,token1);
  assert.equal((await api('/api/redefinir-senha',{token:token1,novaSenha:'Nova123456'})).status,400);
  assert.equal((await api('/api/redefinir-senha',{token,novaSenha:'curta'})).status,400);
  assert.equal(fs.readFileSync(path.join(dir,'dados/contas.json'),'utf8').includes(token),false);
  const resultados=await Promise.all([api('/api/redefinir-senha',{token,novaSenha:'Nova123456'}),api('/api/redefinir-senha',{token,novaSenha:'Nova123456'})]);assert.deepEqual(resultados.map(r=>r.status).sort(),[200,400]);
  assert.equal((await api('/api/me',undefined,login.cookie)).data.usuario,null);assert.equal((await api('/api/me',undefined,user.cookie)).data.usuario,null);
  assert.equal((await api('/api/redefinir-senha',{token,novaSenha:'Outra123456'})).status,400);
  assert.equal((await api('/api/login',{email:'pessoa@example.test',senha:'Antiga12345'})).status,401);
  assert.equal((await api('/api/login',{email:'pessoa@example.test',senha:'Nova123456'})).status,200);
  await parar();await iniciar();assert.equal((await api('/api/me',undefined,login.cookie)).data.usuario,null);
  await api('/api/solicitar-redefinicao',{email:'pessoa@example.test'});const expirado=extrairToken(mensagens.at(-1));await parar();
  const arquivo=path.join(dir,'dados/contas.json'),banco=JSON.parse(fs.readFileSync(arquivo));banco.recuperacoesSenha[uid].expira=Date.now()-1000;fs.writeFileSync(arquivo,JSON.stringify(banco));await iniciar();
  assert.equal((await api('/api/redefinir-senha',{token:expirado,novaSenha:'Outra123456'})).status,400);
  rejeitar=true;assert.equal((await api('/api/solicitar-redefinicao',{email:'pessoa@example.test'})).status,503);
  for(let i=0;i<2;i++)await api('/api/solicitar-redefinicao',{email:'pessoa@example.test'});
  assert.equal((await api('/api/solicitar-redefinicao',{email:'pessoa@example.test'})).status,429);
 }finally{await parar();await new Promise(r=>smtp.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
