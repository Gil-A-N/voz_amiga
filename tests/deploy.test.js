'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const http=require('node:http');
const {test}=require('node:test');

test('Railway: aceita domínio HTTPS, protege cookie e rejeita origem externa',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'voz-railway-'));
 const porta=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dominio='voz-amiga.up.railway.app';
 const dominioCustom='app.example.test';
 const processo=spawn(process.execPath,[path.join(__dirname,'../server.js')],{env:{...process.env,PORT:String(porta),RAILWAY_PROJECT_ID:'projeto-teste',RAILWAY_PUBLIC_DOMAIN:dominio,VOZ_AMIGA_PUBLIC_URL:`https://${dominioCustom}`,VOZ_AMIGA_DATA_DIR:path.join(dir,'dados')},stdio:'ignore'});
 const requisitar=(host,origin,rota='/',dados=null)=>new Promise((resolve,reject)=>{
  const corpo=dados===null?null:JSON.stringify(dados);
  const req=http.request({hostname:'127.0.0.1',port:porta,path:rota,method:corpo===null?'GET':'POST',headers:{Host:host,...(origin?{Origin:origin}:{}),...(corpo===null?{}:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(corpo)})}},res=>{
   let texto='';res.setEncoding('utf8');res.on('data',parte=>texto+=parte);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:texto}));
  });
  req.on('error',reject);if(corpo!==null)req.write(corpo);req.end();
 });
 try{
  let pronto=false;
  for(let i=0;i<100;i++){
   try{const r=await requisitar(dominioCustom,null);if(r.status===200){pronto=true;break;}}catch{}
   await new Promise(r=>setTimeout(r,25));
  }
  assert.ok(pronto,'servidor iniciou e aceitou o domínio configurado');
  assert.equal((await requisitar(dominio,null)).status,200,'domínio Railway também é aceito');
  assert.equal((await requisitar('dominio-invalido.example.test',null)).status,403);
  const cadastro=await requisitar(dominioCustom,`https://${dominioCustom}`,'/api/signup',{nome:'Pessoa Teste',email:'pessoa@example.test',senha:'Teste12345'});
  assert.equal(cadastro.status,201);
  assert.match(cadastro.headers['set-cookie'][0],/;\s*Secure(?:;|$)/);
  const origemInvalida=await requisitar(dominioCustom,'https://origem-invalida.example.test','/api/signup',{nome:'Pessoa Teste',email:'outra@example.test',senha:'Teste12345'});
  assert.equal(origemInvalida.status,403);
 }finally{
  if(processo.exitCode===null)await new Promise(resolve=>{processo.once('exit',resolve);processo.kill();});
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
