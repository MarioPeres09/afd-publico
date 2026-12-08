'use strict';

document.getElementById('current-year').textContent = new Date().getFullYear();

const get = (id) => document.getElementById(id);
const { csrf, modules, publicEdition = false, completedModules = null } = JSON.parse(get('afd-data').textContent);
const quizProfile = get('quiz-profile');
const completeButton = get('lesson-complete');
const completedLessons = new Set(completedModules);
const pendingLessons = new Set();
let currentLesson = null;
const moduleIcons = { '⌕': 'search', '▧': 'image', '⋈': 'share', '⚠': 'exclamation-triangle' };

async function request(action, data = {}) {
  const response = await fetch('?action=' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-AFD-CSRF': csrf },
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function sendContact(event) {
  event.preventDefault();
  const contactForm = event.currentTarget;
  const button = contactForm.querySelector('button[type="submit"]');
  const status = contactForm.querySelector('[role="status"]');
  if (button.disabled) return;

  button.disabled = true;
  status.hidden = true;
  try {
    await request('contact-send', Object.fromEntries(new FormData(contactForm)));
    contactForm.reset();
    feedback(status.id, 'A tua mensagem foi enviada à equipa da AFD.', 'success');
  } catch (error) {
    feedback(status.id, error.message, 'danger');
  } finally {
    button.disabled = false;
  }
}

document.querySelectorAll('[data-contact-form]').forEach((form) => {
  form.addEventListener('submit', sendContact);
});

const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};

document.querySelectorAll('[data-module-cards]').forEach((grid) => {
  modules.forEach((module) => {
    const link = make('a', '', 'module-card');
    link.href = '#licao/' + module.id;
    const icon = make('span', '', 'module-icon bi bi-' + (moduleIcons[module.icon] ?? 'book'));
    icon.setAttribute('aria-hidden', 'true');
    const body = make('div');
    body.append(make('h3', module.title), make('p', module.description));
    link.append(icon, body);
    if (grid.classList.contains('module-list')) {
      const status = make('div', '', 'module-progress');
      const track = make('progress');
      track.max = 100;
      track.setAttribute('aria-label', 'Progresso de ' + module.title);
      status.dataset.lessonStatus = module.id;
      status.append(track, make('span', '', 'muted'));
      link.append(status);
    }
    grid.append(link);
  });
});

modules.forEach((module) => {
  const option = make('option', module.title);
  option.value = module.id;
  get('quiz-module').append(option);
});

function updateLessonProgress() {
  document.querySelectorAll('[data-lesson-status]').forEach((element) => {
    const done = completedLessons.has(Number(element.dataset.lessonStatus));
    element.querySelector('progress').value = done ? 100 : 0;
    element.querySelector('span').textContent = done ? 'Concluído' : completeButton ? 'Por começar' : 'Sem progresso guardado';
  });
  if (!completeButton) return;

  completeButton.hidden = currentLesson === null;
  completeButton.disabled = currentLesson !== null &&
    (completedLessons.has(currentLesson) || pendingLessons.has(currentLesson));
  completeButton.textContent = completedLessons.has(currentLesson)
    ? 'Lição concluída'
    : pendingLessons.has(currentLesson) ? 'A guardar…' : 'Marcar como concluída';

  get('progress-summary').textContent = modules.length
    ? completedLessons.size + ' de ' + modules.length + ' lições publicadas concluídas.'
    : 'Ainda não há lições publicadas.';
  get('progress-modules').replaceChildren(...modules.map((module) => {
    const done = completedLessons.has(module.id);
    const item = make('li');
    const label = make('div', '', 'progress-label');
    label.append(make('span', module.title), make('strong', done ? '100%' : '0%'));
    const track = make('progress');
    track.max = 100;
    track.value = done ? 100 : 0;
    track.setAttribute('aria-label', 'Progresso de ' + module.title);
    item.append(label, track);
    return item;
  }));
}

completeButton?.addEventListener('click', async () => {
  const module = currentLesson;
  if (module === null || completedLessons.has(module) || pendingLessons.has(module)) return;

  pendingLessons.add(module);
  updateLessonProgress();
  try {
    const result = await request('lesson-complete', { module });
    completedLessons.add(result.completedModule);
    if (currentLesson === module) feedback('lesson-progress-message', 'Lição concluída. O progresso foi guardado.', 'success');
  } catch (error) {
    if (currentLesson === module) feedback('lesson-progress-message', error.message, 'danger');
  } finally {
    pendingLessons.delete(module);
    updateLessonProgress();
  }
});

function showLesson(module) {
  currentLesson = module?.id ?? null;
  if (completeButton) get('lesson-progress-message').hidden = true;
  updateLessonProgress();
  get('lesson-content').hidden = !module;
  get('lesson-quiz').hidden = !module;
  get('lesson-module').textContent = module?.title ?? 'Indisponível';
  get('lesson-title').textContent = module?.lesson ?? 'Lição indisponível';
  if (!module) return;
  get('lesson-text').textContent = module.text;
  get('lesson-warning').textContent = module.warning;
  get('lesson-glossary').textContent = module.glossary;
  const videos = module.videos ?? [];
  get('lesson-videos').replaceChildren(...videos.map((video) => {
    const item = make('li');
    const link = make('a', video.title, 'lesson-media-link');
    link.href = '?action=post&id=' + video.id + '#video';
    item.append(link);
    return item;
  }));
  get('lesson-videos-link').hidden = videos.length > 0;
  get('lesson-steps').replaceChildren(...module.steps.map((step) => {
    const item = make('li');
    const label = make('label');
    const checkbox = make('input');
    checkbox.type = 'checkbox';
    label.append(checkbox, document.createTextNode(step));
    item.append(label);
    return item;
  }));
  get('lesson-quiz').href = '#quiz/' + module.id;
}

let quiz = null;
let profileNeedsRefresh = false;

function feedback(id, text, tone) {
  const output = get(id);
  output.textContent = text;
  output.className = tone ? 'notice ' + tone : 'notice';
  output.hidden = false;
}

function showQuestion() {
  const questions = quiz.questions;
  const [title, options] = questions[quiz.index];
  quiz.answered = false;
  get('quiz-module').value = quiz.module;
  get('quiz-step').textContent = 'Pergunta ' + (quiz.index + 1) + ' de ' + questions.length;
  get('quiz-score').textContent = 'Pontos: ' + quiz.score;
  get('quiz-progress').max = questions.length;
  get('quiz-progress').value = quiz.index;
  get('quiz-question').textContent = title;
  get('quiz-options').replaceChildren(...options.map((text, index) => {
    const label = make('label');
    const radio = make('input');
    radio.type = 'radio';
    radio.name = 'answer';
    radio.value = index;
    radio.required = true;
    radio.className = 'visually-hidden';
    const letter = make('span', String.fromCharCode(65 + index), 'quiz-option-letter');
    letter.setAttribute('aria-hidden', 'true');
    label.append(radio, letter, make('span', text));
    return label;
  }));
  get('quiz-form').hidden = false;
  get('quiz-form').querySelector('button').disabled = false;
  get('quiz-feedback').hidden = true;
  get('quiz-next').hidden = true;
}

function prepareQuiz(module) {
  quiz = null;
  get('quiz').classList.remove('quiz-in-progress');
  get('quiz-intro').hidden = false;
  get('quiz-topic').hidden = false;
  get('quiz-start-controls').hidden = false;
  get('quiz-activity').hidden = true;
  get('quiz').querySelector('[data-challenge-finished]').hidden = true;
  get('quiz-module').value = module ?? '';
  get('quiz-start').disabled = module === null;
  get('quiz-start-status').hidden = true;
  if (module === null) {
    feedback('quiz-start-status', modules.length ? 'Este quiz está indisponível. Escolhe outro tema.' : 'Ainda não há quizzes publicados.');
  }
}

const toolIds = ['checklist', 'galeria', 'simulador'];
const publicCompletions = new Set();
let challengeView = 0;

function challengeRequest(action, topic) {
  if (!publicEdition) return request(action, topic);
  const key = topic.tool ?? 'quiz-' + topic.module;
  if (action === 'challenge-reset') publicCompletions.clear();
  if (action === 'tool-complete') publicCompletions.add(key);
  return Promise.resolve({ completed: publicCompletions.has(key), round: 0 });
}

function showChallengeFinished(view, focus = false) {
  const panel = view.querySelector('[data-challenge-finished]');
  const activity = view.querySelector('[data-tool-activity]');
  if (activity) activity.hidden = true;
  if (view.id === 'quiz') {
    get('quiz-intro').hidden = true;
    get('quiz-topic').hidden = false;
    get('quiz-start-controls').hidden = true;
  }
  panel.querySelector('[data-challenge-message]').hidden = true;
  const form = panel.querySelector('[data-challenge-request-form]');
  if (form) {
    form.reset();
    form.hidden = true;
    panel.querySelector('[data-challenge-request]').setAttribute('aria-expanded', 'false');
  }
  panel.hidden = false;
  if (focus && !view.hidden) panel.querySelector('[data-challenge-summary]').focus();
}

async function previewQuiz(module) {
  prepareQuiz(module);
  if (module === null) return;
  const navigation = challengeView;
  const start = get('quiz-start');
  start.disabled = true;
  try {
    const status = await challengeRequest('challenge-status', { module });
    if (navigation !== challengeView) return;
    if (status.completed) showChallengeFinished(get('quiz'));
  } catch (error) {
    if (navigation === challengeView) feedback('quiz-start-status', error.message, 'danger');
  } finally {
    if (navigation === challengeView) start.disabled = false;
  }
}

async function startQuiz(module) {
  prepareQuiz(module);
  const state = { module, index: 0, score: 0, saved: false };
  quiz = state;
  if (quizProfile) quizProfile.hidden = true;
  get('quiz-start').disabled = true;
  feedback('quiz-start-status', 'A carregar o quiz…');

  try {
    const data = publicEdition
      ? { questions: modules.find((item) => item.id === module).questions }
      : await request('quiz-start', { module });
    if (quiz !== state) return;
    if (data.completed) {
      showChallengeFinished(get('quiz'), true);
      return;
    }
    Object.assign(state, data);
    showQuestion();
    get('quiz-intro').hidden = true;
    get('quiz-topic').hidden = true;
    get('quiz-start-controls').hidden = true;
    get('quiz-activity').hidden = false;
    get('quiz').classList.add('quiz-in-progress');
    if (!get('quiz').hidden) get('quiz-options').querySelector('input').focus();
  } catch (error) {
    if (quiz !== state) return;
    feedback('quiz-start-status', error.message, 'danger');
    get('quiz-start').disabled = false;
  }
}

function correctPublicAnswer(state, choice) {
  const [, , correctChoice, explanation] = state.questions[state.index];
  const correct = choice === correctChoice;
  return { correct, explanation, score: state.score + Number(correct), saved: false };
}

get('quiz-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const state = quiz;
  const answer = new FormData(form).get('answer');
  const submit = form.querySelector('button');
  if (state.answered || submit.disabled || answer === null) return;
  submit.disabled = true;
  form.querySelectorAll('input').forEach((control) => { control.disabled = true; });
  try {
    const { correct, explanation, score, saved } = publicEdition
      ? correctPublicAnswer(state, Number(answer))
      : await request('quiz-answer', { token: state.token, index: state.index, choice: Number(answer) });
    if (saved) profileNeedsRefresh = true;
    if (quiz !== state) return;
    Object.assign(state, { answered: true, score, saved });
    form.querySelector('input:checked')?.closest('label').classList.add(correct ? 'quiz-option-correct' : 'quiz-option-incorrect');
    get('quiz-score').textContent = 'Pontos: ' + score;
    get('quiz-progress').value = state.index + 1;
    feedback('quiz-feedback', (correct ? '✓ Correcto. ' : '✕ Resposta incorrecta. ') + explanation, correct ? 'success' : 'danger');
    get('quiz-next').textContent = state.index + 1 === state.questions.length ? 'Ver resultado' : 'Próxima pergunta';
    get('quiz-next').hidden = false;
    if (!get('quiz').hidden) get('quiz-next').focus();
  } catch (error) {
    if (quiz !== state) return;
    feedback('quiz-feedback', error.message, 'danger');
    form.querySelectorAll('input, button').forEach((control) => { control.disabled = false; });
  }
});

