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
  get('quiz-restart').hidden = true;
}

async function startQuiz(module) {
  const state = { module, index: 0, score: 0, saved: false };
  quiz = state;
  get('quiz-form').hidden = true;
  get('quiz-next').hidden = true;
  get('quiz-restart').hidden = true;
  if (quizProfile) quizProfile.hidden = true;
  get('quiz-step').textContent = '';
  get('quiz-score').textContent = '';
  get('quiz-progress').value = 0;
  get('quiz-module').value = module ?? '';
  if (module === null) {
    feedback('quiz-feedback', modules.length ? 'Este quiz está indisponível. Escolhe outro tema.' : 'Ainda não há quizzes publicados.');
    return;
  }
  feedback('quiz-feedback', 'A carregar o quiz…');

  try {
    const data = publicEdition
      ? { questions: modules.find((item) => item.id === module).questions }
      : await request('quiz-start', { module });
    Object.assign(state, data);
    if (quiz === state) showQuestion();
  } catch (error) {
    if (quiz !== state) return;
    feedback('quiz-feedback', error.message, 'danger');
    get('quiz-restart').hidden = false;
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
  feedback('quiz-feedback', 'Acertaste ' + quiz.score + ' de ' + quiz.index + ' perguntas.' +
    (quiz.saved ? ' O resultado foi guardado no perfil.' : ' O resultado fica nesta sessão.'), 'success');
  if (quizProfile) quizProfile.hidden = !quiz.saved;
  get('quiz-restart').hidden = false;
  get('quiz-restart').focus();
});

get('quiz-restart').addEventListener('click', () => startQuiz(quiz.module));

get('quiz-module').addEventListener('change', (event) => {
  const hash = '#quiz/' + event.target.value;
  if (location.hash === hash) startQuiz(Number(event.target.value));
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
  });
  get(group).querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', 'false'));
}

bindChoices('gallery-choices', 'gallery-feedback', 'manipulada',
  '✓ Manipulada. A ilustração foi recriada com uma segunda fonte de luz para o exercício.',
  '✕ Observa os dois sóis. A segunda fonte de luz foi acrescentada para este exercício.');
bindChoices('share-choices', 'share-feedback', 'aguardar',
  '✓ Boa decisão. +10 pontos neste exercício. A mensagem faz pressão e não indica uma fonte.',
  '✕ 0 pontos neste exercício. Ao partilhar, dás mais alcance a uma mensagem cuja origem não confirmaste.');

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
  const viewId = target === 'conta' && get('logout') ? 'perfil' : target;
  const active = views.find((view) => view.id === viewId) ?? get('inicio');
  if (active.id === 'perfil' && profileNeedsRefresh) {
    location.reload();
    return;
  }
  const module = param === undefined ? modules[0] : modules.find((item) => item.id === Number(param));
  if (active.id === 'licao') showLesson(module);
  if (active.id === 'quiz') startQuiz(module?.id ?? null);
  views.forEach((view) => { view.hidden = view !== active; });
  document.querySelectorAll('#menu a, .bottom-nav a').forEach((link) => {
    if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'page');
    else if (link.hash === '#' + groups[active.id]) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  menuState(false);
  const title = active.querySelector('h1');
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

document.documentElement.classList.add('js');
updateLessonProgress();
window.addEventListener('hashchange', () => navigate(true));
navigate(false);

