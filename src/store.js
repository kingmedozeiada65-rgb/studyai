/* StudyAI local store. Everything lives on the device (localStorage). */
import seed from './data/content.js';

const KEY = 'studyai.v1';
const listeners = new Set();

export const seedContent = seed;

function todayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function emptyState() {
  return {
    version: 1,
    onboarded: false,
    user: null,
    settings: { theme: 'system', lang: 'en', notifications: true, dailyGoal: 3, summaryLength: 'detailed' },
    library: {},
    custom: [],
    progress: { quizzes: [], cards: {}, activity: {}, summariesRead: {} },
  };
}

export let state = emptyState();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...emptyState(), ...JSON.parse(raw) };
  } catch (err) {
    console.warn('StudyAI: could not read saved data', err);
  }
  return state;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('StudyAI: could not save', err);
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function update(mutator) {
  mutator(state);
  save();
  listeners.forEach((fn) => fn(state));
}

/* --- derived ------------------------------------------------------------ */

export function allLectures() {
  return [...seedContent.lectures, ...state.custom];
}

export function lectureById(id) {
  return allLectures().find((l) => l.id === id) || null;
}

export function subjectOf(name) {
  return seedContent.subjects.find((s) => s.name === name) || { name, code: 'GEN', accent: '#8175E8' };
}

export function libraryLectures() {
  return allLectures().filter((l) => state.library[l.id]);
}

export function isReady(lecture) {
  return Boolean(lecture && lecture.ready);
}

export function cardKey(lectureId, index) {
  return lectureId + ':' + index;
}

export function cardState(lectureId, index) {
  const entry = state.progress.cards[cardKey(lectureId, index)];
  return entry ? entry.state : 'new';
}

export function quizStats(lectureId) {
  const attempts = state.progress.quizzes.filter((q) => !lectureId || q.lectureId === lectureId);
  if (!attempts.length) return { attempts: 0, average: 0, best: 0 };
  const pct = attempts.map((q) => (q.total ? Math.round((q.correct / q.total) * 100) : 0));
  return {
    attempts: attempts.length,
    average: Math.round(pct.reduce((a, b) => a + b, 0) / pct.length),
    best: Math.max(...pct),
  };
}

export function deckStats(lecture) {
  const total = lecture && lecture.cards ? lecture.cards.length : 0;
  let known = 0;
  let review = 0;
  for (let i = 0; i < total; i += 1) {
    const s = cardState(lecture.id, i);
    if (s === 'known') known += 1;
    if (s === 'review') review += 1;
  }
  return { total, known, review, seen: known + review };
}

export function activityDays(n = 7) {
  const days = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = todayKey(d);
    const a = state.progress.activity[key] || { minutes: 0, reviews: 0, quizzes: 0 };
    days.push({
      key,
      label: d.toLocaleDateString('en', { weekday: 'narrow' }),
      value: a.minutes + a.reviews * 1 + a.quizzes * 2,
      ...a,
    });
  }
  return days;
}

export function streak() {
  let count = 0;
  const d = new Date();
  for (let i = 0; i < 365; i += 1) {
    const key = todayKey(d);
    const a = state.progress.activity[key];
    const active = a && (a.minutes > 0 || a.reviews > 0 || a.quizzes > 0);
    if (active) count += 1;
    else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

export function todayProgress() {
  const a = state.progress.activity[todayKey()] || { minutes: 0, reviews: 0, quizzes: 0 };
  const units = a.reviews + a.quizzes * 2 + Math.floor(a.minutes / 5);
  return { units, goal: state.settings.dailyGoal, activity: a };
}

export function weakTopics(limit = 3) {
  return state.progress.quizzes
    .reduce((acc, q) => {
      const prev = acc.find((x) => x.lectureId === q.lectureId);
      if (prev) {
        prev.correct += q.correct;
        prev.total += q.total;
      } else {
        acc.push({ lectureId: q.lectureId, correct: q.correct, total: q.total });
      }
      return acc;
    }, [])
    .map((x) => ({ ...x, pct: x.total ? Math.round((x.correct / x.total) * 100) : 0 }))
    .filter((x) => x.total > 0)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, limit);
}

/* --- actions ------------------------------------------------------------ */

export function seedLibrary() {
  update((s) => {
    seedContent.lectures.forEach((l) => {
      if (!s.library[l.id]) s.library[l.id] = { addedAt: new Date().toISOString(), notes: '' };
    });
  });
}

/** Add newly shipped material to a library that already exists on the device. */
export function seedMissing() {
  const missing = seedContent.lectures.filter((l) => !state.library[l.id]);
  if (!missing.length) return;
  update((s) => {
    missing.forEach((l) => {
      s.library[l.id] = { addedAt: new Date().toISOString(), notes: '' };
    });
  });
}

export function logActivity(patch) {
  update((s) => {
    const key = todayKey();
    const a = s.progress.activity[key] || { minutes: 0, reviews: 0, quizzes: 0 };
    s.progress.activity[key] = {
      minutes: a.minutes + (patch.minutes || 0),
      reviews: a.reviews + (patch.reviews || 0),
      quizzes: a.quizzes + (patch.quizzes || 0),
    };
  });
}

export function recordQuiz(lectureId, correct, total, mode = 'practice') {
  update((s) => {
    s.progress.quizzes.unshift({ id: 'q' + Date.now(), lectureId, correct, total, mode, at: new Date().toISOString() });
    s.progress.quizzes = s.progress.quizzes.slice(0, 80);
  });
  logActivity({ quizzes: 1, minutes: 2 });
}

export function setCard(lectureId, index, value) {
  update((s) => {
    s.progress.cards[cardKey(lectureId, index)] = { state: value, at: new Date().toISOString() };
  });
  logActivity({ reviews: 1 });
}

export function markSummaryRead(lectureId) {
  update((s) => {
    if (!s.progress.summariesRead[lectureId]) s.progress.summariesRead[lectureId] = new Date().toISOString();
  });
  logActivity({ minutes: 3 });
}

export function saveNote(lectureId, notes) {
  update((s) => {
    s.library[lectureId] = { ...(s.library[lectureId] || { addedAt: new Date().toISOString() }), notes };
  });
}

export function addCustomLecture(lecture) {
  update((s) => {
    s.custom.unshift(lecture);
    s.library[lecture.id] = { addedAt: new Date().toISOString(), notes: '' };
  });
  logActivity({ minutes: 4 });
}

export function removeLecture(id) {
  update((s) => {
    delete s.library[id];
    s.custom = s.custom.filter((l) => l.id !== id);
  });
}

export function setSetting(key, value) {
  update((s) => {
    s.settings[key] = value;
  });
}

export function setUser(user) {
  update((s) => {
    s.user = user;
  });
}

export function setOnboarded(value) {
  update((s) => {
    s.onboarded = value;
  });
}

export function resetAll() {
  state = emptyState();
  localStorage.removeItem(KEY);
  listeners.forEach((fn) => fn(state));
}

export { todayKey };