get('quiz-next').addEventListener('click', () => {
  quiz.index += 1;
  if (quiz.index < quiz.questions.length) {
    showQuestion();
    get('quiz-options').querySelector('input').focus();
    return;
  }
  get('quiz-form').hidden = true;
  get('quiz-next').hidden = true;
  get('quiz-step').textContent = 'Quiz concluído';
  get('quiz').classList.remove('quiz-in-progress');
  feedback('quiz-feedback', 'Acertaste ' + quiz.score + ' de ' + quiz.index + ' perguntas.' +
    (quiz.saved ? ' O resultado foi guardado no perfil.' : ' O resultado fica nesta sessão.'), 'success');
  if (quizProfile) quizProfile.hidden = !quiz.saved;
  if (publicEdition) publicCompletions.add('quiz-' + quiz.module);
  showChallengeFinished(get('quiz'), true);
});

get('quiz-start').addEventListener('click', () => startQuiz(Number(get('quiz-module').value)));

get('quiz-module').addEventListener('change', (event) => {
  const hash = '#quiz/' + event.target.value;
  if (location.hash === hash) {
    challengeView += 1;
    previewQuiz(Number(event.target.value));
  }
  else location.hash = hash;
});

get('check-form').addEventListener('change', (event) => {
  const count = event.currentTarget.querySelectorAll('input:checked').length;
  const [level, tone, explanation] = count >= 4
    ? ['Alto', 'danger', 'Confirma a informação em outras fontes antes de a partilhares.']
    : count >= 2
      ? ['Médio', 'warning', 'Procura a publicação original e compara as versões.']
      : ['Baixo', 'success', 'Confirma a origem e o contexto antes de partilhares.'];
  get('check-feedback').className = 'notice ' + tone;
  get('check-level').textContent = level;
  get('check-level').hidden = false;
  get('check-explanation').textContent = explanation;
  get('checklist').querySelector('[data-tool-finish]').hidden = false;
});

