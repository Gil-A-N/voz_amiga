'use strict';
// Servidor local do Voz Amiga. Usa apenas módulos integrados ao Node.js.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const raiz = __dirname;
const pastaDados = process.env.VOZ_AMIGA_DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(raiz, 'dados');
const arquivo = path.join(pastaDados, 'contas.json');
const arquivoSessoes = path.join(pastaDados, 'sessoes.json');
const hospedado = Boolean(process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_PUBLIC_DOMAIN);
const host = hospedado ? '0.0.0.0' : '127.0.0.1';
const porta = Number(process.env.PORT || process.env.VOZ_AMIGA_PORT || 3000);
if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Error('Porta inválida');
const dominioRailway = process.env.RAILWAY_PUBLIC_DOMAIN;
const enderecoPublico = process.env.VOZ_AMIGA_PUBLIC_URL || (dominioRailway ? `https://${dominioRailway}` : `http://127.0.0.1:${porta}`);
const urlPublica = new URL(enderecoPublico);
if (!['http:', 'https:'].includes(urlPublica.protocol) || urlPublica.username || urlPublica.password || urlPublica.pathname !== '/' || urlPublica.search || urlPublica.hash) {
  throw new Error('VOZ_AMIGA_PUBLIC_URL deve ser uma origem HTTP(S), sem caminho ou credenciais');
}
if (hospedado && urlPublica.protocol !== 'https:') throw new Error('VOZ_AMIGA_PUBLIC_URL deve usar HTTPS na hospedagem');
const hostsPermitidos = new Set([urlPublica.host.toLowerCase()]);
if (dominioRailway) hostsPermitidos.add(dominioRailway.toLowerCase());
if (!hospedado) {
  hostsPermitidos.add(`127.0.0.1:${porta}`);
  hostsPermitidos.add(`localhost:${porta}`);
}
fs.mkdirSync(pastaDados, { recursive: true, mode: 0o700 });
if (!fs.existsSync(arquivo)) fs.writeFileSync(arquivo, JSON.stringify({ usuarios: [] }), { mode: 0o600, flag: 'wx' });
const banco = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
if (!Array.isArray(banco.usuarios)) throw new Error('Arquivo de contas inválido');
// Apenas sessões escolhidas em “Manter conectado” são gravadas no disco.
const sessoesSalvas = fs.existsSync(arquivoSessoes) ? JSON.parse(fs.readFileSync(arquivoSessoes, 'utf8')) : {};
if (!sessoesSalvas || typeof sessoesSalvas !== 'object' || Array.isArray(sessoesSalvas)) throw new Error('Arquivo de sessões inválido');
const sessoes = new Map(Object.entries(sessoesSalvas).filter(([chave, valor]) =>
  /^[a-f0-9]{64}$/.test(chave) && valor && Number.isFinite(valor.expira) && valor.expira > Date.now() && banco.usuarios.some(u => u.id === valor.id && (u.versaoSessao||0)===(valor.versao||0))
));
const tentativas = new Map();
if(!banco.fichasSaude || typeof banco.fichasSaude!=='object' || Array.isArray(banco.fichasSaude))banco.fichasSaude={};
if (!banco.apoio) banco.apoio = {configs:{},rotinas:{},pedidos:[]};
banco.apoio.compromissos ||= {};
if (!banco.estados || typeof banco.estados !== 'object') banco.estados = {};
if (!Array.isArray(banco.mimos)) banco.mimos = [];
if (!Array.isArray(banco.alertasEmergencia)) banco.alertasEmergencia = [];
const formatarNome = valor => String(valor || '').trim().split(/\s+/u).map((parte, i) => {
  const minuscula = parte.toLocaleLowerCase('pt-BR');
  if (i && /^(da|das|de|do|dos|e)$/u.test(minuscula)) return minuscula;
  return minuscula.replace(/(^|[-'’])(\p{L})/gu, (_, prefixo, letra) => prefixo + letra.toLocaleUpperCase('pt-BR'));
}).join(' ');
const revisarNome = pessoa => { if (typeof pessoa?.nome === 'string') pessoa.nome = formatarNome(pessoa.nome); };
for (const pessoa of banco.usuarios) {
  revisarNome(pessoa);
  if (pessoa.apelido) pessoa.apelido = formatarNome(pessoa.apelido);
}
for (const registro of [...banco.mimos, ...banco.alertasEmergencia, ...(banco.apoio.pedidos || [])]) {
  revisarNome(registro);
  for (const item of registro.respostas || []) revisarNome(item);
}
let gravacao = Promise.resolve();
let gravacaoSessoes = Promise.resolve();
const gravarSessoes = () => {
  gravacaoSessoes = gravacaoSessoes.catch(() => {}).then(async () => {
    const persistentes = Object.fromEntries([...sessoes].filter(([, item]) => item.manter && item.expira > Date.now()));
    const temporario = `${arquivoSessoes}.${process.pid}.tmp`;
    await fs.promises.writeFile(temporario, JSON.stringify(persistentes, null, 2), { mode: 0o600 });
    await fs.promises.rename(temporario, arquivoSessoes);
  });
  return gravacaoSessoes;
};
const gravar = () => {
  gravacao = gravacao.catch(() => {}).then(async () => {
    const temporario = `${arquivo}.${process.pid}.tmp`;
    await fs.promises.writeFile(temporario, JSON.stringify(banco, null, 2), { mode: 0o600 });
    await fs.promises.rename(temporario, arquivo);
  });
  return gravacao;
};
const vinculos = u => Array.isArray(u?.vinculos) ? u.vinculos : u?.vinculadoA ? [{id:u.vinculadoA,vinculo:u.vinculo}] : [];
const temVinculo = (u,id) => vinculos(u).some(v=>v.id===id);
const parentesco = (u,id) => vinculos(u).find(v=>v.id===id)?.vinculo || u.vinculo;
const acompanhados = u => vinculos(u).map(v=>{const p=banco.usuarios.find(p=>p.id===v.id && p.papel==='usuario');return p ? {id:p.id,nome:p.nome,vinculo:v.vinculo} : null;}).filter(Boolean);
const publico = ({ senha, codigoConvite, vinculadoA, vinculos: privados, ...usuario }) => usuario;
const resposta = (res, status, dados, cookie) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options': 'nosniff', ...(cookie ? { 'Set-Cookie': cookie } : {})
  });
  res.end(JSON.stringify(dados));
};
const cookieSessao = (token, idade) => `voz_amiga_sessao=${token}; HttpOnly; SameSite=Strict; Path=/${urlPublica.protocol === 'https:' ? '; Secure' : ''}${idade === null ? '' : `; Max-Age=${idade}`}`;
const chaveSessao = token => crypto.createHash('sha256').update(token).digest('hex');
const sessao = req => {
  const token = (req.headers.cookie || '').match(/(?:^|;\s*)voz_amiga_sessao=([a-f0-9]{64})(?:;|$)/)?.[1];
  const chave = token && chaveSessao(token);
  const item = chave && sessoes.get(chave);
  if (!item) return null;
  const pessoa=banco.usuarios.find(u=>u.id===item.id);
  if(!pessoa || (pessoa.versaoSessao||0)!==(item.versao||0)){sessoes.delete(chave);return null;}
  if (item.expira <= Date.now()) { sessoes.delete(chave); if (item.manter) gravarSessoes().catch(console.error); return null; }
  return { chave, usuario: banco.usuarios.find(u => u.id === item.id), manter: item.manter };
};
const criarSessao = async (res, usuario, status = 200, manter = false) => {
  const token = crypto.randomBytes(32).toString('hex');
  const chave = chaveSessao(token);
  sessoes.set(chave, { id: usuario.id, versao:usuario.versaoSessao||0, expira: Date.now() + (manter ? 30 : 1) * 86400000, manter });
  if (manter) {
    try { await gravarSessoes(); } catch (erro) { sessoes.delete(chave); throw erro; }
  }
  resposta(res, status, { usuario: publico(usuario) }, cookieSessao(token, manter ? 30 * 86400 : null));
};
const corpoJson = async req => {
  let texto = '';
  for await (const pedaco of req) {
    texto += pedaco;
    if (Buffer.byteLength(texto) > (req.url.startsWith('/api/fotos/') ? 8 * 1024 * 1024 : 2 * 1024 * 1024)) throw Object.assign(new Error('Dados muito grandes'), {status:413});
  }
  return JSON.parse(texto);
};
const texto = (x, limite) => typeof x === 'string' ? x.trim().slice(0, limite) : '';
const chaveRecompensa = (pessoaId, id) => JSON.stringify([pessoaId,id]);
const versaoRecompensa = r => crypto.createHash('sha256').update(JSON.stringify([
  r.nome,r.data,r.pontos,r.punicao||'',r.responsavel?.id
])).digest('hex');
const compromissoRecompensa = (pessoaId,r) => {
  const salvo = banco.apoio.compromissos[chaveRecompensa(pessoaId,r.id)];
  return salvo?.versao === versaoRecompensa(r) ? salvo.confirmadoEm : null;
};
const permitido = (req, res) => {
  if (req.headers.origin !== `${urlPublica.protocol}//${req.headers.host}`) {
    resposta(res, 403, { erro: 'Origem não autorizada' }); return false;
  }
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    resposta(res, 415, { erro: 'Envie JSON' }); return false;
  }
  return true;
};
const limitarTentativas = email => {
  const agora = Date.now();
  const anterior = tentativas.get(email) || [];
  const atuais = anterior.filter(t => agora - t < 60000);
  atuais.push(agora); tentativas.set(email, atuais);
  return atuais.length <= 8;
};
const recuperacao=require('./recuperacao-senha')({banco,gravar,gravarSessoes,sessoes,scrypt,enderecoPublico:urlPublica.origin,resposta});
const tipos = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };
const servidor = http.createServer(async (req, res) => {
  try {
    const hostRequisicao = String(req.headers.host || '').toLowerCase();
    if (!hostsPermitidos.has(hostRequisicao)) return resposta(res, 403, { erro: 'Endereço não autorizado' });
    const protocolo = urlPublica.protocol.slice(0, -1);
    const url = new URL(req.url, `${protocolo}://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      if(url.pathname==='/api/saude') {
        const atual=sessao(req)?.usuario;
        if(!atual)return resposta(res,401,{erro:'Entre na sua conta.'});
        if(req.method==='GET') {
          const id=atual.papel==='usuario'?atual.id:url.searchParams.get('pessoa');
          if(atual.papel!=='usuario' && (!id || !temVinculo(atual,id)))return resposta(res,403,{erro:'Pessoa não vinculada à sua conta.'});
          const pessoa=banco.usuarios.find(u=>u.id===id && u.papel==='usuario');
          if(!pessoa)return resposta(res,404,{erro:'Pessoa não encontrada.'});
          const ficha=banco.fichasSaude[id]||null;
          if(atual.papel!=='usuario' && !ficha?.compartilhar)return resposta(res,403,{erro:'A pessoa ainda não autorizou o compartilhamento da ficha de saúde.'});
          return resposta(res,200,{pessoa:{id:pessoa.id,nome:pessoa.nome,idade:pessoa.idade??null},ficha});
        }
        if(req.method!=='POST')return resposta(res,405,{erro:'Método inválido.'});
        if(!permitido(req,res))return;
        if(atual.papel!=='usuario')return resposta(res,403,{erro:'Somente a pessoa pode preencher a própria ficha de saúde.'});
        const d=await corpoJson(req);
        if(!d || typeof d!=='object' || Array.isArray(d))return resposta(res,400,{erro:'Ficha inválida.'});
        const erro=m=>Object.assign(new Error(m),{status:400});
        const campo=(v,max)=>{if(typeof v!=='string' || v.length>max)throw erro('Confira os campos de texto e seus limites.');return v.trim();};
        const opcao=v=>{if(!['naoInformado','sim','nao'].includes(v))throw erro('Responda Sim, Não ou Não informado.');return v;};
        const idade=d.idade===''||d.idade===null?null:d.idade;
        if(idade!==null && (!Number.isInteger(idade)||idade<1||idade>120))throw erro('Informe uma idade entre 1 e 120 anos ou deixe em branco.');
        if(!['naoInformado','A+','A-','B+','B-','AB+','AB-','O+','O-'].includes(d.tipoSanguineo))throw erro('Tipo sanguíneo inválido.');
        if(typeof d.compartilhar!=='boolean')throw erro('Confira a permissão de compartilhamento.');
        const medicamentos=grupo=>{
          if(!grupo || typeof grupo!=='object')throw erro('Confira a resposta sobre medicamentos.');
          const resposta=opcao(grupo.resposta);
          if(resposta!=='sim')return {resposta,itens:[]};
          if(!Array.isArray(grupo.itens)||grupo.itens.length<1||grupo.itens.length>20)throw erro('Informe de 1 a 20 medicamentos em cada lista.');
          const itens=grupo.itens.map(m=>{if(!m||typeof m!=='object')throw erro('Medicamento inválido.');const nome=campo(m.nome,100),dosagem=campo(m.dosagem,100),uso=campo(m.uso,100);if(!nome||!dosagem)throw erro('Informe nome e dosagem de cada medicamento.');return {nome,dosagem,uso};});
          return {resposta,itens};
        };
        const condicoesEstado=opcao(d.condicoesEstado),marcapasso=opcao(d.marcapasso);
        const tipos=['Diabetes','Hipertensão (pressão alta)','Doença cardíaca','Asma ou doença respiratória','Doença renal'];
        if(!Array.isArray(d.condicoes)||d.condicoes.some(c=>!tipos.includes(c)))throw erro('Condição de saúde inválida.');
        const outrasCondicoes=condicoesEstado==='sim'?campo(d.outrasCondicoes,1000):'';
        const condicoes=condicoesEstado==='sim'?[...new Set(d.condicoes)]:[];
        if(condicoesEstado==='sim' && !condicoes.length && !outrasCondicoes)throw erro('Marque uma condição ou descreva em Outras condições.');
        const continuos=medicamentos(d.continuos),atuais=medicamentos(d.atuais);
        const anterior=banco.fichasSaude[atual.id];
        if(!Number.isInteger(d.revisao)||d.revisao!==(anterior?.revisao||0))return resposta(res,409,{erro:'A ficha mudou em outra aba ou navegador. Feche e abra a ficha novamente antes de salvar.'});
        const ficha={revisao:(anterior?.revisao||0)+1,tipoSanguineo:d.tipoSanguineo,marcapasso,condicoesEstado,condicoes,outrasCondicoes,continuos,atuais,alergias:campo(d.alergias,1000),observacoes:campo(d.observacoes,1000),compartilhar:d.compartilhar,atualizadoEm:Date.now()};
        const idadeAnterior=atual.idade;banco.fichasSaude[atual.id]=ficha;atual.idade=idade;
        try{await gravar();}catch(e){if(banco.fichasSaude[atual.id]===ficha){if(anterior)banco.fichasSaude[atual.id]=anterior;else delete banco.fichasSaude[atual.id];atual.idade=idadeAnterior;}throw e;}
        return resposta(res,200,{pessoa:{id:atual.id,nome:atual.nome,idade},ficha});
      }
      if (url.pathname === '/api/estado') {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res,401,{erro:'Entre na sua conta.'});
        const salvo = banco.estados[atual.id] || {revisao:0,estado:null};
        if (req.method === 'GET') return resposta(res,200,salvo);
        if (req.method !== 'POST') return resposta(res,405,{erro:'Método inválido.'});
        if (!permitido(req,res)) return;
        const d = await corpoJson(req);
        if (!d || !Number.isInteger(d.revisao) || !d.estado || d.estado.versao !== 2 ||
          !Array.isArray(d.estado.missoes) || !Array.isArray(d.estado.recompensas) ||
          !d.estado.historico || typeof d.estado.historico !== 'object' || Array.isArray(d.estado.historico) ||
          d.estado.missoes.length > 2000 || d.estado.recompensas.length > 1000)
          return resposta(res,400,{erro:'Estado da rotina inválido.'});
        // A comparação e a reserva da revisão ocorrem sem await entre elas.
        if (d.revisao !== salvo.revisao) return resposta(res,409,{erro:'Rotina alterada em outra sessão.',...salvo});
        const proximo = {revisao:salvo.revisao+1,estado:{versao:2,missoes:d.estado.missoes,recompensas:d.estado.recompensas,historico:d.estado.historico}};
        banco.estados[atual.id] = proximo;
        try { await gravar(); } catch(e) { if(banco.estados[atual.id]===proximo)banco.estados[atual.id]=salvo;throw e; }
        return resposta(res,200,{revisao:proximo.revisao});
      }
      if (url.pathname === '/api/fotos/item') {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res,401,{erro:'Entre na sua conta.'});
        if (req.method !== 'POST') return resposta(res,405,{erro:'Método inválido.'});
        if (!permitido(req,res)) return;
        const d = await corpoJson(req);
        if (!d || typeof d.chave !== 'string' || !d.chave.startsWith(atual.id+':') || d.chave.length>300)
          return resposta(res,403,{erro:'Foto não pertence a esta conta.'});
        const pasta = path.join(pastaDados,'fotos',atual.id);
        const nome = crypto.createHash('sha256').update(d.chave).digest('hex')+'.json';
        const destino = path.join(pasta,nome);
        if(d.modo==='get') {
          try {return resposta(res,200,JSON.parse(await fs.promises.readFile(destino,'utf8')));}
          catch(e){if(e.code==='ENOENT')return resposta(res,404,{erro:'Foto não encontrada.'});throw e;}
        }
        if(d.modo==='delete') {await fs.promises.rm(destino,{force:true});return resposta(res,200,{ok:true});}
        if(d.modo!=='put' || !['image/jpeg','image/png','image/webp'].includes(d.tipo) || typeof d.base64!=='string' ||
          d.base64.length>6990508 || !/^[A-Za-z0-9+/]*={0,2}$/.test(d.base64))return resposta(res,400,{erro:'Foto inválida.'});
        const bytes=Buffer.from(d.base64,'base64');
        const real=bytes.subarray(0,3).equals(Buffer.from([255,216,255]))?'image/jpeg':bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?'image/webp':null;
        if(bytes.length>5*1024*1024 || real!==d.tipo)return resposta(res,400,{erro:'Formato ou tamanho de foto inválido.'});
        await fs.promises.mkdir(pasta,{recursive:true,mode:0o700});
        const temp=destino+'.'+crypto.randomUUID()+'.tmp';
        await fs.promises.writeFile(temp,JSON.stringify({tipo:d.tipo,base64:d.base64}),{mode:0o600});
        await fs.promises.rename(temp,destino);
        return resposta(res,200,{ok:true});
      }
      if (req.method === 'GET' && url.pathname === '/api/me') {
        const atual = sessao(req);
        return resposta(res, 200, { usuario: atual?.usuario ? publico(atual.usuario) : null });
      }
      if (req.method === 'GET' && url.pathname === '/api/apoio') {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res, 401, {erro:'Entre na sua conta para ver a Rede de Apoio.'});
        const lista = atual.papel==='familiar' ? acompanhados(atual) : [];
        const selecionada = url.searchParams.get('pessoa') || lista[0]?.id;
        if(atual.papel==='familiar' && selecionada && !temVinculo(atual,selecionada))return resposta(res,403,{erro:'Pessoa não vinculada à sua conta.'});
        const pessoa = atual.papel === 'usuario' ? atual : banco.usuarios.find(u => u.id === selecionada && u.papel === 'usuario');
        if (!pessoa) return resposta(res,200,{papel:atual.papel,acompanhados:lista,pessoas:[],pedidos:[],compartilhados:{}});
        const config = banco.apoio.configs[pessoa.id] || {principal:'',contatos:{}};
        const membros = banco.usuarios.filter(u => u.papel === 'familiar' && temVinculo(u,pessoa.id));
        const pessoas = atual.papel === 'usuario' ? membros.map(u => ({id:u.id,nome:u.nome,vinculo:parentesco(u,pessoa.id),...(config.contatos[u.id] || {}),principal:config.principal===u.id})) : [{id:pessoa.id,nome:pessoa.nome,vinculo:'Pessoa acompanhada',telefone:pessoa.telefoneApoio||''}];
        const podeVer = pedido => pedido.usuarioId === pessoa.id && (atual.papel === 'usuario' || (temVinculo(atual,pedido.usuarioId) && pedido.destinatarios.includes(atual.id)));
        const pedidos = [...banco.apoio.pedidos,...banco.alertasEmergencia.map(a => ({...a,tipo:'Emergência',mensagem:'Pedido de ajuda urgente'}))].filter(podeVer).slice(-100).map(({destinatarios,usuarioId,...pedido}) => pedido);
        const permissoes = atual.papel === 'usuario' ? {} : config.contatos[atual.id]?.permissoes || {};
        const rotina = banco.apoio.rotinas[pessoa.id] || {};
        const compartilhados = {};
        for (const campo of ['missoes','exames']) if (permissoes[campo]) compartilhados[campo] = rotina[campo] || [];
        const salvas = banco.estados[pessoa.id]?.estado?.recompensas;
        const recompensas = (salvas || []).filter(r => r && typeof r.nome === 'string').map(r => {
          const responsavel = membros.find(u => u.id === r.responsavel?.id);
          const podeConfirmar = permissoes.recompensas === true && responsavel?.id === atual.id && Boolean(texto(r.id,100));
          return {
            id: texto(r.id,100), nome: texto(r.nome,100), data: texto(r.data,10),
            responsavelId: responsavel?.id || '', responsavel: responsavel?.nome || '',
            pontos: Number.isFinite(r.pontos) ? r.pontos : null, punicao: texto(r.punicao,200),
            confirmadoEm: responsavel && config.contatos[responsavel.id]?.permissoes?.recompensas
              ? compromissoRecompensa(pessoa.id,r) : null,
            ...(podeConfirmar ? {versao:versaoRecompensa(r)} : {})
          };
        });
        if (permissoes.recompensas) compartilhados.recompensas = Array.isArray(salvas) ? recompensas : rotina.recompensas || [];
        if (Object.keys(compartilhados).length) compartilhados.atualizadoEm = rotina.atualizadoEm || null;
        return resposta(res,200,{papel:atual.papel,acompanhados:lista,telefone:atual.papel==='usuario'?atual.telefoneApoio||'':'',pessoas,pedidos,compartilhados,...(atual.papel==='usuario' ? {recompensas} : {}),temCompartilhamento:atual.papel==='usuario' && membros.some(u => Object.values(config.contatos[u.id]?.permissoes || {}).some(Boolean))});
      }
      if (req.method === 'GET' && url.pathname === '/api/mimos') {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res,401,{erro:'Entre na sua conta.'});
        const mimos = banco.mimos.filter(m => atual.papel === 'usuario' ? m.usuarioId === atual.id : m.familiarId === atual.id && temVinculo(atual,m.usuarioId));
        return resposta(res,200,{mimos:mimos.map(({usuarioId,familiarId,chave,...m})=>m)});
      }
      if (req.method === 'GET' && url.pathname === '/api/emergencia') {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res, 401, { erro: 'Entre na sua conta.' });
        const alertas = banco.alertasEmergencia.filter(a => a.criadoEm > Date.now() - 86400000 && a.destinatarios.includes(atual.id) && atual.papel === 'familiar' && temVinculo(atual,a.usuarioId))
          .map(({ destinatarios, usuarioId, ...a }) => a);
        return resposta(res, 200, { alertas });
      }
      if (req.method === 'GET' && url.pathname === '/api/familia') {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res, 401, { erro: 'Entre na sua conta para ver a família.' });
        if (atual.papel === 'familiar') {
          const pessoas=acompanhados(atual);
          return resposta(res,200,{papel:'familiar',pessoas,pessoa:pessoas[0]||null,vinculo:pessoas[0]?.vinculo||atual.vinculo});
        }
        const familiares = banco.usuarios.filter(u => u.papel === 'familiar' && temVinculo(u,atual.id))
          .map(u => ({ id: u.id, nome: u.nome, vinculo: parentesco(u,atual.id) }));
        return resposta(res, 200, { papel: 'usuario', codigo: atual.codigoConvite || null, familiares });
      }
      if (req.method !== 'POST') return resposta(res, 405, { erro: 'Método inválido para esta rota.' });
      if (!permitido(req, res)) return;
      const dados = await corpoJson(req);
      if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return resposta(res, 400, { erro: 'Envie um objeto JSON válido.' });
      if(await recuperacao.tratar(url.pathname,dados,res))return;
      if (url.pathname === '/api/mimos') {
        const atual = sessao(req)?.usuario;
        const destino=dados.pessoaId || (vinculos(atual).length===1 ? vinculos(atual)[0].id : null);
        const pessoa = atual && temVinculo(atual,destino) && banco.usuarios.find(u => u.id === destino && u.papel === 'usuario');
        if (!atual || atual.papel !== 'familiar' || !pessoa) return resposta(res,403,{erro:'Vincule sua conta de familiar ou cuidador à pessoa acompanhada primeiro.'});
        if (!Number.isInteger(dados.pontos) || dados.pontos < 1 || dados.pontos > 1000) return resposta(res,400,{erro:'Escolha de 1 a 1.000 pontos inteiros.'});
        if (typeof dados.chave !== 'string' || !/^[a-f0-9-]{36}$/i.test(dados.chave)) return resposta(res,400,{erro:'Identificação do mimo inválida.'});
        const anterior = banco.mimos.find(m => m.familiarId === atual.id && m.chave === dados.chave);
        if (anterior) return resposta(res,200,{ok:true,pontos:anterior.pontos});
        const mimo = {id:crypto.randomUUID(),chave:dados.chave,usuarioId:pessoa.id,familiarId:atual.id,nome:atual.nome,pontos:dados.pontos,mensagem:texto(dados.mensagem,200),criadoEm:Date.now()};
        banco.mimos.push(mimo);
        try {await gravar();} catch(e) {banco.mimos=banco.mimos.filter(m=>m.id!==mimo.id);throw e;}
        return resposta(res,201,{ok:true,pontos:mimo.pontos});
      }
      if (url.pathname.startsWith('/api/apoio/')) {
        const atual = sessao(req)?.usuario;
        if (!atual) return resposta(res,401,{erro:'Entre na sua conta.'});
        const membros = banco.usuarios.filter(u => u.papel === 'familiar' && temVinculo(u,atual.id));
        if (url.pathname === '/api/apoio/confirmar-recompensa') {
          const pessoaId = dados.pessoaId;
          if (atual.papel !== 'familiar' || typeof pessoaId !== 'string' || !temVinculo(atual,pessoaId) ||
              banco.apoio.configs[pessoaId]?.contatos[atual.id]?.permissoes?.recompensas !== true)
            return resposta(res,403,{erro:'Você não tem permissão para confirmar esta recompensa.'});
          const r = typeof dados.id === 'string' && dados.id && banco.estados[pessoaId]?.estado?.recompensas
            ?.find(r => r?.id === dados.id && r.responsavel?.id === atual.id);
          if (!r) return resposta(res,403,{erro:'Apenas o responsável pode confirmar esta recompensa.'});
          const versao = versaoRecompensa(r);
          if (dados.versao !== versao) return resposta(res,409,{erro:'A recompensa mudou. Atualize a tela e confira o novo combinado.'});
          const chave = chaveRecompensa(pessoaId,r.id), anterior = banco.apoio.compromissos[chave];
          if (anterior?.versao === versao) return resposta(res,200,{confirmadoEm:anterior.confirmadoEm});
          const registro = {versao,confirmadoEm:Date.now()};
          banco.apoio.compromissos[chave] = registro;
          try {await gravar();} catch(e) {
            if (banco.apoio.compromissos[chave] === registro) {
              if (anterior) banco.apoio.compromissos[chave] = anterior;
              else delete banco.apoio.compromissos[chave];
            }
            throw e;
          }
          return resposta(res,200,{confirmadoEm:registro.confirmadoEm});
        }
        if (url.pathname === '/api/apoio/responder') {
          const pedido = [...banco.apoio.pedidos,...banco.alertasEmergencia].find(a => a.id === dados.id);
          if (!pedido || atual.papel !== 'familiar' || !temVinculo(atual,pedido.usuarioId) || !pedido.destinatarios.includes(atual.id)) return resposta(res,403,{erro:'Você não está vinculado a este pedido.'});
          const anteriores = pedido.respostas || [];
          if (anteriores.some(r => r.id === atual.id)) return resposta(res,200,{ok:true});
          pedido.respostas = [...anteriores,{id:atual.id,nome:atual.nome,criadoEm:Date.now()}];
          try {await gravar();} catch(e) {pedido.respostas=anteriores;throw e;}
          return resposta(res,200,{ok:true});
        }
        if (atual.papel !== 'usuario') return resposta(res,403,{erro:'Esta ação pertence à conta de usuário.'});
        if (url.pathname === '/api/apoio/perfil') {
          let telefone=texto(dados.telefone,25).replace(/\D/g,'');
          if(telefone.length===10 || telefone.length===11)telefone='55'+telefone;
          if(telefone && !/^55[1-9]\d{9,10}$/.test(telefone))return resposta(res,400,{erro:'Informe um telefone brasileiro com DDD.'});
          const anterior=atual.telefoneApoio;atual.telefoneApoio=telefone;
          try{await gravar();}catch(e){atual.telefoneApoio=anterior;throw e;}
          return resposta(res,200,{ok:true});
        }
        if (url.pathname === '/api/apoio/configurar') {
          const familiar = membros.find(u => u.id === dados.id);
          if (!familiar) return resposta(res,403,{erro:'Familiar ou cuidador não vinculado.'});
          let telefone = texto(dados.telefone,25).replace(/\D/g,'');
          if (telefone.length === 10 || telefone.length === 11) telefone='55'+telefone;
          if (telefone && !/^55[1-9]\d{9,10}$/.test(telefone)) return resposta(res,400,{erro:'Informe um telefone brasileiro com DDD ou deixe vazio.'});
          const anterior = banco.apoio.configs[atual.id];
          const config = anterior || {principal:'',contatos:{}};
          banco.apoio.configs[atual.id] = {...config,principal:dados.principal ? familiar.id : config.principal === familiar.id ? '' : config.principal,contatos:{...config.contatos,[familiar.id]:{telefone,permissoes:{missoes:dados.permissoes?.missoes===true,exames:dados.permissoes?.exames===true,recompensas:dados.permissoes?.recompensas===true}}}};
          try {await gravar();} catch(e) {if(anterior)banco.apoio.configs[atual.id]=anterior;else delete banco.apoio.configs[atual.id];throw e;}
          return resposta(res,200,{ok:true});
        }
        if (url.pathname === '/api/apoio/pedir') {
          if (!membros.length) return resposta(res,400,{erro:'Vincule alguém em Minha Família primeiro.'});
          const tipos = ['Companhia','Transporte para exame','Compras','Ajuda com o aplicativo','Outro'];
          if (!tipos.includes(dados.tipo)) return resposta(res,400,{erro:'Escolha o tipo de ajuda.'});
          const destinatarios = dados.destinatario ? membros.filter(u=>u.id===dados.destinatario).map(u=>u.id) : membros.map(u=>u.id);
          if (!destinatarios.length) return resposta(res,403,{erro:'Destinatário não vinculado.'});
          if (banco.apoio.pedidos.some(a=>a.usuarioId===atual.id && a.criadoEm>Date.now()-10000)) return resposta(res,429,{erro:'Aguarde alguns segundos antes de enviar outro pedido.'});
          const pedido={id:crypto.randomUUID(),usuarioId:atual.id,nome:atual.nome,tipo:dados.tipo,mensagem:texto(dados.mensagem,300),criadoEm:Date.now(),destinatarios,respostas:[]};
          banco.apoio.pedidos=banco.apoio.pedidos.slice(-499);banco.apoio.pedidos.push(pedido);
          try {await gravar();} catch(e) {banco.apoio.pedidos=banco.apoio.pedidos.filter(a=>a.id!==pedido.id);throw e;}
          return resposta(res,201,{ok:true});
        }
        if (url.pathname === '/api/apoio/rotina') {
          const config=banco.apoio.configs[atual.id];
          if (!membros.some(u=>Object.values(config?.contatos[u.id]?.permissoes||{}).some(Boolean))) return resposta(res,403,{erro:'Nenhum compartilhamento autorizado.'});
          const limpar = campo => (Array.isArray(dados[campo])?dados[campo]:[]).slice(0,100).map(a=>({nome:texto(a.nome,100),hora:texto(a.hora,5),detalhe:texto(a.detalhe,150),concluida:a.concluida===true,responsavelId:texto(a.responsavelId,100),responsavel:texto(a.responsavel,100),data:texto(a.data,10)}));
          const anterior=banco.apoio.rotinas[atual.id];
          banco.apoio.rotinas[atual.id]={missoes:limpar('missoes'),exames:limpar('exames'),recompensas:limpar('recompensas'),atualizadoEm:Date.now()};
          try {await gravar();} catch(e) {banco.apoio.rotinas[atual.id]=anterior;throw e;}
          return resposta(res,200,{ok:true});
        }
        return resposta(res,404,{erro:'Ação não encontrada.'});
      }
      if (url.pathname === '/api/emergencia') {
        const atual = sessao(req)?.usuario;
        if (!atual || atual.papel !== 'usuario') return resposta(res, 403, { erro: 'Entre em uma conta de usuário para avisar seus vinculados.' });
        const destinatarios = banco.usuarios.filter(u => u.papel === 'familiar' && temVinculo(u,atual.id)).map(u => u.id);
        if (!destinatarios.length) return resposta(res, 400, { erro: 'Nenhum familiar ou cuidador vinculado. Use uma ligação ou WhatsApp.' });
        if (banco.alertasEmergencia.some(a => a.usuarioId === atual.id && a.criadoEm > Date.now() - 30000)) return resposta(res, 429, { erro: 'Um alerta já foi registrado há menos de 30 segundos.' });
        const loc = dados.localizacao;
        if (loc !== null && (!loc || !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude) || Math.abs(loc.latitude) > 90 || Math.abs(loc.longitude) > 180 || !Number.isFinite(loc.precisao) || loc.precisao < 0)) return resposta(res, 400, { erro: 'Localização inválida.' });
        const alerta = { id: crypto.randomUUID(), usuarioId: atual.id, nome: atual.nome, criadoEm: Date.now(), destinatarios, localizacao: loc ? { latitude: loc.latitude, longitude: loc.longitude, precisao: loc.precisao } : null };
        banco.alertasEmergencia = banco.alertasEmergencia.filter(a => a.criadoEm > Date.now() - 86400000).slice(-199);
        banco.alertasEmergencia.push(alerta);
        try { await gravar(); } catch (erro) { banco.alertasEmergencia = banco.alertasEmergencia.filter(a => a.id !== alerta.id); throw erro; }
        return resposta(res, 201, { id: alerta.id, destinatarios: destinatarios.length, comLocalizacao: Boolean(loc) });
      }
      if (url.pathname === '/api/familia/codigo') {
        const atual = sessao(req)?.usuario;
        if (!atual || atual.papel !== 'usuario') return resposta(res, 403, { erro: 'Entre em uma conta de usuário para gerar o código.' });
        if (!atual.codigoConvite) {
          atual.codigoConvite = crypto.randomBytes(10).toString('hex').toUpperCase();
          try { await gravar(); } catch (erro) { delete atual.codigoConvite; throw erro; }
        }
        return resposta(res, 200, { codigo: atual.codigoConvite });
      }
      if (url.pathname === '/api/familia/desvincular') {
        const atual=sessao(req)?.usuario;
        if(!atual)return resposta(res,401,{erro:'Entre na sua conta.'});
        const familiar=atual.papel==='familiar'?atual:banco.usuarios.find(u=>u.id===dados.id && u.papel==='familiar');
        const pessoaId=atual.papel==='usuario'?atual.id:dados.id;
        if(!familiar || !temVinculo(familiar,pessoaId))return resposta(res,403,{erro:'Vínculo não encontrado.'});
        const anteriores={vinculos:familiar.vinculos,vinculadoA:familiar.vinculadoA,config:JSON.parse(JSON.stringify(banco.apoio.configs[pessoaId]||null)),codigo:banco.usuarios.find(u=>u.id===pessoaId)?.codigoConvite};
        familiar.vinculos=vinculos(familiar).filter(v=>v.id!==pessoaId);delete familiar.vinculadoA;
        const config=banco.apoio.configs[pessoaId];
        if(config){delete config.contatos[familiar.id];if(config.principal===familiar.id)config.principal='';}
        // O código antigo não permite que a pessoa removida se vincule novamente.
        const pessoa=banco.usuarios.find(u=>u.id===pessoaId);
        if(pessoa)pessoa.codigoConvite=crypto.randomBytes(10).toString('hex').toUpperCase();
        try{await gravar();}catch(e){familiar.vinculos=anteriores.vinculos;familiar.vinculadoA=anteriores.vinculadoA;if(anteriores.config)banco.apoio.configs[pessoaId]=anteriores.config;if(pessoa)pessoa.codigoConvite=anteriores.codigo;throw e;}
        return resposta(res,200,{ok:true});
      }
      if (url.pathname === '/api/familia/vincular') {
        const atual = sessao(req)?.usuario;
        if (!atual || atual.papel !== 'familiar') return resposta(res, 403, { erro: 'Entre em uma conta de familiar ou cuidador.' });
        if (!limitarTentativas(`convite:${atual.id}`)) return resposta(res, 429, { erro: 'Aguarde um minuto para tentar outro código.' });
        const codigo = texto(dados.codigo, 32).toUpperCase();
        const pessoa = banco.usuarios.find(u => u.papel === 'usuario' && u.codigoConvite === codigo && codigo.length === 20);
        if (!pessoa) return resposta(res, 400, { erro: 'Código de convite inválido.' });
        const vinculo=texto(dados.vinculo,40)||atual.vinculo;
        if(!['filha-filho','neta-neto','conjuge','cuidador','outro'].includes(vinculo))return resposta(res,400,{erro:'Escolha o parentesco ou vínculo.'});
        if(temVinculo(atual,pessoa.id))return resposta(res,200,{pessoa:{id:pessoa.id,nome:pessoa.nome},jaVinculado:true});
        const anteriores=atual.vinculos;
        atual.vinculos=[...vinculos(atual),{id:pessoa.id,vinculo}];
        try {await gravar();} catch(e){if(anteriores)atual.vinculos=anteriores;else delete atual.vinculos;throw e;}
        return resposta(res,200,{pessoa:{id:pessoa.id,nome:pessoa.nome},vinculo});
      }
      if (url.pathname === '/api/signup') {
        if (!limitarTentativas('cadastros')) return resposta(res, 429, { erro: 'Aguarde um minuto antes de cadastrar novamente.' });
        const email = texto(dados.email, 254).toLowerCase();
        const senha = typeof dados.senha === 'string' ? dados.senha : '';
        const nome = formatarNome(texto(dados.nome, 100));
        const papel = dados.papel === 'familiar' ? 'familiar' : 'usuario';
        if (!/^\S+@\S+\.\S+$/.test(email) || nome.length < 2 || senha.length < 8 || senha.length > 128) return resposta(res, 400, { erro: 'Confira nome, e-mail e senha de pelo menos 8 caracteres.' });
        if (banco.usuarios.some(u => u.email === email)) return resposta(res, 409, { erro: 'Este e-mail já está cadastrado. Use Entrar.' });
        const vinculo = texto(dados.vinculo, 40);
        if (papel === 'familiar' && !['filha-filho', 'neta-neto', 'conjuge', 'cuidador', 'outro'].includes(vinculo)) return resposta(res, 400, { erro: 'Escolha o vínculo com a pessoa.' });
        const codigo = texto(dados.convite, 32).toUpperCase();
        let pessoaVinculada = null;
        if (papel === 'familiar' && codigo) {
          if (!limitarTentativas(`convite:cadastro:${email}`)) return resposta(res, 429, { erro: 'Aguarde um minuto para tentar outro código.' });
          pessoaVinculada = banco.usuarios.find(u => u.papel === 'usuario' && u.codigoConvite === codigo && codigo.length === 20);
          if (!pessoaVinculada) return resposta(res, 400, { erro: 'Código de convite inválido. Confira com a pessoa ou conecte depois.' });
        }
        const idade = dados.idade === '' || dados.idade == null ? null : Number(dados.idade);
        if (idade !== null && (!Number.isInteger(idade) || idade < 1 || idade > 120)) return resposta(res, 400, { erro: 'Idade inválida.' });
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = await scrypt(senha, salt, 64);
        const usuario = {
          id: crypto.randomUUID(), nome, email, papel,
          sexo: ['Feminino','Masculino','Outro','Prefiro não informar'].includes(dados.sexo) ? dados.sexo : '',
          idade, apelido: formatarNome(texto(dados.apelido, 80)), vinculo: papel === 'familiar' ? vinculo : '',
          ...(pessoaVinculada ? { vinculos: [{id:pessoaVinculada.id,vinculo}] } : {}),
          senha: `${salt}:${hash.toString('hex')}`
        };
        // A derivação da senha cede execução: confira o e-mail novamente antes de inserir.
        if (banco.usuarios.some(u => u.email === email)) return resposta(res, 409, { erro: 'Este e-mail já está cadastrado. Use Entrar.' });
        banco.usuarios.push(usuario);
        try { await gravar(); } catch (e) { banco.usuarios = banco.usuarios.filter(u => u.id !== usuario.id); throw e; }
        return criarSessao(res, usuario, 201);
      }
      if (url.pathname === '/api/login') {
        const email = texto(dados.email, 254).toLowerCase();
        if (!limitarTentativas(email)) return resposta(res, 429, { erro: 'Aguarde um minuto antes de tentar novamente.',oferecerRedefinicao:recuperacao.deveOferecer(email) });
        const usuario = banco.usuarios.find(u => u.email === email);
        const [salt, hash] = (usuario?.senha || '').split(':');
        if (typeof dados.senha !== 'string' || dados.senha.length > 128) return resposta(res, 400, { erro: 'Senha inválida.' });
        const calculado = await scrypt(dados.senha, salt || '0000000000000000', 64);
        if (!usuario || usuario.senha!==`${salt}:${hash}` || !crypto.timingSafeEqual(calculado, Buffer.from(hash, 'hex'))) return resposta(res, 401, { erro: 'E-mail ou senha incorretos.',oferecerRedefinicao:recuperacao.registrarFalha(email) });
        recuperacao.limparFalhas(email);
        return criarSessao(res, usuario, 200, dados.manterConectado === true);
      }
      if (url.pathname === '/api/alterar-senha') {
        const atual = sessao(req);
        if (!atual?.usuario) return resposta(res, 401, { erro: 'Entre na sua conta para alterar a senha.' });
        if (!limitarTentativas(`senha:${atual.usuario.id}`)) return resposta(res, 429, { erro: 'Aguarde um minuto para tentar novamente.' });
        const senhaAtual = typeof dados.senhaAtual === 'string' ? dados.senhaAtual : '';
        const novaSenha = typeof dados.novaSenha === 'string' ? dados.novaSenha : '';
        if (novaSenha.length < 8 || novaSenha.length > 128) return resposta(res, 400, { erro: 'A nova senha deve ter entre 8 e 128 caracteres.' });
        if (senhaAtual.length > 128) return resposta(res, 400, { erro: 'Senha atual inválida.' });
        const [salt, hash] = atual.usuario.senha.split(':');
        const calculado = await scrypt(senhaAtual, salt, 64);
        if (!crypto.timingSafeEqual(calculado, Buffer.from(hash, 'hex'))) return resposta(res, 401, { erro: 'A senha atual está incorreta.' });
        const novoSalt = crypto.randomBytes(16).toString('hex');
        const novoHash = await scrypt(novaSenha, novoSalt, 64);
        const senhaAnterior = atual.usuario.senha;
        atual.usuario.senha = `${novoSalt}:${novoHash.toString('hex')}`;
        try { await gravar(); } catch (erro) { atual.usuario.senha = senhaAnterior; throw erro; }
        let outrasPersistentes = false;
        for (const [chave, item] of sessoes) {
          if (item.id === atual.usuario.id && chave !== atual.chave) {
            outrasPersistentes ||= item.manter;
            sessoes.delete(chave);
          }
        }
        if (outrasPersistentes) await gravarSessoes();
        return resposta(res, 200, { ok: true });
      }
      if (url.pathname === '/api/logout') {
        const atual = sessao(req);
        if (atual) {
          sessoes.delete(atual.chave);
          if (atual.manter) await gravarSessoes();
        }
        return resposta(res, 200, { ok: true }, cookieSessao('', 0));
      }
      return resposta(res, 404, { erro: 'Rota não encontrada' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return resposta(res, 405, { erro: 'Método inválido' });
    let relativo = decodeURIComponent(url.pathname);
    if (relativo === '/') relativo = '/index.html';
    if (!/^\/(?:index\.html|style\.css|conta\.css|missoes-personalizadas\.css|script-missoes-personalizadas\.js|emergencia\.js|rede-apoio\.js|conta\.js|sincronizacao\.js|saude\.js|saude\.css|recuperar-senha\.js|assets\/[\w.-]+\.(?:png|jpg|jpeg|svg))$/.test(relativo)) return resposta(res, 404, { erro: 'Arquivo não encontrado' });
    const caminho = path.join(raiz, relativo);
    fs.stat(caminho, (erro, info) => {
      if (erro || !info.isFile()) return resposta(res, 404, { erro: 'Arquivo não encontrado' });
      res.writeHead(200, { 'Content-Type': `${tipos[path.extname(caminho)]}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy':'no-referrer' });
      if (req.method === 'HEAD') return res.end();
      const fluxo = fs.createReadStream(caminho);
      fluxo.on('error', erro => { console.error(erro); res.destroy(); });
      fluxo.pipe(res);
    });
  } catch (erro) {
    if (erro.status===400) return resposta(res,400,{erro:erro.message});
    if (erro.status===413) return resposta(res,413,{erro:'Dados muito grandes.'});
    if (erro instanceof SyntaxError) return resposta(res, 400, { erro: 'Dados inválidos.' });
    console.error(erro);
    resposta(res, 500, { erro: 'Não foi possível completar esta ação.' });
  }
});
servidor.listen(porta, host, () => console.log(`Voz Amiga: ${urlPublica.origin}`));

servidor.on('error', erro => {
  console.error(erro.code === 'EADDRINUSE' ? `A porta ${porta} já está em uso. Feche o outro servidor ou escolha VOZ_AMIGA_PORT.` : `Não foi possível iniciar: ${erro.message}`);
  process.exitCode = 1;
});
setInterval(() => {
  const agora = Date.now();
  for (const [chave, lista] of tentativas) if (!lista.some(t => agora - t < 60000)) tentativas.delete(chave);
  let alterou = false;
  for (const [chave, item] of sessoes) if (item.expira <= agora) { sessoes.delete(chave); alterou ||= item.manter; }
  if (alterou) gravarSessoes().catch(console.error);
}, 60000).unref();
