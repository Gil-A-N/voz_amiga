/* Missões personalizadas do Voz Amiga: dados guardados só neste navegador. */
(() => {
  const porId = id => document.getElementById(id);
  const tituloRecompensa = nome => nome.replace(/^./u, letra => letra.toLocaleUpperCase('pt-BR'));
  let dono = 'visitante';
  let nomeUsuarioVoz = '';
  const chaveMissoes = () => dono === 'visitante' ? 'vozAmiga:missoesPersonalizadas:v1' : `vozAmiga:missoesPersonalizadas:v1:${dono}`;
  const chaveHoje = () => dono === 'visitante'
    ? `vozAmiga:concluidas:v1:${new Date().toLocaleDateString('sv-SE')}`
    : `vozAmiga:concluidas:v1:${dono}:${new Date().toLocaleDateString('sv-SE')}`;
  const chavePontosHoje = () => dono === 'visitante'
    ? `vozAmiga:pontosConcluidas:v1:${new Date().toLocaleDateString('sv-SE')}`
    : `vozAmiga:pontosConcluidas:v1:${dono}:${new Date().toLocaleDateString('sv-SE')}`;
  const ler = (chave, valorPadrao) => {
    try { return JSON.parse(localStorage.getItem(chave)) ?? valorPadrao; }
    catch { return valorPadrao; }
  };
  let missoes = ler(chaveMissoes(), []);
  if (!Array.isArray(missoes)) missoes = [];
  let concluidas = ler(chaveHoje(), []);
  if (!Array.isArray(concluidas)) concluidas = [];
  let pontosConcluidos = ler(chavePontosHoje(), {});
  if (!pontosConcluidos || typeof pontosConcluidos !== 'object' || Array.isArray(pontosConcluidos)) pontosConcluidos = {};
  const chaveRecompensas = () => dono === 'visitante' ? 'vozAmiga:recompensas:v1' : `vozAmiga:recompensas:v1:${dono}`;
  let recompensas = ler(chaveRecompensas(), []);
  if (!Array.isArray(recompensas)) recompensas = [];
  // Um único documento por conta torna as gravações locais atômicas.
  const chaveEstado = () => `vozAmiga:estado:v2:${dono}`;
  let historico = {};
  let mimos = [], perfilMimos=null, consultaMimos=0;
  const validoDia = dia => /^\d{4}-\d{2}-\d{2}$/.test(dia);
  const carregarEstado = () => {
    const salvo = ler(chaveEstado(), null);
    if (salvo && salvo.versao === 2) {
      missoes = Array.isArray(salvo.missoes) ? salvo.missoes : [];
      recompensas = Array.isArray(salvo.recompensas) ? salvo.recompensas : [];
      historico = salvo.historico && typeof salvo.historico === 'object' && !Array.isArray(salvo.historico) ? salvo.historico : {};
    } else {
      missoes = ler(chaveMissoes(), []);
      recompensas = ler(chaveRecompensas(), []);
      if (!Array.isArray(missoes)) missoes = [];
      if (!Array.isArray(recompensas)) recompensas = [];
      historico = {};
      // Migração não apaga as chaves antigas. Inclui pontos de missões já removidas.
      const prefixo = dono === 'visitante' ? 'vozAmiga:concluidas:v1:' : `vozAmiga:concluidas:v1:${dono}:`;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const chave = localStorage.key(i);
          if (!chave?.startsWith(prefixo)) continue;
          const dia = chave.slice(prefixo.length);
          if (!validoDia(dia)) continue;
          const ids = ler(chave, []), valores = ler(chave.replace(':concluidas:', ':pontosConcluidas:'), {});
          if (!Array.isArray(ids)) continue;
          historico[dia] = {};
          for (const id of ids) {
            const missao = missoes.find(m => m.id === id);
            const pontos = Number.isFinite(valores?.[id]) ? valores[id] : missao ? pontosDaMissao(missao) : 0;
            historico[dia][id] = { pontos, nome: missao?.nome || 'Missão anterior' };
          }
        }
      } catch { mensagem.textContent = 'Não foi possível recuperar todos os registros anteriores.'; }
    }
    missoes = missoes.filter(m => m && typeof m.id === 'string' && typeof m.nome === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.hora));
    recompensas = recompensas.filter(r => r && typeof r.id === 'string' && typeof r.nome === 'string' && validoDia(r.data) && Number.isFinite(r.pontos) && r.pontos > 0);
    carregarConclusoes();
  };
  const carregarConclusoes = () => {
    const dia = new Date().toLocaleDateString('sv-SE');
    const registros = historico[dia] || {};
    concluidas = Object.keys(registros);
    pontosConcluidos = Object.fromEntries(Object.entries(registros).map(([id, item]) => [id, item.pontos]));
  };
  const persistirEstado = () => {
    const chave=chaveEstado(), valor=JSON.stringify({versao:2,missoes,recompensas,historico});
    window.vozAmigaSync?.registrar(dono,valor);
    localStorage.setItem(chave,valor);
    document.dispatchEvent(new Event('vozamiga:rotina-salva'));
  };
  let edicaoRecompensa = null;
  let edicao = null;
  let diaCarregado = chaveHoje();
  let assinaturaAtrasos = '';
  const mensagem = porId('mensagemMissao');
  const formulario = porId('formNovaMissao');
  const nome = porId('nomeNovaMissao');
  const hora = porId('horaNovaMissao');
  const nomeMedicamento = porId('nomeMedicamento');
  const dosagemMedicamento = porId('dosagemMedicamento');
  const detalheAtividade = porId('detalheAtividade');
  const descricaoExame = porId('descricaoExame');
  const janelaConcluirExame = porId('janelaConcluirExame');
  const formConcluirExame = porId('formConcluirExame');
  const fotosConclusaoExame = porId('fotosConclusaoExame');
  let examePendente = null;
  let diaExamePendente = null;
  const inicio = porId('inicioNovaMissao');
  const fim = porId('fimNovaMissao');
  const diaPlanejamento = porId('diaPlanejamento');
  const hojeISO = () => new Date().toLocaleDateString('sv-SE');
  const somarDias = (iso, dias) => {
    const [ano, mes, dia] = iso.split('-').map(Number);
    const data = new Date(ano, mes - 1, dia + dias, 12);
    return data.toLocaleDateString('sv-SE');
  };
  const limiteISO = () => somarDias(hojeISO(), 14);
  const formatarDia = iso => {
    const [ano, mes, dia] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('pt-BR').format(new Date(ano, mes - 1, dia, 12));
  };
  const ocorreEm = (missao, dia) => !missao.inicio || (missao.inicio <= dia && dia <= (missao.fim || missao.inicio));
  const missoesHoje = () => missoes.filter(m => ocorreEm(m, hojeISO()));
  const ajustarDatas = () => {
    const hoje = hojeISO(), limite = limiteISO();
    for (const campo of [inicio, fim, diaPlanejamento]) { campo.min = hoje; campo.max = limite; }
    if (!inicio.value || inicio.value < hoje || inicio.value > limite) inicio.value = hoje;
    if (!fim.value || fim.value < inicio.value || fim.value > limite) fim.value = inicio.value;
    fim.min = inicio.value;
    if (!diaPlanejamento.value || diaPlanejamento.value < hoje || diaPlanejamento.value > limite) diaPlanejamento.value = hoje;
  };
  inicio.addEventListener('change', ajustarDatas);
  diaPlanejamento.addEventListener('change', () => { ajustarDatas(); renderizar(); });
  const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const nomeExibido = missao => {
    const titulo = normalizar(missao.nome);
    if (missao.tipo === 'medicamento' && ['tomar medicamento', 'medicamento'].includes(titulo)) return 'Medicamento';
    if (missao.tipo === 'exercicio' && ['fazer exercicio', 'exercicios'].includes(titulo)) return 'Exercícios';
    return missao.nome;
  };
  const tipoDe = titulo => {
    const t = normalizar(titulo);
    if (t === 'tomar medicamento' || t === 'medicamento') return 'medicamento';
    if (t === 'fazer exercicio' || t === 'exercicios') return 'exercicio';
    if (t === 'caminhar') return 'caminhada';
    if (t === 'beber agua') return 'agua';
    if (t === 'exames' || t === 'exame') return 'exames';
    return 'livre';
  };
  const atualizarCampos = () => {
    const tipo = tipoDe(nome.value);
    const medicamento = tipo === 'medicamento';
    const detalhe = ['exercicio', 'caminhada', 'agua'].includes(tipo);
    const exames = tipo === 'exames';
    porId('camposMedicamento').hidden = !medicamento;
    porId('campoDetalheAtividade').hidden = !detalhe;
    porId('camposExames').hidden = !exames;
    for (const campo of [nomeMedicamento, dosagemMedicamento]) {
      campo.disabled = !medicamento; campo.required = medicamento;
    }
    detalheAtividade.disabled = !detalhe; detalheAtividade.required = detalhe;
    descricaoExame.disabled = !exames; descricaoExame.required = exames;
    const rotulos = { exercicio: 'Qual exercício será feito?', caminhada: 'Como será a caminhada?', agua: 'Como será a pausa para beber água?' };
    const exemplos = { exercicio: 'Descreva o exercício', caminhada: 'Descreva o percurso ou atividade', agua: 'Descreva o que será feito' };
    porId('rotuloDetalheAtividade').textContent = rotulos[tipo] || 'O que será feito?';
    detalheAtividade.placeholder = exemplos[tipo] || 'Descreva a atividade';
  };
  nome.addEventListener('input', atualizarCampos);
  nome.addEventListener('change', atualizarCampos);
  const cores = ['#009d7b', '#1688ef', '#b87400', '#d83e57', '#7948d4', '#087eaa', '#5971c6', '#b05d24', '#be398a', '#327c47', '#6947a8', '#0e8090', '#a34445', '#4b6b26', '#344eab'];
  const ilustracaoDaMissao = missao => {
    const titulo = normalizar(missao.nome);
    const icones = {
      medicamento: '💊', caminhada: '👟', agua: '💧',
      'cafe da manha': '☕', 'lanche da manha': '🍎', almoco: '🍛',
      'lanche da tarde': '🥖', jantar: '🍛', ceia: '🥛'
    };
    return icones[missao.tipo] || icones[titulo] || '📌';
  };
  const iconePersonalizado = missao => {
    const porTipo = { exames: 'exame-de-saude.png', exercicio: 'exercicio.png', agua: 'beber-agua.png', medicamento: 'medicamento.png' };
    const porNome = { 'lanche da tarde': 'pao-de-queijo.png', almoco: 'arroz-frito.png' };
    const arquivo = porTipo[missao.tipo] || porNome[normalizar(missao.nome)];
    if (!arquivo) return null;
    const img = document.createElement('img');
    img.src = `assets/${arquivo}`;
    img.alt = '';
    img.className = 'icone-missao-personalizado';
    return img;
  };
  const corDaMissao = indice => cores[indice % cores.length];
  const pontosDaMissao = missao => {
    if (missao.tipo === 'exames') return 30;
    if (missao.tipo === 'medicamento') return 25;
    if (missao.tipo === 'exercicio') return 10;
    if (missao.tipo === 'agua') return 5;
    if (['cafe da manha', 'lanche da manha', 'almoco', 'lanche da tarde', 'jantar', 'ceia'].includes(normalizar(missao.nome))) return 20;
    return 10;
  };
  const formatarPontos = valor => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(valor);
  const chaveConcluidasDia = dia => dono === 'visitante'
    ? `vozAmiga:concluidas:v1:${dia}` : `vozAmiga:concluidas:v1:${dono}:${dia}`;
  const chavePontosDia = dia => dono === 'visitante'
    ? `vozAmiga:pontosConcluidas:v1:${dia}` : `vozAmiga:pontosConcluidas:v1:${dono}:${dia}`;
  const proximaRecompensa = () => [...recompensas]
    .filter(recompensa => recompensa.data >= hojeISO())
    .sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id))[0] || null;
  const atualizarBarra = (id, valor, total, statusId, progressoId, limiteMedia = total / 2) => {
    const barra = porId(id);
    const ativa = total > 0;
    const avaliavel = ativa && limiteMedia > 0;
    const naMedia = avaliavel && valor + 0.0001 >= limiteMedia;
    barra.classList.toggle('abaixo-da-media', avaliavel && !naMedia);
    barra.classList.toggle('na-media', naMedia);
    porId(statusId).textContent = !ativa ? 'Sem missões' : !avaliavel ? 'Aguardando início' : naMedia ? 'Na média' : 'Abaixo da média';
    porId(progressoId).style.width = `${ativa ? Math.min(100, Math.max(0, valor / total * 100)) : 0}%`;
    barra.setAttribute('aria-valuemax', String(total));
    barra.setAttribute('aria-valuenow', String(Math.min(total, Math.max(0, valor))));
  };
  const resumoPontosPlanejados = dataLimite => {
    const dias = new Set();
    let possiveis = 0, acumulados = 0;
    for (const missao of missoes) {
      const primeiro = missao.inicio || hojeISO(), ultimo = missao.fim || primeiro;
      for (let offset = 0; offset < 15; offset++) {
        const dia = somarDias(primeiro, offset);
        if (dia > ultimo || dia > dataLimite) break;
        dias.add(dia); possiveis += pontosDaMissao(missao);
      }
    }
    // O registro de conclusão sobrevive à edição e remoção de missões.
    for (const [dia, registros] of Object.entries(historico)) {
      if (dia > dataLimite || dia > hojeISO()) continue;
      for (const item of Object.values(registros || {})) if (Number.isFinite(item?.pontos)) acumulados += item.pontos;
    }
    acumulados += mimos.filter(m => new Date(m.criadoEm).toLocaleDateString('sv-SE') <= dataLimite).reduce((s,m)=>s+m.pontos,0);
    return { dias: dias.size, diasDecorridos: [...dias].filter(d => d <= hojeISO()).length, possiveis, acumulados };
  };
  const atrasoEmMinutos = missao => {
    const [horas, minutos] = missao.hora.split(':').map(Number);
    const agora = new Date();
    return agora.getHours() * 60 + agora.getMinutes() - (horas * 60 + minutos);
  };
  const pontosAoConcluir = missao => pontosDaMissao(missao) * (atrasoEmMinutos(missao) >= 30 ? 0.5 : 1);
  const pontosRegistrados = missao => Number.isFinite(pontosConcluidos[missao.id]) ? pontosConcluidos[missao.id] : pontosDaMissao(missao);
  let bancoFotos;
  const abrirFotos = () => bancoFotos ||= new Promise((resolver, rejeitar) => {
    if (!('indexedDB' in window)) { rejeitar(new Error('Este navegador não permite guardar fotos.')); return; }
    const pedido = indexedDB.open('vozAmigaFotos', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('fotos');
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(new Error('Não foi possível abrir o armazenamento de fotos.'));
  }).catch(erro => { bancoFotos = null; throw erro; });
  const operarFotoLocal = async (modo, chave, arquivo) => {
    const banco = await abrirFotos();
    return new Promise((resolver, rejeitar) => {
      const transacao = banco.transaction('fotos', modo === 'get' ? 'readonly' : 'readwrite');
      const loja = transacao.objectStore('fotos');
      const pedido = modo === 'put' ? loja.put(arquivo, chave) : modo === 'delete' ? loja.delete(chave) : loja.get(chave);
      let resultado;
      pedido.onsuccess = () => { resultado = pedido.result; };
      transacao.oncomplete = () => resolver(resultado);
      transacao.onerror = transacao.onabort = () => rejeitar(new Error('Não foi possível concluir o armazenamento da foto.'));
    });
  };
  const operarFoto = async (modo,chave,arquivo) => {
    const id=dono;
    if(id==='visitante')return operarFotoLocal(modo,chave,arquivo);
    const remoto=async(modo,blob)=>{
      let dados={modo,chave};
      if(blob){const base64=await new Promise((ok,no)=>{const leitor=new FileReader();leitor.onload=()=>ok(leitor.result.split(',')[1]);leitor.onerror=no;leitor.readAsDataURL(blob);});dados={...dados,tipo:blob.type,base64};}
      const resposta=await fetch('/api/fotos/item',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)});
      const d=await resposta.json();
      if(dono!==id)throw Error('A conta foi alterada.');
      if(resposta.status===404 && modo==='get')return null;
      if(!resposta.ok)throw Error(d.erro||'Não foi possível salvar a foto no servidor.');
      if(modo==='get'){const bytes=Uint8Array.from(atob(d.base64),c=>c.charCodeAt(0));return new Blob([bytes],{type:d.tipo});}
    };
    if(modo==='get') {
      const foto=await remoto('get');if(foto)return foto;
      const antiga=await operarFotoLocal('get',chave);
      if(antiga)await remoto('put',antiga);
      return antiga;
    }
    await remoto(modo,arquivo);
    try{await operarFotoLocal(modo,chave,arquivo);}catch{/* Servidor já confirmou a operação. */}
  };
  const urlsFotos = [];
  const limparUrlsFotos = () => { urlsFotos.forEach(url => URL.revokeObjectURL(url)); urlsFotos.length = 0; };
  const mostrarFotos = (missao, destino) => {
    if (missao.tipo !== 'exames' || !missao.fotos?.length) return;
    const galeria = elemento('div', 'fotos-missao');
    galeria.setAttribute('aria-label', `Fotos da missão ${missao.nome}`);
    destino.append(galeria);
    for (const foto of missao.fotos) {
      const link = elemento('a'); link.target = '_blank'; link.rel = 'noopener';
      link.setAttribute('aria-label', `Abrir ${foto.nome}`);
      const miniatura = elemento('img'); miniatura.alt = foto.nome;
      link.append(miniatura); galeria.append(link);
      operarFoto('get', foto.id).then(blob => {
        if (!galeria.isConnected) return;
        if (!blob) { link.replaceWith(elemento('span', 'foto-exame-indisponivel', 'Foto indisponível')); return; }
        const url = URL.createObjectURL(blob); urlsFotos.push(url);
        link.href = url; miniatura.src = url;
      }).catch(() => { if (galeria.isConnected) link.replaceWith(elemento('span', 'foto-exame-indisponivel', 'Foto indisponível')); });
    }
  };

  const salvar = () => {
    const anterior = historico;
    try {
      const registros = {};
      for (const id of concluidas) {
        const m = missoes.find(m => m.id === id);
        registros[id] = { ...(historico[hojeISO()]?.[id] || {}), nome: m?.nome || historico[hojeISO()]?.[id]?.nome || 'Missão anterior', pontos: pontosConcluidos[id] ?? 0 };
      }
      historico = { ...historico, [hojeISO()]: registros };
      persistirEstado();
      mensagem.textContent = '';
      return true;
    } catch {
      historico = anterior;
      mensagem.textContent = 'Não foi possível salvar neste navegador. Verifique o espaço disponível e o armazenamento.';
      return false;
    }
  };
  const emAtraso = missao => {
    if (concluidas.includes(missao.id)) return false;
    return atrasoEmMinutos(missao) > 0;
  };
  const assinaturaDosAtrasos = () => missoesHoje().filter(m => !concluidas.includes(m.id))
    .map(m => `${m.id}:${atrasoEmMinutos(m) >= 30 ? 'metade' : atrasoEmMinutos(m) > 0 ? 'atraso' : 'prazo'}`).sort().join('|');
  const atualizarDia = () => {
    if (chaveHoje() === diaCarregado) {
      if (assinaturaDosAtrasos() !== assinaturaAtrasos) renderizar();
      return;
    }
    ajustarDatas();
    if (janelaConcluirExame.open) janelaConcluirExame.close();
    diaCarregado = chaveHoje();
    carregarConclusoes();
    porId('dataAtual').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    renderizar();
  };
  const ordenadas = () => missoesHoje().sort((a, b) =>
    Number(concluidas.includes(a.id)) - Number(concluidas.includes(b.id)) ||
    a.hora.localeCompare(b.hora) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const elemento = (tag, classe, texto) => {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined) el.textContent = texto;
    return el;
  };
  const botao = (texto, acao, atributo) => {
    const el = elemento('button', '', texto);
    el.type = 'button';
    el.dataset.acao = acao;
    el.dataset.id = atributo;
    return el;
  };
  let compromissos = [];
  const compromissoDe = recompensa => compromissos.find(r => r.id === recompensa.id && r.responsavelId === recompensa.responsavel?.id &&
        r.nome === recompensa.nome && r.data === recompensa.data && r.pontos === recompensa.pontos && r.punicao === (recompensa.punicao || ''));
  const renderizarCompromissoProximo = (recompensa = proximaRecompensa()) => {
    const aviso = porId('compromissoProximaRecompensa');
    const compromisso = recompensa && compromissoDe(recompensa);
    const responsavel = compromisso?.responsavel || recompensa?.responsavel?.nome;
    const confirmado = Boolean(compromisso?.confirmadoEm);
    aviso.hidden = !recompensa?.responsavel?.id;
    aviso.dataset.estado = confirmado ? 'sucesso' : '';
    const mensagem = aviso.hidden ? '' : confirmado
      ? `✓ ${responsavel} confirmou o compromisso.`
      : `Aguardando confirmação de ${responsavel || 'quem oferece a recompensa'}.`;
    if (aviso.textContent !== mensagem) aviso.textContent = mensagem;
  };
  document.addEventListener('vozamiga:conta-alterada', () => { compromissos = []; renderizarCompromissoProximo(); });
  document.addEventListener('vozamiga:compromissos-recompensa', e => {
    if (JSON.stringify(compromissos) === JSON.stringify(e.detail)) return;
    compromissos = e.detail;
    renderizarCompromissoProximo();
    if (porId('janelaRecompensas').open) renderizarRecompensas();
  });
  const renderizarRecompensas = () => {
    const lista = porId('listaRecompensas');
    lista.replaceChildren();
    porId('diaRecompensa').min = hojeISO();
    const ordenadas = [...recompensas].sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
    if (!ordenadas.length) lista.append(elemento('p', '', 'Nenhuma recompensa cadastrada.'));
    for (const recompensa of ordenadas) {
      const item = elemento('div', 'item-recompensa');
      const pontos = resumoPontosPlanejados(recompensa.data).acumulados;
      item.append(elemento('strong', '', tituloRecompensa(recompensa.nome)));
      item.append(elemento('small', '', `${formatarDia(recompensa.data)} · ${formatarPontos(recompensa.pontos)} pts exigidos · ${formatarPontos(pontos)} pts conquistados${recompensa.data < hojeISO() ? ' · data encerrada' : ''}`));
      item.append(elemento('small', '', recompensa.responsavel?.nome ? `Oferecida por: ${recompensa.responsavel.nome}${recompensa.responsavel.vinculo ? ' · ' + recompensa.responsavel.vinculo : ''}` : 'Quem oferece: ainda não escolhido'));
      const compromisso = compromissoDe(recompensa);
      if (compromisso?.confirmadoEm) {
        const aviso = elemento('p', 'confirmacao-salvamento', `✓ ${compromisso.responsavel} confirmou o compromisso.`);
        aviso.dataset.estado = 'sucesso'; item.append(aviso);
      } else if (recompensa.responsavel?.id) item.append(elemento('small', '', 'Aguardando confirmação do responsável.'));
      if (recompensa.punicao) item.append(elemento('small', '', `Punição combinada: ${recompensa.punicao}`));
      if (recompensa.naoCumpriu) item.append(elemento('p', '', recompensa.punicaoPaga ? '✓ Punição cumprida/paga' : `⚠️ Recompensa não entregue. ${recompensa.responsavel?.nome || 'A pessoa responsável'} deve cumprir: ${recompensa.punicao}`));
      const acoes = elemento('div', 'acoes-recompensa');
      const editar = botao('Editar', 'editarRecompensa', recompensa.id);
      const remover = botao('Remover', 'removerRecompensa', recompensa.id);
      const vincular = botao(recompensa.responsavel?.id ? 'Alterar familiar ou cuidador' : 'Vincular familiar ou cuidador', 'vincularResponsavel', recompensa.id);
      acoes.append(vincular, editar, remover);
      if (recompensa.responsavel?.id && recompensa.punicao) {
        const falha = botao(recompensa.naoCumpriu ? 'Desfazer não cumprimento' : 'Não cumpriu o combinado', 'naoCumpriuRecompensa', recompensa.id);
        falha.disabled = !recompensa.naoCumpriu && (recompensa.data > hojeISO() || pontos < recompensa.pontos);
        if (falha.disabled) { falha.title = 'Disponível na data da recompensa ou depois, com a meta de pontos alcançada.'; item.append(elemento('small', '', falha.title)); }
        acoes.append(falha);
        if (recompensa.naoCumpriu) acoes.append(botao(recompensa.punicaoPaga ? 'Desfazer pagamento da punição' : 'Punição cumprida/paga', 'pagarPunicaoRecompensa', recompensa.id));
      }
      item.append(acoes); lista.append(item);
    }
  };
  const renderizar = () => {
    const lista = porId('listaMissoes');
    const editor = porId('listaEdicaoMissoes');
    limparUrlsFotos();
    lista.replaceChildren();
    editor.replaceChildren();
    const deHoje = missoesHoje();
    const ordemDasCores = [...deHoje].sort((a, b) => a.hora.localeCompare(b.hora) || a.nome.localeCompare(b.nome, 'pt-BR'));
    const coresPorId = new Map(ordemDasCores.map((m, indice) => [m.id, corDaMissao(indice)]));
    const feitas = deHoje.filter(m => concluidas.includes(m.id)).length;
    const restantes = deHoje.length - feitas;
    ordenadas().forEach((m, i) => {
      const feita = concluidas.includes(m.id);
      const atrasada = emAtraso(m);
      const cartao = elemento('article', `missao-personalizada${feita ? ' concluida' : ''}${atrasada ? ' atrasada' : ''}`);
      cartao.style.setProperty('--cor-missao', m.tipo === 'exercicio' ? '#f28c00' : coresPorId.get(m.id));
      cartao.append(elemento('span', 'numero-missao', String(i + 1)));
      const icone = iconePersonalizado(m);
      const ilustracao = elemento('span', 'ilustracao-missao', icone ? '' : ilustracaoDaMissao(m));
      if (icone) ilustracao.append(icone);
      ilustracao.setAttribute('aria-hidden', 'true');
      cartao.append(ilustracao);
      cartao.append(elemento('h3', '', nomeExibido(m)));
      const descricao = m.tipo === 'medicamento'
        ? [m.medicamento, m.dosagem].filter(Boolean).join(' · ')
        : m.tipo === 'exames' ? m.exame || '' : m.detalhe || '';
      if (descricao) cartao.append(elemento('p', 'detalhe-missao', descricao));
      mostrarFotos(m, cartao);
      const pontosVisiveis = feita ? pontosRegistrados(m) : pontosAoConcluir(m);
      cartao.append(elemento('span', 'valor-missao', `+${formatarPontos(pontosVisiveis)} pts${!feita && atrasoEmMinutos(m) >= 30 ? ' · metade' : ''}`));
      const relogio = elemento('time', '', m.hora);
      relogio.dateTime = m.hora;
      cartao.append(relogio);
      if (atrasada) cartao.append(elemento('span', 'alerta-atraso', atrasoEmMinutos(m) >= 30 ? '⚠️ Mais de 30 min de atraso · metade dos pontos' : '⚠️ Em atraso'));
      const concluir = botao(feita ? '✓ Concluída · Desfazer' : 'Concluir', 'alternar', m.id);
      concluir.dataset.dia = hojeISO();
      cartao.append(concluir);
      lista.append(cartao);
    });
    const planejadas = missoes.filter(m => ocorreEm(m, diaPlanejamento.value))
      .sort((a, b) => a.hora.localeCompare(b.hora) || a.nome.localeCompare(b.nome, 'pt-BR'));
    porId('tituloMissoesDia').textContent = `Missões de ${formatarDia(diaPlanejamento.value)}`;
    planejadas.forEach(m => {
      const linha = elemento('div', 'linha-edicao-missao');
      const resumo = m.tipo === 'medicamento'
        ? [m.medicamento, m.dosagem].filter(Boolean).join(' · ')
        : m.tipo === 'exames' ? m.exame || '' : m.detalhe || '';
      const icone = iconePersonalizado(m);
      const texto = elemento('span', '', `${icone ? '' : `${ilustracaoDaMissao(m)} `}${m.hora} · ${nomeExibido(m)}${resumo ? ` — ${resumo}` : ''}`);
      if (icone) texto.prepend(icone);
      linha.append(texto);
      const acoes = elemento('span', 'acoes-missao');
      acoes.append(botao('Editar', 'editar', m.id), botao('Remover', 'remover', m.id));
      linha.append(acoes);
      editor.append(linha);
      if (m.tipo === 'exames' && m.fotos?.length) {
        const fotos = elemento('div', 'fotos-exame-existentes');
        for (const foto of m.fotos) {
          const item = elemento('div', 'linha-edicao-missao');
          const remover = botao('Remover foto', 'removerFoto', m.id);
          remover.dataset.foto = foto.id;
          item.append(elemento('span', '', `📷 ${foto.nome}`), remover);
          fotos.append(item);
        }
        editor.append(fotos);
      }
    });
    const previstas = planejadas.length;
    porId('resumoPlanejamento').textContent = `${previstas} ${previstas === 1 ? 'missão planejada' : 'missões planejadas'} para ${formatarDia(diaPlanejamento.value)}.`;
    if (!deHoje.length) {
      const vazio = elemento('div', 'missoes-vazias');
      vazio.append(elemento('p', '', 'Nenhuma missão para hoje. Você pode planejar uma atividade para esta data.'));
      vazio.append(botao('Criar minha primeira missão', 'abrir', ''));
      lista.append(vazio);
    }
    if (!previstas) editor.append(elemento('p', '', 'Nenhuma missão cadastrada para esta data.'));
    porId('quantidadeRestante').textContent = `${restantes} ${restantes === 1 ? 'atividade' : 'atividades'}`;
    porId('contadorMissoes').textContent = `${restantes} ${restantes === 1 ? 'missão restante' : 'missões restantes'}`;
    porId('quantidadeConcluida').textContent = `${feitas} de ${deHoje.length} concluídas`;
    const pontosMissoesHoje = Object.values(historico[hojeISO()] || {}).reduce((soma, registro) => soma + (Number.isFinite(registro.pontos) ? registro.pontos : 0), 0);
    const pontosMimosHoje = mimos.filter(m => new Date(m.criadoEm).toLocaleDateString('sv-SE') === hojeISO()).reduce((s,m)=>s+m.pontos,0);
    const pontosHoje = pontosMissoesHoje + pontosMimosHoje;
    porId('pontos').textContent = formatarPontos(pontosHoje);
    porId('pontosMenu').textContent = formatarPontos(pontosHoje);
    const atrasos = deHoje.filter(emAtraso).length;
    porId('situacaoApoio').textContent = !deHoje.length ? 'Sem missões hoje' : !restantes ? 'Rotina concluída. Parabéns!' : atrasos ? `${atrasos} missão(ões) em atraso` : `${restantes} missão(ões) pendente(s)`;
    const recompensa = proximaRecompensa();
    const resumo = recompensa ? resumoPontosPlanejados(recompensa.data) : resumoPontosPlanejados(hojeISO());
    const totalPontosDia = deHoje.reduce((soma, missao) => soma + pontosDaMissao(missao), 0);
    porId('totalPontosDia').textContent = `Pontos das missões planejadas: ${formatarPontos(totalPontosDia)} pts`;
    const preservados=Object.entries(historico[hojeISO()]||{}).filter(([id])=>!deHoje.some(m=>m.id===id)).reduce((s,[,r])=>s+(Number.isFinite(r.pontos)?r.pontos:0),0);
    porId('pontosPreservados').hidden=preservados===0;porId('pontosPreservados').textContent=`Inclui ${formatarPontos(preservados)} pontos preservados de missões removidas ou reprogramadas.`;
    atualizarBarra('barraDiaria', pontosMissoesHoje, totalPontosDia, 'statusDiario', 'progresso');
    const mediaPorDia = resumo.dias ? resumo.possiveis / resumo.dias / 2 : 0;
    const limiteAteHoje = mediaPorDia * resumo.diasDecorridos;
    atualizarBarra('progressoAcumuladoAcessivel', resumo.acumulados, recompensa?.pontos || 0, 'statusAcumulado', 'progressoAcumulado', limiteAteHoje);
    if(recompensa && resumo.acumulados>=recompensa.pontos){porId('statusAcumulado').textContent='Meta alcançada';porId('progressoAcumuladoAcessivel').classList.add('na-media');porId('progressoAcumuladoAcessivel').classList.remove('abaixo-da-media');}
    porId('dataRecompensa').textContent = recompensa ? formatarDia(recompensa.data) : '—';
    porId('textoPontosAcumulados').textContent = recompensa ? `${formatarPontos(resumo.acumulados)} de ${formatarPontos(recompensa.pontos)} pts` : `${formatarPontos(resumo.acumulados)} pts acumulados`;
    porId('pontosFaltantes').textContent = !recompensa ? 'Cadastre uma recompensa' : resumo.acumulados >= recompensa.pontos ? 'Meta alcançada!' : `Faltam ${formatarPontos(recompensa.pontos - resumo.acumulados)} pts`;
    porId('previsaoPontos').textContent = recompensa ? `${resumo.dias} ${resumo.dias === 1 ? 'dia planejado' : 'dias planejados'} · ${formatarPontos(resumo.possiveis)} pts possíveis nas missões` : 'Abra Recompensas para escolher uma data e uma meta.';
    renderizarCompromissoProximo(recompensa);
    porId('nomeProximaRecompensa').textContent = recompensa ? tituloRecompensa(recompensa.nome) : 'Nenhuma recompensa futura cadastrada';
    porId('textoRecompensa').textContent = !recompensa
      ? 'Abra Recompensas para criar uma meta.'
      : resumo.acumulados >= recompensa.pontos
        ? recompensa.data > hojeISO() ? `Meta alcançada! Dia da recompensa: ${formatarDia(recompensa.data)}.` : 'Meta alcançada!'
        : `Faltam ${formatarPontos(recompensa.pontos - resumo.acumulados)} pontos até ${formatarDia(recompensa.data)}.`;
    renderizarRecompensas();
    assinaturaAtrasos = assinaturaDosAtrasos();
  };
  let familiaresRecompensa = [], consultaFamiliaRecompensa = 0;
  const seletorResponsavel = porId('responsavelRecompensa');
  const preencherResponsaveis = (responsavel = null) => {
    const valor = responsavel?.id || seletorResponsavel.value;
    const anterior = [...seletorResponsavel.options].find(o => o.value === valor);
    seletorResponsavel.replaceChildren(new Option('Sem familiar ou cuidador vinculado', ''));
    const parentescos = { 'filha-filho': 'Filha ou filho', 'neta-neto': 'Neta ou neto', conjuge: 'Cônjuge', irmao: 'Irmão(ã)', cuidador: 'Cuidador(a)', outro: 'Outro' };
    for (const familiar of familiaresRecompensa) {
      const opcao = new Option(`${familiar.nome} · ${parentescos[familiar.vinculo] || familiar.vinculo || 'Familiar'}`, familiar.id);
      opcao.dataset.nome = familiar.nome;
      opcao.dataset.vinculo = familiar.vinculo || '';
      seletorResponsavel.add(opcao);
    }
    if (valor && !familiaresRecompensa.some(f => f.id === valor)) {
      const opcao = new Option(`${responsavel?.nome || anterior?.dataset.nome || 'Pessoa escolhida'} · escolha salva`, valor);
      opcao.dataset.nome = responsavel?.nome || anterior?.dataset.nome || 'Pessoa escolhida';
      opcao.dataset.vinculo = responsavel?.vinculo || anterior?.dataset.vinculo || '';
      seletorResponsavel.add(opcao);
    }
    seletorResponsavel.value = valor;
  };
  const carregarResponsaveis = async () => {
    const consulta = ++consultaFamiliaRecompensa, conta = dono;
    porId('orientacaoResponsavelRecompensa').textContent = 'Carregando familiares e cuidadores...';
    try {
      const resposta = await fetch('/api/familia', { credentials: 'same-origin' });
      if (!resposta.ok) throw new Error(resposta.status === 401 ? 'Entre na sua conta e vincule um familiar ou cuidador em Minha Família.' : 'Não foi possível carregar os vínculos. Feche e abra Recompensas para tentar novamente.');
      const dados = await resposta.json();
      if (conta !== dono || consulta !== consultaFamiliaRecompensa) return;
      familiaresRecompensa = (dados.familiares || []).filter(f => typeof f.id === 'string' && typeof f.nome === 'string');
      preencherResponsaveis();
      porId('orientacaoResponsavelRecompensa').textContent = familiaresRecompensa.length ? 'Escolha a pessoa que combinará a recompensa com você.' : 'Nenhum familiar ou cuidador disponível. Crie o vínculo em Minha Família ou escolha depois.';
    } catch (erro) {
      if (conta !== dono || consulta !== consultaFamiliaRecompensa) return;
      familiaresRecompensa = []; preencherResponsaveis();
      porId('orientacaoResponsavelRecompensa').textContent = erro.message;
    }
  };
  porId('abrirRecompensas').addEventListener('click', carregarResponsaveis);
  const formRecompensa = porId('formRecompensa');
  const limparEdicaoRecompensa = () => {
    edicaoRecompensa = null;
    formRecompensa.reset();
    porId('diaRecompensa').min = hojeISO();
    porId('salvarRecompensa').textContent = 'Adicionar recompensa';
    porId('cancelarEdicaoRecompensa').hidden = true;
  };
  formRecompensa.addEventListener('submit', evento => {
    evento.preventDefault();
    const nomeRecompensa = porId('nomeRecompensa').value.trim().replace(/\s+/g, ' ');
    const data = porId('diaRecompensa').value;
    const pontos = Number(porId('metaRecompensa').value);
    if (!formRecompensa.reportValidity() || !nomeRecompensa || !data || (data < hojeISO() && recompensas.find(r => r.id === edicaoRecompensa)?.data !== data) || !Number.isFinite(pontos) || pontos < 0.5 || Math.round(pontos * 2) !== pontos * 2) {
      porId('mensagemRecompensa').textContent = 'Informe nome, data de hoje ou futura e pontos em múltiplos de 0,5.';
      return;
    }
    const anteriores = recompensas;
    const opcaoResponsavel = seletorResponsavel.selectedOptions[0];
    const responsavel = seletorResponsavel.value ? { id: seletorResponsavel.value, nome: opcaoResponsavel.dataset.nome, vinculo: opcaoResponsavel.dataset.vinculo } : null;
    const punicao = porId('punicaoRecompensa').value.trim().replace(/\s+/g, ' ').slice(0, 200);
    const anterior = recompensas.find(r => r.id === edicaoRecompensa);
    const manterRegistro = anterior && anterior.responsavel?.id === responsavel?.id && anterior.punicao === punicao;
    const dados = { nome: nomeRecompensa, data, pontos, responsavel, punicao, naoCumpriu: manterRegistro ? Boolean(anterior.naoCumpriu) : false, punicaoPaga: manterRegistro ? Boolean(anterior.punicaoPaga) : false };
    recompensas = edicaoRecompensa
      ? recompensas.map(item => item.id === edicaoRecompensa ? { ...item, ...dados } : item)
      : [...recompensas, { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, ...dados }];
    try { persistirEstado(); }
    catch {
      recompensas = anteriores;
      porId('mensagemRecompensa').textContent = 'Não foi possível salvar a recompensa neste navegador.';
      return;
    }
    limparEdicaoRecompensa();
    porId('mensagemRecompensa').textContent = 'Recompensa salva.';
    renderizar();
  });
  porId('cancelarEdicaoRecompensa').addEventListener('click', () => {
    limparEdicaoRecompensa();
    porId('mensagemRecompensa').textContent = '';
  });
  porId('listaRecompensas').addEventListener('click', evento => {
    const botaoAcao = evento.target.closest('button[data-acao]');
    if (!botaoAcao) return;
    const recompensa = recompensas.find(item => item.id === botaoAcao.dataset.id);
    if (!recompensa) return;
    if (['naoCumpriuRecompensa', 'pagarPunicaoRecompensa'].includes(botaoAcao.dataset.acao)) {
      if (!recompensa.responsavel?.id || !recompensa.punicao) return;
      const falha = botaoAcao.dataset.acao === 'naoCumpriuRecompensa';
      if (falha && !recompensa.naoCumpriu && (recompensa.data > hojeISO() || resumoPontosPlanejados(recompensa.data).acumulados < recompensa.pontos)) {
        porId('mensagemRecompensa').textContent = 'Aguarde a data da recompensa e alcance a meta de pontos para registrar o não cumprimento.'; return;
      }
      if (!falha && !recompensa.naoCumpriu) return;
      if (falha && !recompensa.naoCumpriu && !confirm(`Registrar que ${recompensa.responsavel.nome} não cumpriu o combinado? Punição: ${recompensa.punicao}`)) return;
      const anteriores = recompensas;
      recompensas = recompensas.map(r => r.id !== recompensa.id ? r : falha ? {...r,naoCumpriu:!r.naoCumpriu,punicaoPaga:false} : {...r,punicaoPaga:!r.punicaoPaga});
      try { persistirEstado(); } catch { recompensas = anteriores; porId('mensagemRecompensa').textContent = 'Não foi possível salvar o registro.'; return; }
      limparEdicaoRecompensa(); renderizar(); porId('mensagemRecompensa').textContent = 'Registro atualizado. Nenhuma cobrança foi realizada pelo aplicativo.'; return;
    }
    if (['editarRecompensa', 'vincularResponsavel'].includes(botaoAcao.dataset.acao)) {
      edicaoRecompensa = recompensa.id;
      porId('nomeRecompensa').value = recompensa.nome;
      porId('diaRecompensa').min = recompensa.data < hojeISO() ? recompensa.data : hojeISO();
      porId('diaRecompensa').value = recompensa.data;
      porId('metaRecompensa').value = String(recompensa.pontos);
      porId('punicaoRecompensa').value = recompensa.punicao || '';
      seletorResponsavel.value = recompensa.responsavel?.id || '';
      preencherResponsaveis(recompensa.responsavel);
      porId('salvarRecompensa').textContent = 'Salvar alterações';
      porId('cancelarEdicaoRecompensa').hidden = false;
      porId('mensagemRecompensa').textContent = '';
      if (botaoAcao.dataset.acao === 'vincularResponsavel') {
        seletorResponsavel.scrollIntoView?.({ block: 'center' });
        seletorResponsavel.focus();
        porId('mensagemRecompensa').textContent = 'Escolha o familiar ou cuidador e clique em Salvar alterações.';
      } else porId('nomeRecompensa').focus();
      return;
    }
    if (botaoAcao.dataset.acao === 'removerRecompensa' && confirm(`Remover a recompensa "${tituloRecompensa(recompensa.nome)}"?`)) {
      const anteriores = recompensas;
      recompensas = recompensas.filter(item => item.id !== recompensa.id);
      try { persistirEstado(); }
      catch {
        recompensas = anteriores;
        porId('mensagemRecompensa').textContent = 'Não foi possível remover a recompensa neste navegador.';
        return;
      }
      if (edicaoRecompensa === recompensa.id) limparEdicaoRecompensa();
      porId('mensagemRecompensa').textContent = 'Recompensa removida.';
      renderizar();
    }
  });
  formulario.addEventListener('submit', async e => {
    e.preventDefault();
    const titulo = nome.value.trim().replace(/\s+/g, ' ');
    atualizarCampos();
    if (!titulo || !hora.value || !formulario.reportValidity()) return;
    const hoje = hojeISO(), limite = limiteISO();
    if (inicio.value < hoje || fim.value > limite || inicio.value > fim.value) {
      mensagem.textContent = 'Escolha datas entre hoje e os próximos 14 dias, em ordem.';
      return;
    }
    const tipo = tipoDe(titulo);
    const dados = {
      nome: tipo === 'medicamento' ? 'Medicamento' : tipo === 'exercicio' ? 'Exercícios' : titulo,
      hora: hora.value, inicio: inicio.value, fim: fim.value, tipo,
      medicamento: tipo === 'medicamento' ? nomeMedicamento.value.trim() : '',
      dosagem: tipo === 'medicamento' ? dosagemMedicamento.value.trim() : '',
      detalhe: ['exercicio', 'caminhada', 'agua'].includes(tipo) ? detalheAtividade.value.trim() : '',
      exame: tipo === 'exames' ? descricaoExame.value.trim() : ''
    };
    if ((tipo === 'medicamento' && (!dados.medicamento || !dados.dosagem)) ||
        (['exercicio', 'caminhada', 'agua'].includes(tipo) && !dados.detalhe) ||
        (tipo === 'exames' && !dados.exame)) return;
    const donoAoSalvar = dono;
    const anterior = edicao ? missoes.find(m => m.id === edicao) : null;
    const idMissao = edicao || (crypto.randomUUID?.() || String(Date.now()) + Math.random());
    porId('salvarNovaMissao').disabled = true;
    dados.fotos = tipo === 'exames' ? [...(anterior?.fotos || [])] : [];
    const anteriores = [...missoes];
    if (edicao) {
      missoes = missoes.map(m => m.id === edicao ? { ...m, ...dados } : m);
    } else {
      missoes.push({ id: idMissao, ...dados });
    }
    if (!salvar()) {
      missoes = anteriores;
      porId('salvarNovaMissao').disabled = false;
      return;
    }
    if (tipo !== 'exames' && anterior?.fotos?.length) await Promise.allSettled(anterior.fotos.map(f => operarFoto('delete', f.id)));
    if (dono !== donoAoSalvar) return;
    edicao = null;
    formulario.reset();
    ajustarDatas();
    atualizarCampos();
    porId('fotosExameExistentes').hidden = true;
    porId('salvarNovaMissao').textContent = 'Adicionar missão';
    porId('salvarNovaMissao').disabled = false;
    porId('cancelarEdicaoMissao').hidden = true;
    renderizar();
    nome.focus();
  });
  porId('cancelarEdicaoMissao').addEventListener('click', () => {
    edicao = null; formulario.reset();
    ajustarDatas();
    atualizarCampos();
    porId('fotosExameExistentes').hidden = true;
    porId('salvarNovaMissao').textContent = 'Adicionar missão';
    porId('cancelarEdicaoMissao').hidden = true;
  });
  const abrirConclusaoExame = missao => {
    examePendente = missao.id;
    diaExamePendente = hojeISO();
    formConcluirExame.reset();
    porId('mensagemConclusaoExame').textContent = '';
    porId('descricaoConcluirExame').textContent = `${missao.exame || 'Exame'} · ${missao.hora}`;
    const restantes = Math.max(0, 5 - (missao.fotos?.length || 0));
    porId('limiteFotosConclusao').textContent = `${restantes} ${restantes === 1 ? 'foto disponível' : 'fotos disponíveis'}. JPEG, PNG ou WebP, até 5 MB cada. As fotos da conta são guardadas no servidor; fotos de visitante ficam neste navegador.`;
    fotosConclusaoExame.disabled = restantes === 0;
    janelaConcluirExame.showModal();
  };
  porId('cancelarConclusaoExame').addEventListener('click', () => janelaConcluirExame.close());
  janelaConcluirExame.addEventListener('close', () => { examePendente = null; diaExamePendente = null; formConcluirExame.reset(); });
  formConcluirExame.addEventListener('submit', async e => {
    e.preventDefault();
    const missao = missoes.find(m => m.id === examePendente);
    if (!missao || missao.tipo !== 'exames' || concluidas.includes(missao.id)) { janelaConcluirExame.close(); return; }
    if (diaExamePendente !== hojeISO() || !ocorreEm(missao, hojeISO())) {
      janelaConcluirExame.close();
      atualizarDia();
      return;
    }
    const donoInicial = dono;
    const diaInicial = diaExamePendente;
    const arquivos = [...fotosConclusaoExame.files];
    const restantes = 5 - (missao.fotos?.length || 0);
    const aviso = porId('mensagemConclusaoExame');
    if (arquivos.length > restantes || arquivos.some(f => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024)) {
      aviso.textContent = `Escolha até ${restantes} fotos JPEG, PNG ou WebP, de no máximo 5 MB cada.`;
      return;
    }
    const confirmar = porId('confirmarConclusaoExame');
    confirmar.disabled = true;
    const novasFotos = [];
    try {
      for (const arquivo of arquivos) {
        const foto = { id: `${donoInicial}:${missao.id}:${crypto.randomUUID?.() || String(Date.now()) + Math.random()}`, nome: arquivo.name.slice(0, 100) };
        await operarFoto('put', foto.id, arquivo);
        novasFotos.push(foto);
      }
      if (diaExamePendente !== hojeISO() || !ocorreEm(missao, hojeISO())) {
        throw new Error('O dia da missão terminou. Esta conclusão não pode mais ser registrada.');
      }
      if (dono !== donoInicial || !missoes.includes(missao) || diaInicial !== hojeISO()) throw new Error('A conta ou missão mudou. Abra o exame novamente.');
      const anteriores = [...(missao.fotos || [])];
      missao.fotos = [...anteriores, ...novasFotos];
      concluidas = [...concluidas, missao.id];
      const pontosAnteriores = pontosConcluidos[missao.id];
      pontosConcluidos[missao.id] = pontosAoConcluir(missao);
      if (!salvar()) {
        missao.fotos = anteriores;
        concluidas = concluidas.filter(id => id !== missao.id);
        if (pontosAnteriores === undefined) delete pontosConcluidos[missao.id];
        else pontosConcluidos[missao.id] = pontosAnteriores;
        throw new Error('Não foi possível salvar a conclusão neste navegador.');
      }
      janelaConcluirExame.close();
      renderizar();
    } catch (erro) {
      await Promise.allSettled(novasFotos.map(f => operarFoto('delete', f.id)));
      aviso.textContent = erro.message;
    } finally {
      confirmar.disabled = false;
    }
  });
  const agir = async e => {
    const alvo = e.target.closest('button[data-acao]');
    if (!alvo) return;
    const id = alvo.dataset.id;
    const missao = missoes.find(m => m.id === id);
    if (alvo.dataset.acao === 'abrir') { porId('janelaMissoes').showModal(); nome.focus(); return; }
    if (!missao) return;
    if (alvo.dataset.acao === 'alternar') {
      if (alvo.dataset.dia !== hojeISO() || !ocorreEm(missao, hojeISO())) { atualizarDia(); return; }
      if (missao.tipo === 'exames' && !concluidas.includes(id)) { abrirConclusaoExame(missao); return; }
      const anteriores = [...concluidas];
      const pontosAnteriores = pontosConcluidos[id];
      if (concluidas.includes(id)) {
        concluidas = concluidas.filter(x => x !== id);
        delete pontosConcluidos[id];
      } else {
        concluidas = [...concluidas, id];
        pontosConcluidos[id] = pontosAoConcluir(missao);
      }
      if (!salvar()) {
        concluidas = anteriores;
        if (pontosAnteriores === undefined) delete pontosConcluidos[id];
        else pontosConcluidos[id] = pontosAnteriores;
        return;
      }
    } else if (alvo.dataset.acao === 'editar') {
      edicao = id; nome.value = nomeExibido(missao); hora.value = missao.hora;
      inicio.value = missao.inicio || hojeISO();
      fim.value = missao.fim || missao.inicio || hojeISO();
      ajustarDatas();
      atualizarCampos();
      nomeMedicamento.value = missao.medicamento || '';
      dosagemMedicamento.value = missao.dosagem || '';
      detalheAtividade.value = missao.detalhe || '';
      descricaoExame.value = missao.exame || '';
      const existentes = porId('fotosExameExistentes');
      existentes.textContent = `${missao.fotos?.length || 0} ${missao.fotos?.length === 1 ? 'foto anexada' : 'fotos anexadas'}. Para remover, use os botões na lista abaixo.`;
      existentes.hidden = missao.tipo !== 'exames' || !missao.fotos?.length;
      porId('salvarNovaMissao').textContent = 'Salvar alteração';
      porId('cancelarEdicaoMissao').hidden = false; nome.focus(); return;
    } else if (alvo.dataset.acao === 'removerFoto') {
      const foto = missao.fotos?.find(f => f.id === alvo.dataset.foto);
      if (!foto) return;
      const anteriores = [...missao.fotos];
      missao.fotos = missao.fotos.filter(f => f.id !== foto.id);
      if (!salvar()) { missao.fotos = anteriores; return; }
      try { await operarFoto('delete', foto.id); }
      catch { mensagem.textContent = 'A foto foi retirada da missão, mas não foi possível apagá-la do navegador.'; }
      if (edicao === missao.id) porId('fotosExameExistentes').textContent = `${missao.fotos.length} fotos anexadas.`;
    } else if (alvo.dataset.acao === 'remover') {
      if (!confirm(`Remover a missão "${missao.nome}"?`)) return;
      const anteriores = [...missoes];
      missoes = missoes.filter(m => m.id !== id);
      if (!salvar()) { missoes = anteriores; return; }
      if (missao.fotos?.length) await Promise.allSettled(missao.fotos.map(f => operarFoto('delete', f.id)));
      if (edicao === id) porId('cancelarEdicaoMissao').click();
    }
    renderizar();
  };
  porId('listaMissoes').addEventListener('click', agir);
  porId('listaEdicaoMissoes').addEventListener('click', agir);
  const data = new Date();
  porId('dataAtual').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(data);
  let vozAtiva = false;
  let ultimaVerificacaoVoz = Date.now();
  let tratamentoVoz = '';
  const avisosFalados = new Set();
  const falasEmCurso = new Set();
  let reconhecimento = null, escutaIniciada = false, escutaPronta = false, microfoneDisponivel = true;
  let reinicioEscuta = null, aguardandoPerguntaAte = 0, falasPendentes = 0, geracaoFala = 0;
  const estadoVoz = texto => { porId('estadoVoz').textContent = texto; };
  const atualizarBotaoVoz = () => {
    porId('botaoVoz').setAttribute('aria-pressed', String(vozAtiva));
    porId('botaoVoz').setAttribute('aria-label', vozAtiva ? 'Desativar lembretes e comandos da Voz Amiga' : 'Ativar lembretes e comandos da Voz Amiga');
    porId('botaoVoz').title = vozAtiva ? 'Diga Voz Amiga e faça uma pergunta ou comando. Clique para desligar.' : 'Ative os avisos de missões e os comandos de voz. Permita o microfone.';
    porId('botaoVoz').innerHTML = vozAtiva
      ? '🔊 Voz Amiga ativa<br><small>Lembretes e comandos · Clique para desligar</small>'
      : '🔊 Ativar Voz Amiga<br><small>Lembretes, perguntas e comandos</small>';
  };
  const falarLembrete = texto => {
    const geracao = geracaoFala;
    falasPendentes++;
    porId('estadoMicrofone').textContent = 'Voz Amiga falando. O microfone fica pausado durante a resposta.';
    if (reconhecimento && escutaPronta) { try { reconhecimento.abort(); } catch {} }
    const fala = new SpeechSynthesisUtterance(texto);
    falasEmCurso.add(fala);
    fala.lang = 'pt-BR'; fala.rate = 0.9;
    const vozes = speechSynthesis.getVoices?.() || [];
    const brasileira = vozes.find(v => /^pt[-_]BR$/i.test(v.lang));
    if (brasileira) fala.voice = brasileira;
    let encerrada = false, verificacaoFim;
    const iniciadaEm = Date.now();
    const encerrar = () => {
      if (encerrada) return;
      clearInterval(verificacaoFim); falasEmCurso.delete(fala);
      if (geracao !== geracaoFala) return;
      encerrada = true; falasPendentes = Math.max(0, falasPendentes - 1);
      if (!falasPendentes) {
        if (vozAtiva && escolhaConclusaoVoz) { escolhaConclusaoVoz.expira = Date.now() + 30000; aguardandoPerguntaAte = Date.now() + 30000; }
        if (vozAtiva && !microfoneDisponivel && !porId('estadoMicrofone').textContent.includes('continuam')) porId('estadoMicrofone').textContent = 'Comandos pelo microfone indisponíveis. Os lembretes continuam ativos.';
        agendarEscuta();
      }
    };
    fala.onend = encerrar;
    fala.onerror = evento => {
      encerrar();
      if (evento.error === 'canceled' || evento.error === 'interrupted') return;
      estadoVoz('Não foi possível reproduzir o aviso. Confira o áudio e desative e ative os lembretes novamente.');
    };
    verificacaoFim = setInterval(() => {
      if (geracao !== geracaoFala || (Date.now() - iniciadaEm > 1500 && !speechSynthesis.speaking && !speechSynthesis.pending)) encerrar();
    }, 1000);
    try { speechSynthesis.speak(fala); } catch { encerrar(); estadoVoz('Não foi possível reproduzir a voz.'); }
    return fala;
  };
  let geracaoLeituraAjuda = 0, lendoAjuda = false;
  const pararLeituraAjuda = () => {
    geracaoLeituraAjuda++;
    if (lendoAjuda && 'speechSynthesis' in window) speechSynthesis.cancel();
    lendoAjuda = false;
    porId('pararLeituraAjuda').disabled = true;
    porId('lerInformacoesAjuda').disabled = false;
    porId('estadoLeituraAjuda').textContent = 'Leitura parada.';
  };
  porId('pararLeituraAjuda').addEventListener('click', pararLeituraAjuda);
  porId('janelaAjuda').addEventListener('close', pararLeituraAjuda);
  document.addEventListener('vozamiga:conta-alterada', pararLeituraAjuda);
  porId('lerInformacoesAjuda').addEventListener('click', () => {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      porId('estadoLeituraAjuda').textContent = 'Leitura em voz indisponível neste navegador. Leia os assuntos abaixo.'; return;
    }
    pararLeituraAjuda(); lendoAjuda = true;
    const geracao = geracaoLeituraAjuda;
    const assuntos = [...document.querySelectorAll('#conteudoAjuda details')];
    porId('lerInformacoesAjuda').disabled = true; porId('pararLeituraAjuda').disabled = false;
    const lerAssunto = indice => {
      if (!lendoAjuda || geracao !== geracaoLeituraAjuda) return;
      if (indice >= assuntos.length) {
        lendoAjuda = false; porId('lerInformacoesAjuda').disabled = false; porId('pararLeituraAjuda').disabled = true;
        porId('estadoLeituraAjuda').textContent = 'Leitura concluída.'; return;
      }
      const assunto = assuntos[indice], titulo = assunto.querySelector('summary').textContent;
      porId('estadoLeituraAjuda').textContent = `Lendo ${indice + 1} de ${assuntos.length}: ${titulo}`;
      const fala = falarLembrete(titulo + '. ' + assunto.querySelector('p').textContent);
      const fim = fala.onend, erro = fala.onerror;
      fala.onend = evento => { fim?.(evento); lerAssunto(indice + 1); };
      fala.onerror = evento => {
        erro?.(evento);
        if (geracao !== geracaoLeituraAjuda) return;
        pararLeituraAjuda(); porId('estadoLeituraAjuda').textContent = 'A leitura foi interrompida. Confira o áudio e clique em Ler informações para tentar novamente.';
      };
    };
    lerAssunto(0);
  });
  document.addEventListener('vozamiga:ler-orientacao', evento => {
    if (typeof evento.detail === 'string') falarLembrete(evento.detail);
  });
  const horaPorExtenso = data => {
    const h = data.getHours(), m = data.getMinutes();
    const periodo = h < 6 ? 'da madrugada' : h < 12 ? 'da manhã' : h < 18 ? 'da tarde' : 'da noite';
    const hora = h === 0 ? 'meia-noite' : h === 12 ? 'meio-dia' : `${h > 12 ? h - 12 : h} ${h === 1 || h === 13 ? 'hora' : 'horas'}`;
    return `${hora}${m ? ` e ${m} ${m === 1 ? 'minuto' : 'minutos'}` : ''} ${periodo}`;
  };
  const conteudoVoz = m => {
    if (m.tipo === 'medicamento') return `tomar seu medicamento, ${m.medicamento}, na dosagem cadastrada: ${m.dosagem}`;
    if (m.tipo === 'exames') return `realizar seu exame: ${m.exame || m.nome}`;
    if (m.tipo === 'agua') return `beber água. ${m.detalhe || ''}`;
    if (m.tipo === 'exercicio') return `fazer seus exercícios. ${m.detalhe || ''}`;
    if (m.tipo === 'caminhada') return `fazer sua caminhada. ${m.detalhe || ''}`;
    return `${m.nome}${m.detalhe ? `. ${m.detalhe}` : ''}`;
  };
  let escolhaConclusaoVoz = null;
  const concluirMissaoPorVoz = m => {
    if (!m || !ocorreEm(m, hojeISO())) return 'Essa missão não está programada para hoje.';
    if (concluidas.includes(m.id)) return `A missão ${nomeExibido(m)}, das ${m.hora}, já está concluída. Nenhum ponto foi adicionado novamente.`;
    const anteriores = [...concluidas], pontosAnteriores = pontosConcluidos[m.id];
    concluidas = [...concluidas, m.id]; pontosConcluidos[m.id] = pontosAoConcluir(m);
    if (!salvar()) {
      concluidas = anteriores;
      if (pontosAnteriores === undefined) delete pontosConcluidos[m.id]; else pontosConcluidos[m.id] = pontosAnteriores;
      return 'Não foi possível salvar a conclusão. A missão continua pendente. Confira o armazenamento do navegador.';
    }
    renderizar();
    return `Missão ${nomeExibido(m)}, das ${m.hora}, marcada como concluída. Você ganhou ${formatarPontos(pontosConcluidos[m.id])} pontos.${m.tipo === 'exames' ? ' A conclusão foi registrada sem novas fotos.' : ''}`;
  };
  const identificarConclusaoVoz = (texto, idsPermitidos = null) => {
    const frase = normalizar(texto);
    if (/\b(?:amanha|ontem)\b/.test(frase)) return 'Por voz, posso registrar apenas as missões programadas para hoje. Nenhuma missão foi alterada.';
    if (/\b(?:nao|nunca|ainda nao|se|quando)\b/.test(frase)) return 'Nenhuma missão foi alterada. Para registrar uma conclusão, diga: Voz Amiga, concluí a missão, seguido do nome e, se necessário, do horário.';
    const todas = ordenadas();
    let opcoes = idsPermitidos ? todas.filter(m => idsPermitidos.includes(m.id)) : todas;
    const numero = frase.match(/\bmissao\s*(?:numero\s*)?(\d+)\b/);
    if (numero) opcoes = opcoes.filter(m => m.id === todas[Number(numero[1]) - 1]?.id);
    const horario = frase.match(/\b(?:as|das|horario(?: de)?)\s*(\d{1,2})(?::(\d{2})|\s*h(?:oras)?(?:\s*(\d{1,2}))?)?/);
    if (horario) {
      const hora = `${horario[1].padStart(2,'0')}:${(horario[2] || horario[3] || '00').padStart(2,'0')}`;
      opcoes = opcoes.filter(m => m.hora === hora);
    }
    const tipo = /medicamento|remedio|medicacao|tomei/.test(frase) ? 'medicamento'
      : /exercicio/.test(frase) ? 'exercicio' : /agua|bebi/.test(frase) ? 'agua'
      : /caminha|caminhei/.test(frase) ? 'caminhada' : /exame/.test(frase) ? 'exames' : null;
    if (tipo) opcoes = opcoes.filter(m => m.tipo === tipo);
    const ignorar = new Set('eu ja a o as os de da do das dos e em um uma meu minha meus minhas essa esta missao missoes atividade conclui concluido concluida concluir terminei terminar finalizei finalizada fiz fazer completei realizar realizei tomei tomar bebi beber marque marcar como foi hoje numero horario horas hora medicamento medicamentos remedio remedios medicacao exercicio exercicios agua caminhada caminhar exame exames por favor'.split(' '));
    const palavras = frase.replace(/[^a-z\s]/g,' ').split(/\s+/).filter(t => t && !ignorar.has(t));
    const pontuar = m => {
      const campos = normalizar([m.nome,m.medicamento,m.detalhe,m.exame].filter(Boolean).join(' '));
      return palavras.filter(palavra => campos.split(/[^a-z]+/).some(t => t === palavra || (t === 'exercicios' && palavra === 'exercicio'))).length;
    };
    const pontuacoes = opcoes.map(m => ({m,score:pontuar(m)}));
    const maior = Math.max(0,...pontuacoes.map(i=>i.score));
    if (maior) opcoes = pontuacoes.filter(i=>i.score===maior).map(i=>i.m);
    else if ((tipo && palavras.length) || (!tipo && !numero && !horario && !idsPermitidos)) opcoes = [];
    if (!opcoes.length) { escolhaConclusaoVoz = null; return 'Não identifiquei essa missão entre as atividades de hoje. Diga o nome que aparece no cartão ou o número da missão.'; }
    const pendentesCorrespondentes = opcoes.filter(m => !concluidas.includes(m.id));
    if (pendentesCorrespondentes.length) opcoes = pendentesCorrespondentes;
    else if (opcoes.length > 1) {
      escolhaConclusaoVoz = null;
      return 'As missões correspondentes de hoje já estão concluídas. Nenhum ponto foi adicionado novamente.';
    }
    if (opcoes.length > 1) {
      escolhaConclusaoVoz = {ids:opcoes.map(m=>m.id),dono,dia:hojeISO(),expira:Date.now()+30000};
      aguardandoPerguntaAte = Date.now()+30000;
      return `Encontrei mais de uma missão: ${opcoes.map(m=>`${nomeExibido(m)}${m.medicamento ? `, ${m.medicamento}` : ''}, das ${m.hora}`).join('. ')}. Qual você concluiu? Diga o nome ou o horário, por exemplo, das 21 horas.`;
    }
    escolhaConclusaoVoz = null;
    return concluirMissaoPorVoz(opcoes[0]);
  };
  const responderPergunta = pergunta => {
    if (/preciso de ajuda|emerg[eê]ncia|socorro/i.test(pergunta)) {
      document.dispatchEvent(new Event('vozamiga:emergencia-abrir'));
      return 'Abri Emergência. Permita a localização para registrar o alerta aos vinculados. Você também pode ligar ou abrir o WhatsApp dos seus contatos.';
    }
    atualizarDia();
    const q = normalizar(pergunta).replace(/[^a-z0-9\s]/g, ' ');
    if (/\b(abrir|abra|abre|mostre|mostrar)\b/.test(q)) {
      let id = /rede.*apoio/.test(q) ? 'abrirRedeApoio' : /ajuda/.test(q) ? 'abrirAjuda' : /recompensa/.test(q) ? 'abrirRecompensas' : /familia/.test(q) ? 'abrirFamilia' : '';
      if (id) {
        const dialogos = {abrirRedeApoio:'janelaRedeApoio',abrirAjuda:'janelaAjuda',abrirRecompensas:'janelaRecompensas',abrirFamilia:'janelaFamilia'};
        if (!porId(dialogos[id]).open) porId(id).click();
        return id === 'abrirRedeApoio' ? 'Abri sua Rede de Apoio. Veja seus vínculos, pedidos e respostas.' : id === 'abrirAjuda' ? 'Abri Ajuda. Use Ler informações para ouvir as orientações.' : id === 'abrirRecompensas' ? 'Abri suas recompensas e combinados.' : 'Abri Minha Família.';
      }
    }
    if (/punicao/.test(q)) {
      const r = proximaRecompensa();
      return r?.punicao ? `A punição combinada para a recompensa ${tituloRecompensa(r.nome)} é: ${r.punicao}.` : 'Não há punição cadastrada para a próxima recompensa.';
    }
    if (/quem/.test(q) && /recompensa/.test(q)) {
      const r = proximaRecompensa();
      return r?.responsavel?.nome ? `${r.responsavel.nome} vai oferecer sua recompensa ${tituloRecompensa(r.nome)}.` : 'O responsável pela próxima recompensa ainda não foi escolhido.';
    }
    const declaracao = /\b(?:conclui|terminei|finalizei|completei|realizei|tomei|bebi|caminhei|fiz|marque|marcar|concluir)\b/.test(q) && !/\b(?:quantas|quantos|quais|como|posso)\b/.test(q);
    if (escolhaConclusaoVoz) {
      const escolha = escolhaConclusaoVoz;
      if (escolha.dono !== dono || escolha.dia !== hojeISO() || escolha.expira < Date.now()) escolhaConclusaoVoz = null;
      else if (/\b(?:cancelar|cancele|cancela|desistir)\b/.test(q)) { escolhaConclusaoVoz = null; return 'Conclusão por voz cancelada. Nenhuma missão foi alterada.'; }
      else if (declaracao || /\b(?:as|das|horario|missao|numero)\b/.test(q) || !/\b(?:quantas|quantos|qual|que|quando)\b/.test(q)) return identificarConclusaoVoz(pergunta, escolha.ids);
      else escolhaConclusaoVoz = null;
    }
    if (declaracao) return identificarConclusaoVoz(pergunta);
    if (/falta|faltam|restam|resta/.test(q) && /ponto|recompensa|meta/.test(q)) {
      const r = proximaRecompensa();
      if (!r) return 'Você ainda não cadastrou uma recompensa futura.';
      const faltam = Math.max(0, r.pontos - resumoPontosPlanejados(r.data).acumulados);
      return faltam ? `Faltam ${formatarPontos(faltam)} pontos para sua recompensa ${tituloRecompensa(r.nome)}.` : `Você já alcançou os pontos necessários para sua recompensa ${tituloRecompensa(r.nome)}.`;
    }
    const hoje = ordenadas(), pendentes = hoje.filter(m => !concluidas.includes(m.id));
    const horarioAtual = new Date();
    const minutosAgora = horarioAtual.getHours() * 60 + horarioAtual.getMinutes();
    const minutosDe = m => Number(m.hora.slice(0, 2)) * 60 + Number(m.hora.slice(3));
    const resumo = m => `${conteudoVoz(m)}, às ${m.hora}`;
    if (/que horas|qual.*horario.*atual|hora atual/.test(q)) return `Agora são ${horaPorExtenso(horarioAtual)}.`;
    if (/que dia|qual.*data|data de hoje/.test(q)) return `Hoje é ${porId('dataAtual').textContent}, de ${horarioAtual.getFullYear()}.`;
    if (/medicamento|remedio|medicacao/.test(q)) {
      const lista = pendentes.filter(m => m.tipo === 'medicamento');
      const futuras = [];
      for (let offset = 0; offset <= 14; offset++) {
        const dia = somarDias(hojeISO(), offset);
        for (const m of missoes.filter(m => m.tipo === 'medicamento' && ocorreEm(m, dia))) {
          if (offset === 0 && (concluidas.includes(m.id) || minutosDe(m) < minutosAgora)) continue;
          futuras.push({ m, dia });
        }
      }
      futuras.sort((a,b) => a.dia.localeCompare(b.dia) || a.m.hora.localeCompare(b.m.hora));
      const proximo = futuras[0];
      const atrasado = lista.filter(m => minutosDe(m) < minutosAgora)[0];
      const texto = proximo ? `Seu próximo medicamento cadastrado é ${resumo(proximo.m)}, ${proximo.dia === hojeISO() ? 'hoje' : `em ${formatarDia(proximo.dia)}`}.` : 'Não há próximo medicamento pendente no planejamento.';
      return texto + (atrasado ? ` Há também um registro pendente das ${atrasado.hora}: ${atrasado.medicamento}. Confira se já tomou antes de marcar a conclusão; não repita a dose por causa deste aviso.` : '');
    }
    if (/exercicio|caminhada|caminhar/.test(q)) {
      const atividades = hoje.filter(m => ['exercicio','caminhada'].includes(m.tipo));
      return atividades.length ? `Suas atividades de hoje: ${atividades.map(m => `${resumo(m)}${concluidas.includes(m.id) ? ', já concluída' : ', pendente'}`).join('. ')}.` : 'Não há exercícios ou caminhadas cadastrados para hoje.';
    }
    if (/exame/.test(q)) {
      const exames = hoje.filter(m => m.tipo === 'exames');
      return exames.length ? `Seus exames de hoje: ${exames.map(resumo).join('. ')}.` : 'Não há exames cadastrados para hoje.';
    }
    if (/ponto|pontuacao/.test(q)) return `Você conquistou ${porId('pontos').textContent} pontos hoje.${proximaRecompensa() ? ` ${porId('textoPontosAcumulados').textContent} acumulados para a próxima recompensa.` : ' Você ainda não cadastrou uma recompensa futura.'}`;
    if (/recompensa|meta/.test(q)) {
      const r = proximaRecompensa();
      return r ? `Sua próxima recompensa é ${tituloRecompensa(r.nome)}, em ${formatarDia(r.data)}. ${porId('pontosFaltantes').textContent}.` : 'Você ainda não cadastrou uma recompensa futura.';
    }
    if (/atrasad|atraso/.test(q)) {
      const atrasadas = pendentes.filter(m => minutosDe(m) < minutosAgora);
      return atrasadas.length ? `Há ${atrasadas.length} missões em atraso: ${atrasadas.map(resumo).join('. ')}.` : 'Não há missões em atraso hoje.';
    }
    if (/concluid|terminei|finaliz/.test(q)) return `Você concluiu ${hoje.length - pendentes.length} de ${hoje.length} missões de hoje.`;
    if (/proxim.*missao|proxim.*atividade/.test(q)) {
      const proximas = [...pendentes].sort((a,b) => Number(minutosDe(a) < minutosAgora) - Number(minutosDe(b) < minutosAgora) || a.hora.localeCompare(b.hora));
      return proximas.length ? `Sua próxima missão pendente é ${resumo(proximas[0])}.${minutosDe(proximas[0]) < minutosAgora ? ' O horário cadastrado já passou.' : ''}` : 'Você não tem missões pendentes para hoje.';
    }
    if (/miss|atividade|pendente|rotina/.test(q)) return pendentes.length ? `Você tem ${pendentes.length} ${pendentes.length === 1 ? 'missão pendente' : 'missões pendentes'} hoje: ${pendentes.map(resumo).join('. ')}.` : 'Você não tem missões pendentes hoje. Parabéns!';
    if (/familia|familiar|cuidador|apoio/.test(q)) return `${porId('resumoRedeApoio').textContent}. ${porId('detalheRedeApoio').textContent}`;
    return 'Posso informar a hora, a data, suas missões pendentes e concluídas, medicamentos cadastrados, exercícios, exames, pontos, recompensas e sua rede de apoio. Diga Voz Amiga e faça uma dessas perguntas.';
  };
  const receberComando = texto => {
    if (!vozAtiva || falasPendentes) return;
    const frase = normalizar(texto);
    const chamada = /\b(?:voz\s*(?:a\s*)?amiga|vos\s*amiga)\b/.exec(frase);
    let pergunta;
    if (chamada) {
      pergunta = frase.slice(chamada.index + chamada[0].length).trim();
      aguardandoPerguntaAte = Date.now() + 30000;
      if (!pergunta.replace(/[^a-z0-9]/g, '')) {
        const resposta = `${nomeUsuarioVoz ? `${nomeUsuarioVoz}, ` : ''}estou ouvindo. Qual é sua pergunta?`;
        estadoVoz(resposta); falarLembrete(resposta); return;
      }
    } else {
      if (Date.now() > aguardandoPerguntaAte) return;
      pergunta = frase;
    }
    aguardandoPerguntaAte = 0;
    const resposta = responderPergunta(pergunta);
    estadoVoz(resposta); falarLembrete(resposta);
  };
  const agendarEscuta = () => {
    clearTimeout(reinicioEscuta);
    if (!vozAtiva || !microfoneDisponivel || falasPendentes) return;
    reinicioEscuta = setTimeout(iniciarEscuta, 600);
  };
  const pararEscuta = () => {
    clearTimeout(reinicioEscuta); aguardandoPerguntaAte = 0; escolhaConclusaoVoz = null;
    const anterior = reconhecimento; reconhecimento = null; escutaIniciada = false; escutaPronta = false;
    porId('estadoMicrofone').textContent = 'Microfone desligado.';
    try { anterior?.abort(); } catch {}
  };
  const iniciarEscuta = () => {
    if (!vozAtiva || !microfoneDisponivel || falasPendentes || escutaIniciada) return;
    const Tipo = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Tipo) { microfoneDisponivel = false; porId('estadoMicrofone').textContent = 'Comandos de voz indisponíveis neste navegador. Lembretes continuam ativos.'; estadoVoz('Lembretes ativos. Este navegador não oferece comandos pelo microfone.'); return; }
    if (!reconhecimento) {
      const r = new Tipo(); reconhecimento = r;
      r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true;
      r.onstart = () => { if (reconhecimento === r) { escutaIniciada = true; escutaPronta = true; porId('estadoMicrofone').textContent = Date.now() <= aguardandoPerguntaAte ? 'Microfone ativo. Faça sua pergunta.' : 'Microfone ativo. Diga Voz Amiga e faça sua pergunta.'; if (falasPendentes || !vozAtiva) r.abort(); } };
      r.onresult = evento => {
        if (reconhecimento !== r || !vozAtiva || falasPendentes) return;
        for (let i = evento.resultIndex || 0; i < evento.results.length; i++) {
          const transcricao = evento.results[i][0].transcript;
          porId('textoOuvidoVoz').textContent = `Ouvi: ${transcricao}`;
          if (evento.results[i].isFinal) receberComando(transcricao);
        }
      };
      r.onerror = evento => {
        if (reconhecimento !== r) return;
        if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(evento.error)) {
          microfoneDisponivel = false;
          const motivos = { 'not-allowed': 'Permissão do microfone bloqueada. Permita o microfone nas configurações deste endereço.', 'service-not-allowed': 'O navegador bloqueou o serviço de reconhecimento de fala.', 'audio-capture': 'Não foi encontrado um microfone disponível. Confira o dispositivo de entrada.', network: 'O serviço de reconhecimento de fala está sem conexão. Confira a internet.' };
          porId('estadoMicrofone').textContent = `${motivos[evento.error]} Os lembretes continuam ativos. Clique em Ouvir pergunta agora para tentar novamente.`;
          estadoVoz(evento.error === 'network' ? 'Lembretes ativos. O reconhecimento de voz está sem conexão. Desative e ative novamente para tentar.' : 'Lembretes ativos. Permita o microfone no navegador e desative e ative novamente para conversar.');
        }
      };
      r.onend = () => { if (reconhecimento !== r) return; escutaIniciada = false; escutaPronta = false; reconhecimento = null; agendarEscuta(); };
    }
    try { escutaIniciada = true; escutaPronta = false; reconhecimento.start(); }
    catch (erro) {
      escutaIniciada = false; escutaPronta = false; microfoneDisponivel = false;
      porId('estadoMicrofone').textContent = `Não foi possível iniciar o reconhecimento (${erro.name || 'erro'}). Clique em Ouvir pergunta agora para tentar novamente.`;
    }
  };
  const verificarLembretes = () => {
    if (!vozAtiva) return;
    atualizarDia();
    const agora = new Date(), instante = agora.getTime();
    // Recupera atrasos breves do temporizador sem narrar toda a rotina antiga.
    const intervalo=instante-ultimaVerificacaoVoz;
    if(intervalo>120000 && missoesHoje().some(m=>!concluidas.includes(m.id) && atrasoEmMinutos(m)>0)){
      const aviso='O aplicativo ficou inativo. Há atividades pendentes; confira a lista de hoje antes de registrar conclusões.';
      estadoVoz(aviso);falarLembrete(aviso);
    }
    const desde = Math.max(ultimaVerificacaoVoz, instante - 120000);
    ultimaVerificacaoVoz = instante;
    for (const m of missoesHoje()) {
      if (concluidas.includes(m.id)) continue;
      const [h, minuto] = m.hora.split(':').map(Number);
      const previsto = new Date(agora); previsto.setHours(h, minuto, 0, 0);
      if (previsto.getTime() > instante || previsto.getTime() < desde) continue;
      const chave = `vozAmiga:aviso:${dono}:${hojeISO()}:${m.id}:${m.hora}`;
      let registrado = avisosFalados.has(chave);
      try { registrado ||= sessionStorage.getItem(chave) === '1'; } catch { /* Mantém controle em memória. */ }
      if (registrado) continue;
      avisosFalados.add(chave);
      try { sessionStorage.setItem(chave, '1'); } catch { /* Sem persistência entre recargas. */ }
      const pessoa = nomeUsuarioVoz ? `${tratamentoVoz}${nomeUsuarioVoz}, ` : 'Olá, ';
      const texto = `${pessoa}agora são ${horaPorExtenso(agora)}. ${instante - previsto.getTime() >= 60000 ? `Lembrete da missão das ${m.hora}.` : 'Está no horário de'} ${conteudoVoz(m)}.`;
      estadoVoz(texto);
      falarLembrete(texto);
    }
  };
  porId('botaoVoz').addEventListener('click', () => {
    if (!('speechSynthesis' in window)) { estadoVoz('Este navegador não oferece leitura em voz alta.'); alert('Este navegador não oferece leitura em voz alta.'); return; }
    vozAtiva = !vozAtiva;
    pararEscuta(); geracaoFala++; falasPendentes = 0;
    speechSynthesis.cancel();
    atualizarBotaoVoz();
    if (!vozAtiva) { estadoVoz('Lembretes por voz desativados.'); return; }
    microfoneDisponivel = true;
    porId('estadoMicrofone').textContent = 'Solicitando microfone. Permita o acesso se o navegador perguntar.';
    iniciarEscuta();
    ultimaVerificacaoVoz = new Date().setSeconds(0, 0);
    estadoVoz('Lembretes por voz ativados. Mantenha o aplicativo aberto e o áudio ligado.');
    // Aguarde a permissão e a escuta, sem interrompê-las com uma fala de ativação.
    verificarLembretes();
  });
  porId('ouvirPerguntaVoz').addEventListener('click', () => {
    if (!('speechSynthesis' in window)) { estadoVoz('Este navegador não oferece respostas em voz alta.'); return; }
    pararEscuta(); geracaoFala++; falasPendentes = 0;
    speechSynthesis.cancel();
    vozAtiva = true; microfoneDisponivel = true; atualizarBotaoVoz();
    ultimaVerificacaoVoz = new Date().setSeconds(0, 0);
    aguardandoPerguntaAte = Date.now() + 60000;
    porId('textoOuvidoVoz').textContent = '';
    porId('estadoMicrofone').textContent = 'Solicitando microfone. Faça sua pergunta quando aparecer Microfone ativo.';
    iniciarEscuta();
  });
  setInterval(verificarLembretes, 1000);
  document.addEventListener('visibilitychange', verificarLembretes);
  atualizarBotaoVoz();
  document.addEventListener('vozamiga:conta-alterada', evento => {
    if (janelaConcluirExame.open) janelaConcluirExame.close();
    pararEscuta(); geracaoFala++; falasPendentes = 0;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    porId('textoOuvidoVoz').textContent = '';
    vozAtiva = false; atualizarBotaoVoz();
    estadoVoz('Ative a Voz Amiga para usar lembretes e comandos. Mantenha o aplicativo aberto e o áudio ligado.');
    tratamentoVoz = evento.detail?.sexo === 'Masculino' ? 'Senhor ' : evento.detail?.sexo === 'Feminino' ? 'Senhora ' : '';
    dono = evento.detail?.id || 'visitante';
    if(bauMimo.open)bauMimo.close(); mimoExibido=null; mimosAbertos=new Set(); mimosAdiados=new Set();
    mimos=[];perfilMimos=evento.detail||null;consultaMimos++;
    porId('mimosRecebidos').hidden=true;porId('listaMimos').replaceChildren();
    atualizarMimos();
    consultaFamiliaRecompensa++; familiaresRecompensa = [];
    seletorResponsavel.replaceChildren(new Option('Sem familiar ou cuidador vinculado', ''));
    porId('orientacaoResponsavelRecompensa').textContent = 'Vincule um familiar ou cuidador em Minha Família para escolhê-lo aqui.';
    nomeUsuarioVoz = evento.detail?.apelido?.trim() || evento.detail?.nome?.trim().split(/\s+/)[0] || '';
    diaCarregado = chaveHoje();
    carregarEstado();
    edicao = null;
    porId('salvarNovaMissao').disabled = false;
    formulario.reset(); ajustarDatas(); atualizarCampos();
    porId('fotosExameExistentes').hidden = true;
    porId('salvarNovaMissao').textContent = 'Adicionar missão';
    porId('cancelarEdicaoMissao').hidden = true;
    mensagem.textContent = '';
    limparEdicaoRecompensa();
    porId('mensagemRecompensa').textContent = '';
    renderizar();
  });
  document.addEventListener('visibilitychange', atualizarDia);
  setInterval(atualizarDia, 60000);
  window.addEventListener('storage', evento => {
    if (evento.key !== chaveEstado()) return;
    if (janelaConcluirExame.open) janelaConcluirExame.close();
    edicao = null; formulario.reset(); ajustarDatas(); atualizarCampos();
    porId('salvarNovaMissao').textContent = 'Adicionar missão'; porId('cancelarEdicaoMissao').hidden = true;
    carregarEstado(); limparEdicaoRecompensa(); renderizar();
    mensagem.textContent = 'Dados atualizados em outra aba. Revise antes de editar.';
  });
  const bauMimo=porId('janelaBauMimo');
  let mimoExibido=null, mimosAbertos=new Set(), mimosAdiados=new Set();
  const chaveMimosAbertos=()=>`vozAmiga:mimosAbertos:${perfilMimos.id}`;
  function renderizarHistoricoMimos() {
    const lista=porId('listaMimos'); lista.replaceChildren();
    mimos.slice(-5).reverse().forEach(m=>{
      if(!mimosAbertos.has(m.id)){
        const botao=elemento('button','','Abrir mimo recebido');
        botao.type='button';botao.onclick=()=>mostrarBau(m);
        lista.append(botao);return;
      }
      lista.append(elemento('p','',`${m.nome}: +${m.pontos} pontos · ${new Date(m.criadoEm).toLocaleString('pt-BR')}${m.mensagem?' · '+m.mensagem:''}`));
    });
  }
  function mostrarBau(mimo) {
    if(!mimo || document.hidden || document.querySelector('dialog[open]'))return;
    mimoExibido=mimo;
    porId('abrirBauMimo').hidden=false;
    porId('detalhesBauMimo').hidden=true;
    bauMimo.showModal();
  }
  function mostrarProximoMimo(){
    mostrarBau(mimos.find(m=>!mimosAbertos.has(m.id)&&!mimosAdiados.has(m.id)));
  }
  porId('abrirBauMimo').onclick=()=>{
    const m=mimoExibido;if(!m)return;
    mimosAbertos.add(m.id);
    try{localStorage.setItem(chaveMimosAbertos(),JSON.stringify([...mimosAbertos]));}catch{}
    porId('pontosBauMimo').textContent=`+${formatarPontos(m.pontos)} ${m.pontos===1?'ponto':'pontos'}!`;
    porId('remetenteBauMimo').textContent=`Enviado por ${m.nome}`;
    porId('mensagemBauMimo').textContent=m.mensagem||'';
    porId('detalhesBauMimo').hidden=false;
    porId('pontosBauMimo').focus();
    porId('abrirBauMimo').hidden=true;
    renderizarHistoricoMimos();
  };
  function adiarBau(){
    if(mimoExibido&&!mimosAbertos.has(mimoExibido.id))mimosAdiados.add(mimoExibido.id);
  }
  porId('fecharBauMimo').onclick=()=>{adiarBau();bauMimo.close();};
  bauMimo.addEventListener('cancel',adiarBau);
  document.addEventListener('close',mostrarProximoMimo,true);
  async function atualizarMimos() {
    if(perfilMimos?.papel!=='usuario')return;
    const g=consultaMimos;
    try {
      const r=await fetch('/api/mimos',{credentials:'same-origin'});
      if(!r.ok)return; const d=await r.json();if(g!==consultaMimos)return;
      try {for(const id of JSON.parse(localStorage.getItem(chaveMimosAbertos())||'[]'))mimosAbertos.add(id);}catch{}
      if(JSON.stringify(mimos)===JSON.stringify(d.mimos)){mostrarProximoMimo();return;}
      mimos=d.mimos;
      porId('mimosRecebidos').hidden=!mimos.length;
      porId('totalMimos').textContent=`${mimos.reduce((s,m)=>s+m.pontos,0)} pontos extras recebidos. Eles contam para suas recompensas.`;
      renderizarHistoricoMimos();
      mostrarProximoMimo();
      renderizar();
    } catch { /* O saldo já carregado permanece durante uma falha temporária. */ }
  }
  setInterval(atualizarMimos,10000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizarMimos();});
  document.addEventListener('vozamiga:estado-remoto',()=>{if(janelaConcluirExame.open)janelaConcluirExame.close();carregarEstado();edicao=null;formulario.reset();porId('salvarNovaMissao').disabled=false;porId('salvarNovaMissao').textContent='Adicionar missão';porId('cancelarEdicaoMissao').hidden=true;porId('fotosExameExistentes').hidden=true;ajustarDatas();atualizarCampos();limparEdicaoRecompensa();renderizar();});
  const fotosMigradas=new Set();
  document.addEventListener('vozamiga:migrar-fotos',()=>{for(const m of missoes)for(const f of m.fotos||[]){if(fotosMigradas.has(f.id))continue;fotosMigradas.add(f.id);operarFoto('get',f.id).catch(()=>fotosMigradas.delete(f.id));}});
  carregarEstado();
  ajustarDatas();
  renderizar();
})();