function bindChoices(group, output, expected, correctText, otherText) {
  get(group).addEventListener('click', (event) => {
    const button = event.target.closest('button[data-answer]');
    if (!button) return;
    const correct = button.dataset.answer === expected;
    get(group).querySelectorAll('button').forEach((option) => {
      option.setAttribute('aria-pressed', String(option === button));
    });
    feedback(output, correct ? correctText : otherText, correct ? 'success' : 'danger');
    button.closest('[data-view]').querySelector('[data-tool-finish]').hidden = false;
  });
  get(group).querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', 'false'));
}

bindChoices('gallery-choices', 'gallery-feedback', 'manipulada',
  '✓ Manipulada. A ilustração foi recriada com uma segunda fonte de luz para o exercício.',
  '✕ Observa os dois sóis. A segunda fonte de luz foi acrescentada para este exercício.');
bindChoices('share-choices', 'share-feedback', 'aguardar',
  '✓ Boa decisão. +10 pontos neste exercício. A mensagem faz pressão e não indica uma fonte.',
  '✕ 0 pontos neste exercício. Ao partilhar, dás mais alcance a uma mensagem cuja origem não confirmaste.');

function resetTool(view) {
  view.querySelector('form')?.reset();
  view.querySelectorAll('[data-answer]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
  view.querySelectorAll('details[open]').forEach((details) => { details.open = false; });
  if (view.id === 'checklist') {
    get('check-feedback').className = 'notice warning';
    get('check-level').hidden = true;
    get('check-explanation').textContent = 'Selecciona os sinais que encontraste.';
  } else {
    view.querySelector('[id$="-feedback"]').hidden = true;
  }
  view.querySelector('[data-tool-finish]').hidden = true;
}

async function openTool(view) {
  const navigation = challengeView;
  const status = view.querySelector('[data-tool-status]');
  const activity = view.querySelector('[data-tool-activity]');
  activity.hidden = true;
  view.querySelector('[data-challenge-finished]').hidden = true;
  status.textContent = 'A carregar o desafio…';
  status.hidden = false;
  try {
    const result = await challengeRequest('challenge-status', { tool: view.id });
    if (navigation !== challengeView) return;
    status.hidden = true;
    if (result.completed) {
      showChallengeFinished(view);
    } else {
      resetTool(view);
      activity.dataset.round = result.round;
      activity.hidden = false;
    }
  } catch (error) {
    if (navigation === challengeView) status.textContent = error.message;
  }
}

document.querySelectorAll('[data-tool-finish]').forEach((button) => {
  button.addEventListener('click', async () => {
    const view = button.closest('[data-view]');
    const activity = button.closest('[data-tool-activity]');
    const status = view.querySelector('[data-tool-status]');
    const navigation = challengeView;
    button.disabled = true;
    try {
      await challengeRequest('tool-complete', { tool: view.id, round: Number(activity.dataset.round) });
      if (navigation === challengeView) {
        status.hidden = true;
        showChallengeFinished(view, true);
      }
    } catch (error) {
      if (navigation === challengeView) {
        status.textContent = error.message;
        status.hidden = false;
      }
    } finally {
      button.disabled = false;
    }
  });
});

document.querySelectorAll('[data-challenge-finished]').forEach((panel) => {
  const view = panel.closest('[data-view]');
  const message = panel.querySelector('[data-challenge-message]');
  const form = panel.querySelector('[data-challenge-request-form]');
  const openRequest = panel.querySelector('[data-challenge-request]');
  const reset = panel.querySelector('[data-challenge-reset]');

  openRequest?.addEventListener('click', () => {
    form.hidden = !form.hidden;
    openRequest.setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) form.elements.message.focus();
  });
  reset.addEventListener('click', () => send('challenge-reset'));
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    send('challenge-request');
  });

  async function send(action) {
    const buttons = panel.querySelectorAll('button');
    const topic = view.id === 'quiz' ? { module: Number(get('quiz-module').value) } : { tool: view.id };
    const navigation = challengeView;
    buttons.forEach((control) => { control.disabled = true; });
    message.hidden = true;
    try {
      if (action === 'challenge-reset') {
        await challengeRequest(action, topic);
        profileNeedsRefresh = !publicEdition;
        if (navigation !== challengeView) return;
        if (view.id === 'quiz') {
          await startQuiz(topic.module);
        } else {
          await openTool(view);
          if (navigation === challengeView && !view.querySelector('[data-tool-activity]').hidden) {
            view.querySelector('[data-tool-activity] :is(input, button)').focus();
          }
        }
      } else {
        const result = await challengeRequest(action, { ...topic, message: form.elements.message.value });
        if (navigation !== challengeView) return;
        form.reset();
        form.hidden = true;
        openRequest.setAttribute('aria-expanded', 'false');
        message.textContent = result.sent
          ? 'Ficamos felizes por quereres mais desafios! Fica atento às novidades. A resposta da administração aparecerá no teu perfil.'
          : 'Já enviaste um pedido para este tema esta semana. Consulta as respostas no teu perfil.';
        message.hidden = false;
      }
    } catch (error) {
      if (navigation === challengeView) {
        message.textContent = error.message;
        message.hidden = false;
      }
    } finally {
      buttons.forEach((control) => { control.disabled = false; });
    }
  }
});

