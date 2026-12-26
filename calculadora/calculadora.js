/**
 * CALCULADORA — "Quanto custa criar um aplicativo?"
 * Recriação da calculadora original (2016), sem dependências externas.
 *
 * Modelo de cálculo (idêntico ao original):
 *   1. A primeira pergunta define o VALOR/HORA (qualidade desejada).
 *   2. As demais somam HORAS de desenvolvimento.
 *   3. Preço estimado = horas × valor/hora.
 *
 * As taxas em BRL preservam os valores da versão original
 * (€60 / €40 / €20 por hora, convertidos a R$ 3,40).
 *
 * Ao mudar taxas, horas ou textos daqui, atualize também em index.html:
 * a primeira pergunta (já vem no HTML), as duas tabelas e o FAQ.
 *
 * Menu, rodapé e vídeos ficam em /assets/js/pagina.js; o envio do formulário,
 * em /assets/js/contato.js.
 */
(function () {
  'use strict';

  const RATES = { alta: 204, media: 136, baixa: 68 };

  /** Primeira pergunta: `rate`. Demais perguntas: `hours`, somadas ao total. */
  const QUESTIONS = [
    {
      id: 'qualidade',
      text: 'Que nível de qualidade você procura?',
      hint: 'A resposta define o valor/hora da estimativa.',
      options: [
        { label: 'Ótima qualidade', note: 'Time sênior, código e design refinados', rate: RATES.alta },
        { label: 'Equilíbrio entre qualidade e preço', note: 'A escolha mais comum', rate: RATES.media },
        { label: 'O básico para validar a ideia', note: 'Versão enxuta (MVP), sem refinamento', rate: RATES.baixa },
      ],
    },
    {
      id: 'plataforma',
      text: 'De que tipo de aplicativo você precisa?',
      options: [
        { label: 'Android', hours: 60 },
        { label: 'iPhone', hours: 60 },
        { label: 'Aplicativo web (PWA)', note: 'Abre no navegador, sem loja', hours: 60 },
        { label: 'Android e iPhone', hours: 100 },
      ],
    },
    {
      id: 'design',
      text: 'Como deve ser o design do aplicativo?',
      options: [
        { label: 'Interface simples', note: 'Componentes padrão da plataforma', hours: 40 },
        { label: 'Interface personalizada', note: 'Identidade visual própria, do zero', hours: 120 },
        { label: 'Interface semelhante à web', note: 'Adaptação de um site existente', hours: 80 },
        { label: 'Já tenho o layout pronto', note: 'Só falta desenvolver', hours: 0 },
      ],
    },
    {
      id: 'monetizacao',
      text: 'Como o aplicativo vai gerar receita?',
      options: [
        { label: 'Gratuito, com publicidade', hours: 5 },
        { label: 'Aplicativo pago', hours: 5 },
        { label: 'Compras dentro do aplicativo', hours: 40 },
        { label: 'Outro modelo ou ainda não sei', hours: 10 },
      ],
    },
    {
      id: 'login',
      text: 'O aplicativo precisa de login?',
      options: [
        { label: 'Sim, com redes sociais e e-mail', hours: 40 },
        { label: 'Sim, apenas com e-mail', hours: 25 },
        { label: 'Não precisa de login', hours: 0 },
        { label: 'Ainda não sei', hours: 20 },
      ],
    },
    {
      id: 'website',
      text: 'O aplicativo deve se integrar a um site?',
      options: [
        { label: 'Sim', hours: 40 },
        { label: 'Não', hours: 0 },
        { label: 'Ainda não sei', hours: 20 },
      ],
    },
    {
      id: 'perfil',
      text: 'Cada usuário terá um perfil próprio?',
      options: [
        { label: 'Sim', hours: 40 },
        { label: 'Não', hours: 0 },
        { label: 'Ainda não sei', hours: 20 },
      ],
    },
    {
      id: 'admin',
      text: 'Você precisa de um painel administrativo?',
      hint: 'É a área em que a sua equipe gerencia usuários e conteúdo.',
      options: [
        { label: 'Sim', hours: 40 },
        { label: 'Não', hours: 0 },
        { label: 'Ainda não sei', hours: 20 },
      ],
    },
    {
      id: 'idiomas',
      text: 'Em quantos idiomas o aplicativo vai funcionar?',
      options: [
        { label: 'Um idioma', hours: 0 },
        { label: 'Dois idiomas', hours: 20 },
        { label: 'Três ou mais idiomas', hours: 40 },
      ],
    },
    {
      id: 'estagio',
      text: 'Em que estágio está o seu projeto?',
      hint: 'Não altera a estimativa. Ajuda a entender o ponto de partida.',
      options: [
        { label: 'É apenas uma ideia', hours: 0 },
        { label: 'Já tenho um esboço', hours: 0 },
        { label: 'Em desenvolvimento', hours: 0 },
        { label: 'O aplicativo já está pronto', hours: 0 },
      ],
    },
  ];

  const WHATSAPP = 'https://wa.me/5563981329588?text=';
  const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const COUNT_MS = 450;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

  /** answers[i] = índice da opção escolhida; editing = a pessoa veio do resultado para trocar uma resposta */
  const state = { step: 0, answers: [], editing: false, filledMessage: '', shownPrice: 0 };
  const byId = id => document.getElementById(id);

  // ---------- Cálculo ----------

  const hourlyRate = () => {
    const chosen = state.answers[0];
    return chosen === undefined ? 0 : QUESTIONS[0].options[chosen].rate;
  };

  const totalHours = () => state.answers.reduce(
    (sum, choice, i) => (choice === undefined ? sum : sum + (QUESTIONS[i].options[choice].hours || 0)), 0);

  /** Intl separa "R$" do número com espaço não separável; em texto corrido isso é o que queremos */
  const money = value => BRL.format(value);

  // ---------- Movimento ----------

  /** A pergunta entra pelo lado para onde a pessoa vai: 1 avança, -1 volta, 0 só aparece */
  function enter(elements, direction) {
    if (calm.matches) return;
    elements.forEach((element, i) => element.animate(
      [{ opacity: 0, translate: `${direction * 1.25}rem 0` }, { opacity: 1, translate: '0 0' }],
      { duration: 340, delay: i * 28, easing: EASE, fill: 'backwards' }));
  }

  /** Conta do preço que está na tela até o novo. O último quadro é sempre o valor exato. */
  let counting = 0;
  function countTo(element, price) {
    cancelAnimationFrame(counting);
    const from = state.shownPrice;
    if (calm.matches || document.hidden || from === price) {
      state.shownPrice = price;
      element.textContent = money(price);
      return;
    }
    const start = performance.now();
    const tick = now => {
      // O relógio do quadro pode estar um pouco atrás do início
      const progress = Math.min(Math.max(now - start, 0) / COUNT_MS, 1);
      const eased = 1 - (1 - progress) ** 3;
      state.shownPrice = progress < 1 ? Math.round((from + (price - from) * eased) / 50) * 50 : price;
      element.textContent = money(state.shownPrice);
      if (progress < 1) counting = requestAnimationFrame(tick);
    };
    tick(start);
  }

  // ---------- Perguntas ----------

  function renderQuestion({ moveFocus = true, direction = 0 } = {}) {
    const question = QUESTIONS[state.step];
    const heading = byId('calc-question');

    byId('calc-step').textContent = `Pergunta ${state.step + 1} de ${QUESTIONS.length}`;
    byId('calc-progress-bar').style.width = `${(state.step / QUESTIONS.length) * 100}%`;
    heading.textContent = question.text;
    byId('calc-hint').textContent = question.hint || '';
    byId('calc-hint').hidden = !question.hint;

    byId('calc-options').replaceChildren(...question.options.map((option, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'calc-option';
      button.dataset.index = String(i);
      button.setAttribute('aria-pressed', String(state.answers[state.step] === i));

      const label = document.createElement('span');
      label.className = 'calc-option-label';
      label.textContent = option.label;
      button.append(label);

      if (option.note) {
        const note = document.createElement('span');
        note.className = 'calc-option-note';
        note.textContent = option.note;
        button.append(note);
      }
      return button;
    }));

    const back = byId('calc-back');
    back.hidden = state.step === 0 && !state.editing;
    back.textContent = state.editing ? 'Voltar ao resultado' : 'Voltar uma pergunta';

    renderRunning();
    if (!moveFocus) return;
    enter([heading, byId('calc-hint'), ...byId('calc-options').children], direction);
    focusOn(heading, byId('calc-quiz'));
  }

  function renderRunning() {
    const rate = hourlyRate();
    countTo(byId('calc-running'), totalHours() * rate);
    byId('calc-running-hours').textContent = `${totalHours()} h`;
    byId('calc-running-rate').textContent = rate ? money(rate) : 'a definir';
  }

  /** Leva o foco ao título e só rola a página se o começo do bloco estiver fora da vista */
  function focusOn(heading, block) {
    heading.focus({ preventScroll: true });
    const { top } = block.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight * 0.6) block.scrollIntoView({ block: 'start' });
  }

  function choose(index) {
    state.answers[state.step] = index;
    if (state.editing || state.step === QUESTIONS.length - 1) {
      showResult();
    } else {
      state.step += 1;
      renderQuestion({ direction: 1 });
    }
  }

  function goBack() {
    if (state.editing) {
      showResult();
    } else if (state.step > 0) {
      state.step -= 1;
      renderQuestion({ direction: -1 });
    }
  }

  function edit(step) {
    state.step = step;
    state.editing = true;
    showQuiz();
  }

  function showQuiz() {
    byId('calc-result').hidden = true;
    byId('calc-quiz').hidden = false;
    renderQuestion();
  }

  function reset() {
    state.step = 0;
    state.answers = [];
    state.editing = false;
    showQuiz();
  }

  // ---------- Resultado ----------

  function showResult() {
    const hours = totalHours();
    const rate = hourlyRate();
    const price = money(hours * rate);
    state.editing = false;

    countTo(byId('calc-price'), hours * rate);
    byId('calc-formula').textContent = `${hours} horas × ${money(rate)} por hora`;

    // O mesmo aplicativo nos três valores/hora: mostra quanto a qualidade pesa
    byId('calc-compare').replaceChildren(...QUESTIONS[0].options.map(option => {
      const row = document.createElement('div');
      if (option.rate === rate) row.setAttribute('data-atual', '');
      const term = document.createElement('dt');
      term.textContent = option.label;
      const value = document.createElement('dd');
      value.textContent = money(hours * option.rate);
      row.append(term, value);
      return row;
    }));

    byId('calc-answers').replaceChildren(...QUESTIONS.map((question, i) => {
      const option = question.options[state.answers[i]];
      const item = document.createElement('li');

      const text = document.createElement('span');
      text.className = 'calc-answer-text';
      const asked = document.createElement('span');
      asked.textContent = question.text;
      const answered = document.createElement('strong');
      answered.textContent = option.label;
      text.append(asked, answered);

      const weight = document.createElement('span');
      weight.className = 'calc-answer-weight';
      weight.textContent = option.rate ? `${money(option.rate)}/h` : `${option.hours} h`;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'calc-edit';
      button.dataset.step = String(i);
      button.textContent = 'Alterar';
      button.setAttribute('aria-label', `Alterar a resposta: ${question.text}`);

      item.append(text, weight, button);
      return item;
    }));

    byId('calc-whatsapp').href = WHATSAPP + encodeURIComponent(
      `Olá, Luiz! Usei a calculadora do seu site. A estimativa do meu aplicativo ficou em ${price} ` +
      `(${hours} horas). Gostaria de conversar sobre o projeto.`);
    fillMessage(price, hours, rate);

    byId('calc-quiz').hidden = true;
    byId('calc-result').hidden = false;
    focusOn(byId('calc-result-title'), byId('calc-result'));
    if (typeof window.gtag === 'function') window.gtag('event', 'calculadora_concluida');
  }

  /** Leva o resumo ao formulário de contato, sem apagar o que a pessoa já escreveu */
  function fillMessage(price, hours, rate) {
    const field = byId('contato-mensagem');
    if (!field || (field.value.trim() && field.value !== state.filledMessage)) return;
    state.filledMessage = [
      `Usei a calculadora do site. A estimativa ficou em ${price} (${hours} horas a ${money(rate)} por hora).`,
      '',
      ...QUESTIONS.map((question, i) => `${question.text} ${question.options[state.answers[i]].label}.`),
      '',
      'Sobre o meu projeto: ',
    ].join('\n');
    field.value = state.filledMessage;
  }

  // ---------- Início ----------

  function init() {
    const quiz = byId('calc-quiz');
    if (!quiz || !byId('calc-result')) return;

    byId('calc-options').addEventListener('click', event => {
      const button = event.target.closest('.calc-option');
      if (button) choose(Number(button.dataset.index));
    });
    byId('calc-answers').addEventListener('click', event => {
      const button = event.target.closest('.calc-edit');
      if (button) edit(Number(button.dataset.step));
    });
    byId('calc-back').addEventListener('click', goBack);
    byId('calc-reset').addEventListener('click', reset);

    // Teclas 1 a 4 respondem, mas só com o foco dentro da pergunta:
    // assim não atrapalham quem digita no formulário da mesma página
    quiz.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const number = Number(event.key);
      if (Number.isInteger(number) && number >= 1 && number <= QUESTIONS[state.step].options.length) {
        event.preventDefault();
        choose(number - 1);
      }
    });

    renderQuestion({ moveFocus: false });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
