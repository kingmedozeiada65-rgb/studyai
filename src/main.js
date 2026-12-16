/* StudyAI app shell: routing, events, and the bits of state that only matter
   while a screen is open. */
import {
  load, state, seedLibrary, seedMissing, lectureById, libraryLectures, addCustomLecture, recordQuiz, setCard,
  markSummaryRead, saveNote, setSetting, setUser, setOnboarded, resetAll, removeLecture, isReady,
} from './store.js';
import { generateStudySet } from './gen.js';
import { toast, uid } from './ui.js';
import {
  renderOnboarding, renderAuth, renderHome, renderLibrary, renderLecture, renderQuiz,
  renderFlashcards, renderTutor, renderProgress, renderProfile, renderSettings, renderUpload,
} from './screens.js';

const view = {
  slide: 0,
  authMode: 'signup',
  error: '',
  tab: 'summary',
  subject: 'All',
  search: '',
  quiz: null,
  cards: null,
  flipped: false,
  chat: [],
  tutorLecture: null,
  generating: false,
};

const app = document.getElementById('app');

/* --- theme --------------------------------------------------------------- */
function applyTheme() {
  const pref = state.settings.theme;
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0b1120' : '#17243a');
}

/* --- password hashing (local only) --------------------------------------- */
async function hash(text) {
  const bytes = new TextEncoder().encode('studyai::' + text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* --- routing ------------------------------------------------------------- */
function parseRoute() {
  const raw = (location.hash || '#/').replace(/^#\/?/, '');
  const [path, ...rest] = raw.split('/');
  return { path: path || '', id: rest.join('/') || null };
}

function navigate(to) {
  const next = '#/' + to.replace(/^#?\/?/, '');
  if (location.hash === next) render();
  else location.hash = next;
}

function currentScreen() {
  const { path, id } = parseRoute();
  if (!state.onboarded && path !== 'auth') return { html: renderOnboarding(view), key: 'onboarding' };
  if (!state.user && path !== 'auth' && path !== 'onboarding') return { html: renderAuth(view), key: 'auth' };
  switch (path) {
    case '':
    case 'home':
      return { html: renderHome(view), key: 'home' };
    case 'onboarding':
      return { html: renderOnboarding(view), key: 'onboarding' };
    case 'auth':
      return { html: renderAuth(view), key: 'auth' };
    case 'library':
      return { html: renderLibrary(view), key: 'library' };
    case 'lecture':
      return { html: renderLecture(view, id), key: 'lecture' };
    case 'quiz':
      return { html: renderQuiz(view, id), key: 'quiz' };
    case 'flashcards':
      return { html: renderFlashcards(view, id), key: 'flashcards' };
    case 'tutor':
      return { html: renderTutor(view), key: 'tutor' };
    case 'progress':
      return { html: renderProgress(view), key: 'progress' };
    case 'profile':
      return { html: renderProfile(view), key: 'profile' };
    case 'settings':
      return { html: renderSettings(view), key: 'settings' };
    case 'upload':
      return { html: renderUpload(view), key: 'upload' };
    default:
      return { html: renderHome(view), key: 'home' };
  }
}

let lastKey = null;
function render() {
  applyTheme();
  state.__search = view.search;
  const { html, key } = currentScreen();
  const scrollY = key === lastKey ? window.scrollY : 0;
  app.innerHTML = html;
  if (key !== lastKey) window.scrollTo(0, 0);
  else window.scrollTo(0, scrollY);
  lastKey = key;
  if (key === 'tutor') {
    const chat = document.querySelector('[data-chat]');
    if (chat) chat.scrollIntoView({ block: 'end' });
  }
  const notes = document.getElementById('lecture-notes');
  if (notes && document.activeElement !== notes && view.noteDraft != null) notes.value = view.noteDraft;
}

window.addEventListener('hashchange', () => {
  view.error = '';
  view.flipped = false;
  render();
});

/* --- quiz helpers -------------------------------------------------------- */
function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function startQuiz(lectureId, mode = 'practice', section = null) {
  const lecture = lectureById(lectureId);
  if (!lecture || !isReady(lecture)) return;
  const pool = section ? lecture.mcqs.filter((q) => q.section === section) : lecture.mcqs;
  const questions = shuffle(pool).slice(0, 8);
  view.quiz = {
    lectureId,
    questions,
    total: questions.length,
    index: 0,
    answers: [],
    correct: 0,
    picked: null,
    selected: null,
    showFeedback: mode !== 'exam',
    mode,
    done: false,
  };
  navigate('quiz/' + lectureId);
}

function startCards(lectureId) {
  const lecture = lectureById(lectureId);
  if (!lecture || !isReady(lecture)) return;
  view.cards = {
    lectureId,
    cards: shuffle(lecture.cards.map((c, i) => ({ ...c, index: i }))),
    index: 0,
    known: 0,
    review: 0,
    done: false,
  };
  view.flipped = false;
  navigate('flashcards/' + lectureId);
}

/* --- offline tutor ------------------------------------------------------- */
function offlineAnswer(question, lecture) {
  if (!lecture) return { text: 'Pick a lecture above and ask again.', refs: [], offline: true };
  const lines = [];
  const push = (arr, tag) => (arr || []).forEach((t) => lines.push({ text: t, tag }));
  const s = lecture.summary || {};
  push(s.keyPoints, 'summary');
  (s.sections || []).forEach((sec) => push(sec.points, 'summary'));
  (s.definitions || []).forEach((d) => lines.push({ text: d.term + ': ' + d.definition, tag: 'definition' }));
  (lecture.cards || []).forEach((c) => lines.push({ text: c.front + ' -> ' + c.back, tag: 'card' }));
  const words = question.toLowerCase().match(/[a-z]{4,}/g) || [];
  const scored = lines
    .map((l) => ({ ...l, score: words.reduce((n, w) => n + (l.text.toLowerCase().includes(w) ? 1 : 0), 0) }))
    .filter((l) => l.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  if (!scored.length) {
    return {
      text: 'Nothing in this lecture matches that wording. The AI answer would need an OpenAI key; for now try one of the terms that appears in the lecture.',
      refs: [],
      offline: true,
    };
  }
  return {
    text: 'Matching lines from “' + lecture.title + '”:',
    refs: scored.map((l) => l.text),
    offline: true,
  };
}

/* --- events -------------------------------------------------------------- */
document.addEventListener('click', async (event) => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;

  if (act === 'go') { navigate(el.dataset.to); return; }
  if (act === 'back') { history.length > 1 ? history.back() : navigate('home'); return; }
  if (act === 'next-slide') {
    if (view.slide < 2) { view.slide += 1; render(); }
    else { setOnboarded(true); view.authMode = 'signup'; navigate('auth'); }
    return;
  }
  if (act === 'skip-onboarding') { setOnboarded(true); navigate('auth'); return; }
  if (act === 'auth-mode') { view.authMode = el.dataset.mode; view.error = ''; render(); return; }
  if (act === 'toggle-theme') {
    const dark = document.documentElement.dataset.theme === 'dark';
    setSetting('theme', dark ? 'light' : 'dark');
    render();
    return;
  }
  if (act === 'theme') { setSetting('theme', el.dataset.value); render(); return; }
  if (act === 'daily-goal') { setSetting('dailyGoal', Number(el.dataset.value)); render(); return; }
  if (act === 'summary-length') { setSetting('summaryLength', el.dataset.value); render(); return; }
  if (act === 'toggle-notifications') { setSetting('notifications', !state.settings.notifications); render(); return; }
  if (act === 'lang') { toast('Arabic interface is not ready yet'); return; }
  if (act === 'open-lecture') { view.tab = 'summary'; navigate('lecture/' + el.dataset.id); return; }
  if (act === 'tab') { view.tab = el.dataset.tab; render(); return; }
  if (act === 'filter-subject') { view.subject = el.dataset.subject; render(); return; }
  if (act === 'start-quiz') { startQuiz(el.dataset.id, el.dataset.mode || 'practice', el.dataset.section || null); return; }
  if (act === 'start-cards') { startCards(el.dataset.id); return; }
  if (act === 'mark-read') { markSummaryRead(el.dataset.id); toast('Summary marked as read'); render(); return; }
  if (act === 'save-notes') {
    const notes = document.getElementById('lecture-notes');
    saveNote(el.dataset.id, notes ? notes.value : '');
    toast('Note saved');
    return;
  }
  if (act === 'delete-account') {
    if (confirm('Delete the local account and all study progress on this device?')) {
      resetAll();
      load();
      seedLibrary();
      view.authMode = 'signup';
      navigate('home');
      toast('Local data deleted');
    }
    return;
  }
  if (act === 'sign-out') {
    setUser(null);
    view.authMode = 'signin';
    navigate('auth');
    return;
  }
  if (act === 'tutor-lecture') { view.tutorLecture = el.dataset.id; render(); return; }

  if (act === 'answer') {
    const session = view.quiz;
    if (!session || session.picked != null) return;
    const index = Number(el.dataset.index);
    const q = session.questions[session.index];
    session.selected = index;
    session.picked = index;
    const correct = index === q.answer;
    if (correct) session.correct += 1;
    session.answers.push({
      prompt: q.prompt,
      picked: q.options[index],
      correct: q.options[q.answer],
      correctBool: correct,
      explanation: q.explanation,
    });
    render();
    return;
  }
  if (act === 'next-question') {
    const session = view.quiz;
    if (!session) return;
    session.index += 1;
    session.picked = null;
    session.selected = null;
    if (session.index >= session.total) {
      session.done = true;
      recordQuiz(session.lectureId, session.correct, session.total, session.mode);
    }
    render();
    return;
  }
  if (act === 'flip') { view.flipped = !view.flipped; render(); return; }
  if (act === 'card-known' || act === 'card-review') {
    const session = view.cards;
    if (!session || session.done) return;
    const card = session.cards[session.index];
    setCard(session.lectureId, card.index, act === 'card-known' ? 'known' : 'review');
    if (act === 'card-known') session.known += 1; else session.review += 1;
    session.index += 1;
    view.flipped = false;
    if (session.index >= session.cards.length) session.done = true;
    render();
    return;
  }
  if (act === 'quick') {
    const lecture = libraryLectures().find((l) => isReady(l) && l.category !== 'banks');
    if (!lecture) { navigate('upload'); return; }
    if (el.dataset.kind === 'mcq') startQuiz(lecture.id);
    else if (el.dataset.kind === 'cards') startCards(lecture.id);
    else { view.tab = 'summary'; navigate('lecture/' + lecture.id); }
    return;
  }
});

document.addEventListener('change', (event) => {
  const el = event.target.closest('[data-act="file-input"]');
  if (!el) return;
  const label = el.closest('.field')?.querySelector('[data-file-label]');
  const name = el.files && el.files[0] ? el.files[0].name : '';
  if (label) label.textContent = name || 'Choose a .txt or .md file';
});

document.addEventListener('input', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  if (el.dataset.act === 'search') {
    view.search = el.value;
    const key = parseRoute().path || 'home';
    if (key === 'home' || key === 'library') {
      const pos = el.selectionStart;
      render();
      const next = document.querySelector('[data-act="search"]');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    }
  }
  if (el.dataset.act === 'notes-input') view.noteDraft = el.value;
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-act]');
  if (!form) return;
  event.preventDefault();
  const act = form.dataset.act;

  if (act === 'auth-submit') {
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim().toLowerCase();
    const password = String(data.get('password') || '');
    const name = String(data.get('name') || '').trim();
    const mode = form.dataset.mode;

    if (mode === 'signup') {
      if (!name) { view.error = 'Add your name so the app can greet you.'; render(); return; }
      const user = { name, email, hash: await hash(password), createdAt: new Date().toISOString() };
      setUser(user);
      seedLibrary();
      toast('Welcome, ' + name.split(' ')[0]);
      navigate('home');
      return;
    }
    if (mode === 'signin') {
      if (!state.user) { view.error = 'No account on this device yet. Create one first.'; render(); return; }
      if (state.user.email !== email || state.user.hash !== (await hash(password))) {
        view.error = 'That email and password do not match the account on this phone.';
        render();
        return;
      }
      seedLibrary();
      navigate('home');
      return;
    }
    if (mode === 'forgot') {
      if (!state.user || state.user.email !== email) { view.error = 'No account with that email on this device.'; render(); return; }
      setUser({ ...state.user, hash: await hash(password) });
      toast('Password changed for this device');
      view.authMode = 'signin';
      render();
    }
    return;
  }

  if (act === 'chat-send') {
    const data = new FormData(form);
    const message = String(data.get('message') || '').trim();
    if (!message) return;
    const lecture = view.tutorLecture ? lectureById(view.tutorLecture) : libraryLectures().find(isReady);
    view.chat.push({ role: 'user', text: message });
    const answer = offlineAnswer(message, lecture);
    view.chat.push({ role: 'bot', text: answer.text, refs: answer.refs, offline: answer.offline });
    render();
    return;
  }

  if (act === 'upload-submit') {
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const subject = String(data.get('subject') || 'Other');
    const pasted = String(data.get('text') || '').trim();
    const file = form.querySelector('input[type="file"]');
    view.error = '';
    let text = pasted;
    if (file && file.files && file.files[0]) {
      text = await file.files[0].text();
    }
    if (!title) { view.error = 'Give the lecture a title.'; render(); return; }
    if (!text || text.trim().split(/\s+/).length < 60) {
      view.error = 'Add at least a few paragraphs of lecture text so there is something to work with.';
      render();
      return;
    }
    view.generating = true;
    render();
    setTimeout(() => {
      const result = generateStudySet(text);
      if (!result.ready) {
        view.generating = false;
        view.error = 'That text did not contain enough full sentences to build questions. Try a longer excerpt.';
        render();
        return;
      }
      const lecture = {
        id: 'custom-' + uid(),
        subject,
        title,
        kind: 'lecture',
        pages: 1,
        words: result.words,
        driveId: null,
        driveUrl: '#/library',
        topics: [],
        ready: true,
        summary: result.summary,
        mcqs: result.mcqs,
        cards: result.cards,
        readingMinutes: result.readingMinutes,
        custom: true,
      };
      addCustomLecture(lecture);
      view.generating = false;
      view.tab = 'summary';
      toast('Study set ready');
      navigate('lecture/' + lecture.id);
    }, 650);
  }
});

/* --- boot ---------------------------------------------------------------- */
load();
seedMissing();
applyTheme();
if (!state.onboarded) view.authMode = 'signup';
if (state.user && Object.keys(state.library).length === 0) seedLibrary();
render();

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (state.settings.theme === 'system') applyTheme();
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

/* Preview helper: ?preview=1 seeds a demo account and a week of activity so
   screenshots of the app show real content. Never runs without the flag. */
if (new URLSearchParams(location.search).get('preview') === '1' && !state.user) {
  (async () => {
    setUser({ name: 'Ahmed Hussam', email: 'ahmed@example.com', hash: await hash('studyai'), createdAt: new Date().toISOString() });
    setOnboarded(true);
    seedLibrary();
    const lectures = libraryLectures().filter(isReady);
    const today = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      state.progress.activity[key] = { minutes: 8 + ((i * 7) % 21), reviews: 4 + ((i * 3) % 9), quizzes: i % 2 };
    }
    lectures.slice(0, 4).forEach((l, i) => {
      state.progress.quizzes.unshift({
        id: 'demo' + i,
        lectureId: l.id,
        correct: 6 - (i % 3),
        total: 8,
        mode: 'practice',
        at: new Date(Date.now() - i * 36e5).toISOString(),
      });
      l.cards.slice(0, 6 + i).forEach((_, ci) => {
        state.progress.cards[l.id + ':' + ci] = { state: ci % 3 === 0 ? 'review' : 'known', at: new Date().toISOString() };
      });
    });
    localStorage.setItem('studyai.v1', JSON.stringify(state));
    render();
    const m = (location.hash || '').match(/#\/(quiz|flashcards)\/(.+)$/);
    if (m && lectures.length) {
      const target = lectureById(m[2]) ? m[2] : lectures[0].id;
      if (m[1] === 'quiz') startQuiz(target);
      else startCards(target);
    }
  })();
}