function accountMode(register) {
  const label = register ? 'Registar' : 'Entrar';
  get('account-mode').textContent = label;
  get('account-submit').textContent = label;
  get('account-password').autocomplete = register ? 'new-password' : 'current-password';
  get('show-login').setAttribute('aria-pressed', String(!register));
  get('show-register').setAttribute('aria-pressed', String(register));
  if (get('account-recovery')) get('account-recovery').hidden = register;
  get('account-invitation').textContent = register
    ? 'Já tens conta? Entra para consultar o teu progresso.'
    : 'Ainda não tens conta? Regista-te para guardar o teu progresso.';
}

get('show-login')?.addEventListener('click', () => accountMode(false));
get('show-register')?.addEventListener('click', () => accountMode(true));

function navigateWithReload(hash) {
  history.replaceState(null, '', hash);
  location.reload();
}

get('account-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = get('account-submit');
  const data = Object.fromEntries(new FormData(form));
  submit.disabled = true;
  try {
    await request(get('show-register').getAttribute('aria-pressed') === 'true' ? 'register' : 'login', data);
    navigateWithReload('#perfil');
  } catch (error) {
    feedback('account-feedback', error.message, 'danger');
    submit.disabled = false;
  }
});

get('logout')?.addEventListener('click', async (event) => {
  if (!window.confirm('Queres mesmo terminar a sessão?')) return;

  const button = event.currentTarget;
  button.disabled = true;
  try {
    await request('logout');
    navigateWithReload('#conta');
  } catch (error) {
    feedback('account-feedback', error.message, 'danger');
    button.disabled = false;
  }
});

