/* =========================================================
   MISSÕES — altere título, horário, pontos e ícone aqui
   ========================================================= */
const missoes = [
  { id: "medicamento", icone: "💊", titulo: "Tomar medicamento", horario: "08:00", pontos: 20 },
  { id: "agua", icone: "💧", titulo: "Beber água", horario: "10:00", pontos: 5 },
  { id: "caminhada", icone: "👟", titulo: "Caminhar", horario: "15:00", pontos: 15 },
  { id: "exercicio", icone: "🏋️", titulo: "Fazer exercício", horario: "17:00", pontos: 20 },
  { id: "jantar", icone: "🥗", titulo: "Jantar", horario: "19:00", pontos: 10 }
];

const META_DE_PONTOS = 70;
const chaveArmazenamento = "vozAmigaMissoesConcluidas";

// A primeira missão começa concluída para o aplicativo abrir com 20 pontos.
let concluidas = JSON.parse(localStorage.getItem(chaveArmazenamento) || '["medicamento"]');

const pegar = (id) => document.getElementById(id);

function mostrarMensagem(texto) {
  const toast = pegar("toast");
  toast.textContent = texto;
  toast.classList.add("mostrar");
  setTimeout(() => toast.classList.remove("mostrar"), 2500);
}

function criarCartoesDasMissoes() {
  pegar("listaMissoes").innerHTML = missoes.map((missao, indice) => {
    const concluida = concluidas.includes(missao.id);

    return `
      <article class="missao ${concluida ? "concluida" : ""}">
        <div class="numero">${indice + 1}</div>
        <div class="icone-missao">${missao.icone}</div>
        <h3>${missao.titulo}</h3>
        <div class="horario">${missao.horario}</div>
        <button class="concluir" data-id="${missao.id}">
          ${concluida ? "✓ Concluída" : "Concluir"}
        </button>
        <div class="pontos-missao">+${missao.pontos} pts</div>
      </article>
    `;
  }).join("");

  document.querySelectorAll(".concluir").forEach((botao) => {
    botao.addEventListener("click", () => alternarMissao(botao.dataset.id));
  });

  atualizarPainel();
}

function alternarMissao(id) {
  if (concluidas.includes(id)) {
    concluidas = concluidas.filter((item) => item !== id);
    mostrarMensagem("Missão marcada como pendente.");
  } else {
    concluidas.push(id);
    mostrarMensagem("Muito bem! Missão concluída. ⭐");
  }

  localStorage.setItem(chaveArmazenamento, JSON.stringify(concluidas));
  criarCartoesDasMissoes();
}

function atualizarPainel() {
  const pontos = missoes
    .filter((missao) => concluidas.includes(missao.id))
    .reduce((total, missao) => total + missao.pontos, 0);

  const restantes = missoes.length - concluidas.length;
  const porcentagem = (concluidas.length / missoes.length) * 100;

  pegar("pontos").textContent = pontos;
  pegar("quantidadeConcluida").textContent = `${concluidas.length} de ${missoes.length} concluídas`;
  pegar("progresso").style.width = `${porcentagem}%`;
  pegar("quantidadeRestante").textContent = `${restantes} ${restantes === 1 ? "atividade" : "atividades"}`;
  pegar("contadorMissoes").textContent = `${restantes} ${restantes === 1 ? "missão restante" : "missões restantes"}`;
  pegar("textoRecompensa").textContent = pontos >= META_DE_PONTOS
    ? "Recompensa liberada!"
    : `Faltam ${META_DE_PONTOS - pontos} pontos para desbloquear!`;
  pegar("situacaoApoio").textContent = restantes === 0
    ? "Rotina concluída. Parabéns!"
    : "Tudo tranquilo por aqui";
}

function falar(texto) {
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const mensagem = new SpeechSynthesisUtterance(texto);
    mensagem.lang = "pt-BR";
    speechSynthesis.speak(mensagem);
  }
}

function informarProximaMissao() {
  const proxima = missoes.find((missao) => !concluidas.includes(missao.id));
  falar(proxima
    ? `Sua próxima missão é ${proxima.titulo}, às ${proxima.horario}.`
    : "Todas as missões foram concluídas. Parabéns!");
}

// Data atual no banner.
pegar("dataAtual").textContent = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long"
}).format(new Date());

// Botão de voz.
pegar("botaoVoz").addEventListener("click", informarProximaMissao);

// Janela de emergência.
const janelaEmergencia = pegar("janelaEmergencia");
pegar("botaoEmergencia").addEventListener("click", () => janelaEmergencia.showModal());
pegar("fecharEmergencia").addEventListener("click", () => janelaEmergencia.close());
pegar("avisarFamilia").addEventListener("click", () => {
  janelaEmergencia.close();
  mostrarMensagem("Ana foi avisada e entrará em contato.");
});

criarCartoesDasMissoes();