const menu = get('menu');
const toggle = document.querySelector('.menu-toggle');
const desktop = matchMedia('(min-width: 1000px)');

function menuState(open) {
  toggle.hidden = desktop.matches;
  toggle.setAttribute('aria-expanded', String(open && !desktop.matches));
  menu.hidden = !desktop.matches && !open;
}

toggle.addEventListener('click', () => menuState(menu.hidden));
desktop.addEventListener('change', () => menuState(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !desktop.matches && !menu.hidden) {
    menuState(false);
    toggle.focus();
  }
});
menu.addEventListener('click', (event) => {
  if (!desktop.matches && event.target.closest('a')?.hash === location.hash) {
    menuState(false);
    toggle.focus();
  }
});

const views = [...document.querySelectorAll('[data-view]')];
const groups = {
  licao: 'aprende', checklist: 'ferramentas', galeria: 'ferramentas',
  simulador: 'ferramentas', perfil: 'conta'
};

function navigate(moveFocus) {
  const [target, param] = location.hash.slice(1).split('/');
  if (target === 'conteudo') return;
  if (target === 'videos' && !publicEdition) {
    location.replace('?action=videos');
    return;
  }
  const viewId = target === 'conta' && get('logout') ? 'perfil' : target;
  const active = views.find((view) => view.id === viewId) ?? get('inicio');
  if (active.id === 'perfil' && profileNeedsRefresh) {
    location.reload();
    return;
  }
  const module = param === undefined ? modules[0] : modules.find((item) => item.id === Number(param));
  if (active.id === 'licao') showLesson(module);
  challengeView += 1;
  if (active.id === 'quiz') previewQuiz(module?.id ?? null);
  if (toolIds.includes(active.id)) openTool(active);
  views.forEach((view) => { view.hidden = view !== active; });
  document.querySelectorAll('#menu a, .bottom-nav a').forEach((link) => {
    if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'page');
    else if (link.hash === '#' + groups[active.id]) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  menuState(false);
  const title = active.querySelector('.hero-slide:not([inert]) h1') ?? active.querySelector('h1');
  document.title = title.textContent + ' · AFD';
  if (moveFocus) {
    title.tabIndex = -1;
    (title.classList.contains('visually-hidden') ? get('show-login') : title).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

get('skip-content').addEventListener('click', (event) => {
  event.preventDefault();
  get('conteudo').focus();
});

function initHeroCarousel() {
  const controls = get('hero-controls');
  if (!controls) return;

  const rail = get('hero-slides');
  const hero = rail.closest('.hero');
  const slides = [...rail.children];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let destination = null;
  let hovering = false;
  let touching = false;
  let announce = false;
  let rotationTimer;
  let scrollTimer;

  function armRotation() {
    clearTimeout(rotationTimer);
    const focused = hero.contains(document.activeElement);
    if (!reducedMotion.matches && !hovering && !touching && !focused && !document.hidden && !get('inicio').hidden) {
      rotationTimer = setTimeout(() => move(1, false), 7000);
    }
  }

  function settlePosition() {
    if (!rail.clientWidth) return;
    const previous = index;
    index = Math.min(slides.length - 1, Math.max(0, Math.round(rail.scrollLeft / rail.clientWidth)));
    slides.forEach((slide, position) => { slide.inert = position !== index; });
    if (announce && index !== previous) {
      get('hero-announcement').textContent = slides[index].querySelector('h1').textContent;
    }
    destination = null;
    announce = false;
    armRotation();
  }

  function move(step, manual) {
    clearTimeout(rotationTimer);
    const next = (destination ?? index) + step;
    destination = (next + slides.length) % slides.length;
    announce = manual;
    const wrap = next < 0 || next >= slides.length;
    rail.scrollTo({ left: rail.clientWidth * destination, behavior: wrap || reducedMotion.matches ? 'instant' : 'smooth' });
  }

  rail.classList.add('hero-rail');
  hero.classList.add('is-carousel');
  controls.hidden = false;
  settlePosition();
  rail.addEventListener('scroll', () => {
    clearTimeout(rotationTimer);
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(settlePosition, 130);
  }, { passive: true });
  rail.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    touching = true;
    destination = null;
    armRotation();
  });
  for (const event of ['pointerup', 'pointercancel']) {
    rail.addEventListener(event, () => { touching = false; armRotation(); });
  }
  hero.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') { hovering = true; armRotation(); }
  });
  hero.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') { hovering = false; armRotation(); }
  });
  hero.addEventListener('focusin', armRotation);
  hero.addEventListener('focusout', () => queueMicrotask(armRotation));
  document.addEventListener('visibilitychange', armRotation);
  window.addEventListener('hashchange', armRotation);
  new ResizeObserver(() => {
    if (rail.clientWidth) rail.scrollTo({ left: rail.clientWidth * index, behavior: 'instant' });
  }).observe(rail);
  reducedMotion.addEventListener('change', armRotation);
  get('hero-previous').addEventListener('click', () => move(-1, true));
  get('hero-next').addEventListener('click', () => move(1, true));
}

document.documentElement.classList.add('js');
updateLessonProgress();
window.addEventListener('hashchange', () => navigate(true));
navigate(false);
initHeroCarousel();

