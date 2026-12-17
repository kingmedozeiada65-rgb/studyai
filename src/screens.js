/* Every screen renders to an HTML string. main.js owns routing and events. */
import {
  state, seedContent, allLectures, libraryLectures, lectureById, subjectOf, deckStats,
  quizStats, cardState, activityDays, streak, todayProgress, weakTopics, isReady,
} from './store.js';
import { esc, icon, ring, barChart, meter, initials, timeAgo, kindLabel, thumbStyle, greeting } from './ui.js';

const CATEGORY_LABEL = {
  lectures: 'Lecture',
  summaries: 'Summary',
  banks: 'Course question bank',
  questions: 'Question sheet',
  flashcards: 'Flashcards',
  practical: 'Practical',
};
const CATEGORY_ORDER = ['lectures', 'summaries', 'banks', 'questions', 'flashcards', 'practical'];
// short form for the chip that sits inside a card
const CATEGORY_CHIP = { banks: 'Course bank', questions: 'Question sheet' };

const SHORT = {
  'Dosage Forms and Pharmaceutics': 'Pharmaceutics',
  'Organic Chemistry': 'Organic',
  'Analytical Chemistry': 'Analytical',
};
const shortSubject = (name) => SHORT[name] || name;

const appbar = (title, opts = {}) => `
  <header class="appbar" data-appbar>
    ${opts.back ? `<button class="iconbtn" data-act="back" aria-label="Back">${icon('back')}</button>` : ''}
    <div class="appbar__title">${esc(title)}</div>
    <div class="appbar__spacer"></div>
    ${opts.action || ''}
  </header>`;

const tabbar = (active) => {
  const tabs = [
    ['home', 'home', 'Home'],
    ['library', 'library', 'Library'],
    ['tutor', 'spark', 'Tutor'],
    ['progress', 'chart', 'Progress'],
    ['profile', 'user', 'Profile'],
  ];
  return `<nav class="tabbar">${tabs
    .map(
      ([id, ic, label]) =>
        `<button data-act="go" data-to="${id}" ${active === id ? 'aria-current="true"' : ''}>${icon(ic)}<span>${label}</span></button>`,
    )
    .join('')}</nav>`;
};

const lectureItem = (lecture, sub = null) => {
  const accent = subjectOf(lecture.subject).accent;
  const deck = deckStats(lecture);
  const isBank = lecture.category === 'banks';
  const subtitle = sub || (isBank
    ? `${lecture.mcqs.length} questions · course answer key`
    : `${kindLabel[lecture.kind] || 'Lecture'} · ${lecture.pages} page${lecture.pages === 1 ? '' : 's'}${isReady(lecture) ? ` · ${deck.total} cards` : ' · slides only'}`);
  const cat = lecture.category || 'lectures';
  return `<button class="item" data-act="open-lecture" data-id="${esc(lecture.id)}">
    <div class="item__thumb" style="${thumbStyle(accent)}">${esc(subjectOf(lecture.subject).code)}</div>
    <div class="grow">
      <div class="item__title clamp2">${esc(lecture.title)}</div>
      <div class="item__sub"><span class="typechip typechip--${cat}">${esc(CATEGORY_CHIP[cat] || CATEGORY_LABEL[cat] || 'Lecture')}</span> ${esc(subtitle)}</div>
    </div>
    ${isBank ? `<span class="pill pill--amber">${lecture.mcqs.length} Q</span>` : isReady(lecture) ? `<span class="pill pill--purple">${deck.known}/${deck.total}</span>` : '<span class="pill pill--muted">PDF</span>'}
  </button>`;
};

/* ---------------------------------------------------------------- welcome */
const SLIDES = [
  { title: 'Your lectures, turned into study material', body: 'Upload a lecture and StudyAI builds the summary, the practice questions and the flashcards for you.' },
  { title: 'Practice until it sticks', body: 'Answer MCQs with instant explanations, then flip through the deck and mark what you know.' },
  { title: 'Everything works offline', body: 'Your notes, progress and streaks live on your phone. No account, no internet, no waiting.' },
];

export function renderOnboarding(v) {
  const slide = SLIDES[v.slide || 0];
  return `<div class="onboard">
    <div class="brand">
      <div class="brand__mark">S</div>
      <div><div class="brand__name">StudyAI</div><div class="brand__tag">AI study assistant</div></div>
      <div class="grow"></div>
      <button class="linkbtn" data-act="skip-onboarding">Skip</button>
    </div>
    <div class="onboard__art">
      <div class="onboard__card">
        <div style="position:relative;z-index:1">
          <div class="hero__chip" style="margin-bottom:16px">${icon('spark', 'ic ic--sm')} Lecture ${(v.slide || 0) + 1} of 3</div>
          <div class="h1" style="font-size:25px;margin-bottom:10px">${esc(slide.title)}</div>
          <p class="body" style="color:rgba(255,255,255,.78)">${esc(slide.body)}</p>
          <div style="margin-top:22px;display:flex;gap:10px">
            <div style="flex:1;background:rgba(255,255,255,.12);border-radius:16px;padding:12px">
              <div style="font-size:11px;opacity:.7;font-weight:700">SUMMARY</div>
              <div style="font-size:13px;margin-top:4px;font-weight:650">12 key points</div>
            </div>
            <div style="flex:1;background:rgba(255,255,255,.12);border-radius:16px;padding:12px">
              <div style="font-size:11px;opacity:.7;font-weight:700">CARDS</div>
              <div style="font-size:13px;margin-top:4px;font-weight:650">14 flashcards</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="dots" style="margin:22px 0">${SLIDES.map((_, i) => `<span data-on="${i === (v.slide || 0)}"></span>`).join('')}</div>
    <button class="btn btn--block" data-act="next-slide">${(v.slide || 0) === SLIDES.length - 1 ? 'Get started' : 'Continue'}</button>
    <button class="btn btn--ghost btn--block" style="margin-top:10px" data-act="go" data-to="auth">I already have an account</button>
  </div>`;
}

/* ------------------------------------------------------------------- auth */
export function renderAuth(v) {
  const mode = v.authMode || 'signup';
  const titles = { signup: 'Create your account', signin: 'Welcome back', forgot: 'Reset your password' };
  return `<div class="auth-wrap">
    <div class="brand" style="margin-bottom:28px">
      <div class="brand__mark">S</div>
      <div><div class="brand__name">StudyAI</div><div class="brand__tag">AI study assistant</div></div>
    </div>
    <h1 class="h1" style="margin-bottom:8px">${esc(titles[mode])}</h1>
    <p class="body" style="margin-bottom:22px">${
      mode === 'signup'
        ? 'Your account stays on this device. Nothing is uploaded anywhere.'
        : mode === 'signin'
          ? 'Sign in with the email you used on this phone.'
          : 'Enter your email and the reset code we show you.'
    }</p>
    <form class="stack" data-act="auth-submit" data-mode="${mode}">
      ${mode === 'signup' ? `<div class="field"><label for="name">Full name</label><input class="input" id="name" name="name" autocomplete="name" placeholder="Ahmed Hussam" required /></div>` : ''}
      <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required /></div>
      ${mode === 'forgot' ? `<div class="field"><label for="code">Reset code</label><input class="input" id="code" name="code" placeholder="Shown after you request a reset" /></div>` : ''}
      <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="${mode === 'signin' ? 'current-password' : 'new-password'}" placeholder="At least 6 characters" required minlength="6" /></div>
      ${v.error ? `<div class="note" style="background:var(--red-soft);color:var(--red)">${esc(v.error)}</div>` : ''}
      <button class="btn btn--block" type="submit">${mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Reset password'}</button>
    </form>
    <div class="stack--sm" style="margin-top:18px;display:flex;flex-direction:column;gap:12px;align-items:center">
      ${mode === 'signin' ? `<button class="linkbtn" data-act="auth-mode" data-mode="forgot">Forgot password?</button>` : ''}
      <button class="linkbtn" data-act="auth-mode" data-mode="${mode === 'signin' ? 'signup' : 'signin'}">
        ${mode === 'signin' ? 'New here? Create an account' : 'I already have an account'}
      </button>
    </div>
    <div class="grow"></div>
    <div class="note note--info" style="margin-top:24px">${icon('lock', 'ic ic--sm')} Accounts are local to this device. StudyAI has no server, so nothing you type leaves your phone.</div>
  </div>`;
}

/* ------------------------------------------------------------------- home */
export function renderHome() {
  const days = activityDays(7);
  const tp = todayProgress();
  const lib = libraryLectures();
  const ready = lib.filter((l) => isReady(l) && l.category !== 'banks');
  const banks = lib.filter((l) => l.category === 'banks');
  const recent = [...state.progress.quizzes].slice(0, 3);
  const name = (state.user && state.user.name ? state.user.name.split(' ')[0] : 'there');
  const continueWith = ready
    .map((l) => ({ l, deck: deckStats(l), quiz: quizStats(l.id) }))
    .sort((a, b) => (b.deck.seen + b.quiz.attempts) - (a.deck.seen + a.quiz.attempts))
    .slice(0, 2);

  return `${appbar('StudyAI', { action: `<button class="iconbtn" data-act="toggle-theme" aria-label="Toggle theme">${icon('moon')}</button>` })}
  <main class="screen">
    <section class="hero">
      <div class="hero__inner">
        <div class="row row--between" style="align-items:flex-start">
          <div>
            <p class="small" style="margin-bottom:6px">${esc(greeting())}, ${esc(name)}</p>
            <div class="h1">Ready for<br />today's session?</div>
          </div>
          ${ring(tp.units, tp.goal, Math.min(tp.units, tp.goal) + '/' + tp.goal)}
        </div>
        <div class="hero__meta">
          <span class="hero__chip">${icon('flame', 'ic ic--sm')} ${streak()} day streak</span>
          <span class="hero__chip">${icon('book', 'ic ic--sm')} ${ready.length} lectures ready</span>
          ${banks.length ? `<span class="hero__chip">${icon('quiz', 'ic ic--sm')} ${banks.reduce((n, b) => n + b.mcqs.length, 0)} course questions</span>` : ''}
        </div>
      </div>
    </section>

    <div class="search" style="margin:18px 0 14px">
      ${icon('search')}
      <input placeholder="Search lectures, subjects, topics" data-act="search" value="${esc(state.__search || '')}" />
    </div>

    <div class="tiles" style="margin-bottom:20px">
      <button class="tile" data-act="quick" data-kind="summary">
        <div class="tile__icon" style="background:var(--purple-soft);color:var(--purple-deep)">${icon('book', 'ic ic--sm')}</div>
        <div class="tile__label">Summaries</div>
      </button>
      <button class="tile" data-act="quick" data-kind="mcq">
        <div class="tile__icon" style="background:#e6f0ff;color:#3d7bff">${icon('quiz', 'ic ic--sm')}</div>
        <div class="tile__label">Practice MCQs</div>
      </button>
      <button class="tile" data-act="quick" data-kind="cards">
        <div class="tile__icon" style="background:var(--green-soft);color:var(--green)">${icon('cards', 'ic ic--sm')}</div>
        <div class="tile__label">Flashcards</div>
      </button>
    </div>

    <div class="row row--between" style="margin-bottom:10px">
      <h2 class="h2">Continue studying</h2>
      <button class="linkbtn" data-act="go" data-to="library">See all</button>
    </div>
    <div class="stack" style="margin-bottom:22px">
      ${continueWith.length
        ? continueWith
            .map(({ l, deck, quiz }) => {
              const pctDone = deck.total ? Math.round((deck.seen / deck.total) * 100) : 0;
              return `<div class="card">
                <div class="row" style="align-items:flex-start">
                  <div class="item__thumb" style="${thumbStyle(subjectOf(l.subject).accent)}">${esc(subjectOf(l.subject).code)}</div>
                  <div class="grow">
                    <div class="item__title clamp2">${esc(l.title)}</div>
                    <div class="item__sub">${deck.known} known · ${deck.review} to review · ${quiz.attempts} quiz${quiz.attempts === 1 ? '' : 'zes'}</div>
                  </div>
                </div>
                <div style="margin:14px 0 12px">${meter(pctDone, 'linear-gradient(135deg,#8175e8,#5f7cf0)')}</div>
                <div class="row" style="gap:8px">
                  <button class="btn btn--soft btn--sm grow" data-act="open-lecture" data-id="${esc(l.id)}">${icon('book', 'ic ic--sm')} Summary</button>
                  <button class="btn btn--soft btn--sm grow" data-act="start-quiz" data-id="${esc(l.id)}">${icon('quiz', 'ic ic--sm')} Quiz</button>
                  <button class="btn btn--soft btn--sm grow" data-act="start-cards" data-id="${esc(l.id)}">${icon('cards', 'ic ic--sm')} Cards</button>
                </div>
              </div>`;
            })
            .join('')
        : `<div class="card empty">
            <div class="empty__icon">${icon('upload')}</div>
            <div class="h3" style="margin-bottom:6px">Nothing added yet</div>
            <p class="small">Upload a lecture and StudyAI builds the study set in seconds.</p>
          </div>`}
    </div>

    <div class="row row--between" style="margin-bottom:10px">
      <h2 class="h2">This week</h2>
      <span class="pill pill--purple">${state.progress.quizzes.length} quizzes</span>
    </div>
    <div class="card" style="margin-bottom:22px">
      ${barChart(days)}
      <div class="row row--between" style="margin-top:14px">
        <div><div class="stat__value">${days.reduce((n, d) => n + d.reviews, 0)}</div><div class="stat__label">cards reviewed</div></div>
        <div><div class="stat__value">${days.reduce((n, d) => n + d.minutes, 0)}m</div><div class="stat__label">study time</div></div>
        <div><div class="stat__value">${days.filter((d) => d.value > 0).length}/7</div><div class="stat__label">active days</div></div>
      </div>
    </div>

    ${recent.length
      ? `<h2 class="h2" style="margin-bottom:10px">Recent quizzes</h2>
        <div class="stack">${recent
          .map((q) => {
            const l = lectureById(q.lectureId);
            return `<div class="item" style="cursor:default">
              <div class="item__thumb" style="${thumbStyle(subjectOf(l ? l.subject : '').accent)}">${esc(l ? subjectOf(l.subject).code : 'QZ')}</div>
              <div class="grow"><div class="item__title truncate">${esc(l ? l.title : 'Lecture')}</div>
              <div class="item__sub">${q.correct}/${q.total} correct · ${esc(timeAgo(q.at))}</div></div>
              <span class="pill ${q.correct / q.total >= 0.7 ? 'pill--green' : 'pill--amber'}">${Math.round((q.correct / q.total) * 100)}%</span>
            </div>`;
          })
          .join('')}</div>`
      : ''}
  </main>
  <button class="fab" data-act="go" data-to="upload" aria-label="Upload a lecture">${icon('plus', 'ic ic--lg')}</button>
  ${tabbar('home')}`;
}

/* ---------------------------------------------------------------- library */
export function renderLibrary(v) {
  const filter = v.subject || 'All';
  const query = (state.__search || '').toLowerCase();
  const subjects = seedContent.subjects;
  let items = allLectures().filter((l) => state.library[l.id]);
  if (filter !== 'All') items = items.filter((l) => l.subject === filter);
  if (query) items = items.filter((l) => (l.title + ' ' + l.subject + ' ' + (l.topics || []).join(' ')).toLowerCase().includes(query));

  const bySubject = [];
  items.forEach((l) => {
    let g = bySubject.find((x) => x.name === l.subject);
    if (!g) {
      g = { name: l.subject, total: 0, groups: [] };
      bySubject.push(g);
    }
    g.total += 1;
    const cat = l.category || 'lectures';
    let c = g.groups.find((x) => x.key === cat);
    if (!c) {
      c = { key: cat, label: CATEGORY_LABEL[cat] || 'Lectures', items: [] };
      g.groups.push(c);
    }
    c.items.push(l);
  });
  bySubject.forEach((g) => g.groups.sort((a, b) => CATEGORY_ORDER.indexOf(a.key) - CATEGORY_ORDER.indexOf(b.key)));

  return `${appbar('Library', { action: `<button class="iconbtn" data-act="go" data-to="upload" aria-label="Upload">${icon('plus')}</button>` })}
  <main class="screen">
    <div class="search" style="margin-bottom:14px">
      ${icon('search')}
      <input placeholder="Search your lectures" data-act="search" value="${esc(state.__search || '')}" />
    </div>
    <div class="chips" style="margin-bottom:18px">
      <button class="chip" aria-pressed="${filter === 'All'}" data-act="filter-subject" data-subject="All">All · ${allLectures().filter((l) => state.library[l.id]).length}</button>
      ${subjects
        .map(
          (s) =>
            `<button class="chip" aria-pressed="${filter === s.name}" data-act="filter-subject" data-subject="${esc(s.name)}">${esc(shortSubject(s.name))} · ${s.lectures}</button>`,
        )
        .join('')}
    </div>
    ${bySubject.length
      ? bySubject
          .map(
            (g) => `<section style="margin-bottom:26px">
              <div class="row row--between" style="margin-bottom:12px">
                <h2 class="h3" style="font-size:16px">${esc(g.name)}</h2>
                <span class="pill pill--muted">${g.total} files</span>
              </div>
              ${g.groups
                .map(
                  (c) => `<div style="margin-bottom:14px">
                    <div class="grouphead">
                      <span class="typechip typechip--${c.key}">${esc(c.label)}</span>
                      <span class="grouphead__count">${c.items.length}</span>
                      <span class="grouphead__line"></span>
                    </div>
                    <div class="stack">${c.items.map((l) => lectureItem(l)).join('')}</div>
                  </div>`,
                )
                .join('')}
            </section>`,
          )
          .join('')
      : `<div class="card empty"><div class="empty__icon">${icon('search')}</div>
          <div class="h3" style="margin-bottom:6px">No lectures match</div>
          <p class="small">Try another subject or clear the search.</p></div>`}
  </main>
  <button class="fab" data-act="go" data-to="upload" aria-label="Upload a lecture">${icon('plus', 'ic ic--lg')}</button>
  ${tabbar('library')}`;
}

/* ------------------------------------------------------- course question bank */
function renderBank(v, lecture) {
  const accent = subjectOf(lecture.subject).accent;
  const quiz = quizStats(lecture.id);
  const notes = (state.library[lecture.id] && state.library[lecture.id].notes) || '';
  const tab = v.tab === 'notes' ? 'notes' : 'questions';
  const sections = lecture.sections || [];
  return `${appbar(lecture.subject, { back: true, action: `<a class="iconbtn" href="${esc(lecture.driveUrl)}" target="_blank" rel="noopener" aria-label="Open the original bank">${icon('doc')}</a>` })}
  <main class="screen">
    <div class="card" style="margin-bottom:16px">
      <div class="row" style="align-items:flex-start">
        <div class="item__thumb" style="${thumbStyle(accent)}">${esc(subjectOf(lecture.subject).code)}</div>
        <div class="grow">
          <div class="item__title" style="font-size:16px">${esc(lecture.title)}</div>
          <div class="item__sub">${esc(lecture.subject)}${lecture.sourceFile ? ' · ' + esc(lecture.sourceFile) : ''}</div>
          <span class="typechip typechip--banks" style="margin-top:6px">Course questions</span>
        </div>
      </div>
      <p class="small" style="margin-top:12px">These are your course's own questions with the course's answer key, not generated ones. ${lecture.mcqs.length} questions${sections.length > 1 ? ' in ' + sections.length + ' sections' : ''}.</p>
      <div class="row" style="margin-top:14px;gap:8px">
        <button class="btn btn--block" data-act="start-quiz" data-id="${esc(lecture.id)}">${icon('quiz', 'ic ic--sm')} Practise 8 random</button>
      </div>
      ${quiz.attempts ? `<p class="small" style="margin-top:10px">${quiz.attempts} attempt${quiz.attempts === 1 ? '' : 's'} so far, average ${quiz.average}%</p>` : ''}
    </div>
    <div class="tabs" style="margin-bottom:18px">
      <button data-act="tab" data-tab="questions" aria-pressed="${tab === 'questions'}">Sections</button>
      <button data-act="tab" data-tab="notes" aria-pressed="${tab === 'notes'}">Notes</button>
    </div>
    ${tab === 'notes'
      ? `<section class="card">
          <div class="tiny" style="margin-bottom:8px">Your notes</div>
          <textarea class="input" id="lecture-notes" placeholder="Anything you want to remember about this bank..." data-act="notes-input" data-id="${esc(lecture.id)}">${esc(notes)}</textarea>
          <button class="btn btn--soft btn--block btn--sm" style="margin-top:10px" data-act="save-notes" data-id="${esc(lecture.id)}">Save note</button>
        </section>`
      : `<div class="stack">${sections
          .map(
            (sec, i) => `<div class="card card--tight">
              <div class="row row--between">
                <div class="grow"><div class="item__title" style="font-size:14px">${esc(sec.title)}</div>
                <div class="item__sub">${sec.count} question${sec.count === 1 ? '' : 's'}</div></div>
                <button class="btn btn--soft btn--sm" data-act="start-quiz" data-id="${esc(lecture.id)}" data-section="${esc(sec.title)}">Practise</button>
              </div>
            </div>`,
          )
          .join('')}</div>`}
  </main>`;
}

/* ---------------------------------------------------------------- lecture */
export function renderLecture(v, id) {
  const lecture = lectureById(id);
  if (!lecture) return `${appbar('Not found', { back: true })}<main class="screen"><p class="body">That lecture is no longer in your library.</p></main>`;
  if (lecture.category === 'banks') return renderBank(v, lecture);
  const hasSummary = Boolean(lecture.summary && lecture.summary.keyPoints.length);
  const hasMcqs = Boolean(lecture.mcqs && lecture.mcqs.length);
  const hasCards = Boolean(lecture.cards && lecture.cards.length);
  let tab = v.tab || 'summary';
  if ((tab === 'summary' && !hasSummary) || (tab === 'mcqs' && !hasMcqs) || (tab === 'cards' && !hasCards)) {
    tab = hasSummary ? 'summary' : hasMcqs ? 'mcqs' : hasCards ? 'cards' : 'notes';
  }
  const accent = subjectOf(lecture.subject).accent;
  const deck = deckStats(lecture);
  const quiz = quizStats(lecture.id);
  const notes = (state.library[lecture.id] && state.library[lecture.id].notes) || '';

  const head = `<main class="screen">
    <div class="card" style="margin-bottom:16px">
      <div class="row" style="align-items:flex-start">
        <div class="item__thumb" style="${thumbStyle(accent)}">${esc(subjectOf(lecture.subject).code)}</div>
        <div class="grow">
          <div class="item__title" style="font-size:16px">${esc(lecture.title)}</div>
          <div class="item__sub">${esc(lecture.subject)} · ${lecture.pages} page${lecture.pages === 1 ? '' : 's'}${lecture.readingMinutes ? ` · ${lecture.readingMinutes} min read` : ''}${lecture.ocr ? ' · read with OCR' : ''}</div>
          ${lecture.curated ? '<span class="pill pill--green" style="margin-top:6px">Curated deck</span>' : ''}
        </div>
      </div>
      ${isReady(lecture)
        ? `<div class="row" style="margin-top:14px;gap:8px">
            <button class="btn btn--soft btn--sm grow" data-act="start-quiz" data-id="${esc(lecture.id)}">${icon('quiz', 'ic ic--sm')} Quiz</button>
            <button class="btn btn--soft btn--sm grow" data-act="start-cards" data-id="${esc(lecture.id)}">${icon('cards', 'ic ic--sm')} Cards</button>
            <a class="btn btn--ghost btn--sm" style="flex:none" href="${esc(lecture.driveUrl)}" target="_blank" rel="noopener" aria-label="Open original PDF">${icon('doc', 'ic ic--sm')}</a>
          </div>`
        : `<div class="note" style="margin-top:14px">${icon('lock', 'ic ic--sm')} This file is slide images with no readable text layer, so StudyAI cannot build a study set from it. Open the PDF in Drive to read it.</div>
           <a class="btn btn--ghost btn--block btn--sm" style="margin-top:10px" href="${esc(lecture.driveUrl)}" target="_blank" rel="noopener">${icon('doc', 'ic ic--sm')} Open in Drive</a>`}
    </div>
    <div class="tabs" style="margin-bottom:18px">
      ${[
        ['summary', 'Summary', Boolean(lecture.summary && lecture.summary.keyPoints.length)],
        ['mcqs', 'MCQs', Boolean(lecture.mcqs && lecture.mcqs.length)],
        ['cards', 'Cards', Boolean(lecture.cards && lecture.cards.length)],
        ['notes', 'Notes', true],
      ]
        .filter(([, , on]) => on)
        .map(([key, label]) => `<button data-act="tab" data-tab="${key}" aria-pressed="${tab === key}">${label}</button>`)
        .join('')}
    </div>
    <div data-tab-body>`;

  let body = '';
  if (tab === 'summary') {
    if (!isReady(lecture)) body = `<div class="card empty"><div class="empty__icon">${icon('doc')}</div><p class="small">No text to summarise in this file.</p></div>`;
    else {
      const s = lecture.summary;
      const concise = state.settings.summaryLength === 'concise';
      body = `<div class="segmented" style="margin-bottom:16px">
          <button data-act="summary-length" data-value="concise" aria-pressed="${concise}">Concise</button>
          <button data-act="summary-length" data-value="detailed" aria-pressed="${!concise}">Detailed</button>
        </div>
        <section class="card" style="margin-bottom:12px">
          <div class="tiny" style="margin-bottom:10px">Key points</div>
          <ul class="bullets">${s.keyPoints.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </section>
        ${!concise && s.sections.length
          ? s.sections
              .map(
                (sec) => `<section class="card" style="margin-bottom:12px">
                  <div class="tiny" style="margin-bottom:10px">${esc(sec.title)}</div>
                  <ul class="bullets">${sec.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
                </section>`,
              )
              .join('')
          : ''}
        ${s.definitions && s.definitions.length
          ? `<section class="card" style="margin-bottom:12px">
              <div class="tiny" style="margin-bottom:10px">Definitions</div>
              <div class="stack--sm">${s.definitions
                .map((d) => `<div><div class="h3" style="font-size:14px">${esc(d.term)}</div><p class="small">${esc(d.definition)}</p></div>`)
                .join('')}</div>
            </section>`
          : ''}
        ${!concise && s.revision && s.revision.length
          ? `<section class="card" style="margin-bottom:12px">
              <div class="tiny" style="margin-bottom:10px">For revision</div>
              <ul class="bullets">${s.revision.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
            </section>`
          : ''}
        <button class="btn btn--block" data-act="mark-read" data-id="${esc(lecture.id)}">
          ${icon('check', 'ic ic--sm')} ${state.progress.summariesRead[lecture.id] ? 'Marked as read' : 'Mark summary as read'}
        </button>
        <p class="small" style="text-align:center;margin-top:12px">Built from your own lecture text. Nothing was added from outside it.</p>`;
    }
  } else if (tab === 'mcqs') {
    body = isReady(lecture)
      ? `<section class="card" style="margin-bottom:12px">
          <div class="row row--between"><div><div class="h3">${lecture.mcqs.length} questions ready</div>
          <p class="small">Generated from this lecture, with explanations.</p></div>
          <span class="pill ${quiz.average >= 70 ? 'pill--green' : 'pill--amber'}">${quiz.attempts ? quiz.average + '% avg' : 'new'}</span></div>
          <button class="btn btn--block" style="margin-top:14px" data-act="start-quiz" data-id="${esc(lecture.id)}">${icon('quiz', 'ic ic--sm')} Start practice</button>
          <button class="btn btn--ghost btn--block btn--sm" style="margin-top:8px" data-act="start-quiz" data-id="${esc(lecture.id)}" data-mode="exam">Exam mode · feedback at the end</button>
        </section>
        ${state.progress.quizzes.filter((q) => q.lectureId === lecture.id).length
          ? `<section class="card"><div class="tiny" style="margin-bottom:8px">Previous attempts</div>
              ${state.progress.quizzes
                .filter((q) => q.lectureId === lecture.id)
                .slice(0, 5)
                .map((q) => `<div class="kv"><span>${esc(timeAgo(q.at))} · ${esc(q.mode)}</span><span>${q.correct}/${q.total}</span></div>`)
                .join('')}</section>`
          : ''}`
      : `<div class="card empty"><div class="empty__icon">${icon('quiz')}</div><p class="small">This file has no readable text, so there are no questions yet.</p></div>`;
  } else if (tab === 'cards') {
    body = isReady(lecture)
      ? `<section class="card" style="margin-bottom:12px">
          <div class="row row--between"><div><div class="h3">${deck.total} cards</div>
          <p class="small">${deck.known} known · ${deck.review} to review · ${deck.total - deck.seen} new</p></div>
          ${ring(deck.seen, deck.total, Math.round((deck.seen / Math.max(1, deck.total)) * 100) + '%')}</div>
          <button class="btn btn--block" style="margin-top:14px" data-act="start-cards" data-id="${esc(lecture.id)}">${icon('cards', 'ic ic--sm')} Review deck</button>
        </section>
        <section class="card"><div class="tiny" style="margin-bottom:10px">Deck preview</div>
          <div class="stack--sm">${lecture.cards
            .slice(0, 4)
            .map((c, i) => `<div class="row"><span class="pill ${cardState(lecture.id, i) === 'known' ? 'pill--green' : cardState(lecture.id, i) === 'review' ? 'pill--amber' : 'pill--muted'}">${cardState(lecture.id, i) === 'known' ? 'known' : cardState(lecture.id, i) === 'review' ? 'review' : 'new'}</span><div class="grow small clamp2">${esc(c.front)}</div></div>`)
            .join('')}</div>
        </section>`
      : `<div class="card empty"><div class="empty__icon">${icon('cards')}</div><p class="small">No cards for this file.</p></div>`;
  } else {
    body = `<section class="card">
      <div class="tiny" style="margin-bottom:8px">Your notes</div>
      <textarea class="input" id="lecture-notes" placeholder="Anything you want to remember about this lecture..." data-act="notes-input" data-id="${esc(lecture.id)}">${esc(notes)}</textarea>
      <button class="btn btn--soft btn--block btn--sm" style="margin-top:10px" data-act="save-notes" data-id="${esc(lecture.id)}">Save note</button>
    </section>`;
  }

  return `${appbar(lecture.subject, { back: true, action: `<a class="iconbtn" href="${esc(lecture.driveUrl)}" target="_blank" rel="noopener" aria-label="Open original">${icon('doc')}</a>` })}
    ${head}${body}</div></main>`;
}

/* ------------------------------------------------------------------- quiz */
export function renderQuiz(v, id) {
  const lecture = lectureById(id);
  if (!lecture || !lecture.mcqs) return `${appbar('Quiz', { back: true })}<main class="screen"><p class="body">No questions for this lecture.</p></main>`;
  const session = v.quiz;
  if (!session || session.lectureId !== id) {
    return `${appbar('Quiz', { back: true })}
    <main class="screen">
      <div class="card">
        <div class="h2" style="margin-bottom:6px">${esc(lecture.title)}</div>
        <p class="small">${lecture.mcqs.length} questions · pick an answer to see the explanation straight away.</p>
        <button class="btn btn--block" style="margin-top:16px" data-act="start-quiz" data-id="${esc(lecture.id)}">Start</button>
      </div>
    </main>`;
  }
  if (session.done) {
    const pctScore = Math.round((session.correct / session.total) * 100);
    const wrong = session.answers.filter((a) => !a.correct);
    return `${appbar('Result', { back: true })}
    <main class="screen">
      <div class="hero" style="text-align:center;padding:28px">
        <div class="hero__inner">
          <div class="tiny" style="color:rgba(255,255,255,.7);margin-bottom:8px">Your score</div>
          <div style="font-size:52px;font-weight:800;letter-spacing:-2px">${pctScore}%</div>
          <p class="small" style="margin-top:6px">${session.correct} of ${session.total} correct</p>
        </div>
      </div>
      <div class="stack" style="margin-top:16px">
        <button class="btn btn--block" data-act="start-quiz" data-id="${esc(lecture.id)}">Try again</button>
        <button class="btn btn--ghost btn--block" data-act="open-lecture" data-id="${esc(lecture.id)}">Back to lecture</button>
      </div>
      ${wrong.length
        ? `<h2 class="h2" style="margin:22px 0 10px">Review what you missed</h2>
          <div class="stack">${wrong
            .map(
              (a) => `<div class="card">
                <p class="small" style="margin-bottom:8px">${esc(a.prompt)}</p>
                <div class="pill pill--red" style="margin-bottom:6px">You answered: ${esc(a.picked)}</div>
                <div class="pill pill--green" style="margin-bottom:10px">Correct: ${esc(a.correct)}</div>
                <p class="small">${esc(a.explanation)}</p>
              </div>`,
            )
            .join('')}</div>`
        : `<div class="card" style="margin-top:16px;text-align:center"><div class="h3">Clean sweep</div><p class="small">Every answer correct. Try exam mode for a harder run.</p></div>`}
    </main>`;
  }
  const q = session.questions[session.index];
  const answered = session.picked != null;
  return `${appbar('Question ' + (session.index + 1) + ' of ' + session.total, { back: true })}
  <main class="screen">
    <div class="progressbar" style="margin-bottom:20px"><span style="width:${Math.round((session.index / session.total) * 100)}%"></span></div>
    <div class="row" style="margin-bottom:14px;gap:8px">
      <span class="pill pill--purple">${q.difficulty === 'course' ? 'Course question' : esc(q.difficulty)}</span>
      <span class="pill pill--muted">${session.correct} correct so far</span>
    </div>
    <div class="card" style="margin-bottom:16px">${q.section ? `<div class="tiny" style="margin-bottom:8px">${esc(q.section)}</div>` : ''}<p style="font-size:16px;line-height:1.55;font-weight:600">${esc(q.prompt)}</p></div>
    <div class="stack">
      ${q.options
        .map((opt, i) => {
          let st = '';
          if (answered) {
            if (i === q.answer) st = 'correct';
            else if (i === session.picked) st = 'wrong';
          } else if (session.selected === i) st = 'selected';
          return `<button class="option" data-state="${st}" data-act="answer" data-index="${i}" ${answered ? 'disabled' : ''}>
            <span class="option__key">${'ABCD'[i]}</span><span class="grow">${esc(opt)}</span>
            ${st === 'correct' ? icon('check', 'ic ic--sm') : ''}${st === 'wrong' ? icon('close', 'ic ic--sm') : ''}
          </button>`;
        })
        .join('')}
    </div>
    ${answered && session.showFeedback
      ? `<div class="card" style="margin-top:14px;background:${session.selected === q.answer ? 'var(--green-soft)' : 'var(--red-soft)'}">
          <div class="h3" style="color:${session.selected === q.answer ? 'var(--green)' : 'var(--red)'};margin-bottom:6px">
            ${session.selected === q.answer ? 'Correct' : 'Not quite'}
          </div>
          <p class="small" style="color:var(--text)">${esc(q.explanation)}</p>
        </div>
        <button class="btn btn--block" style="margin-top:14px" data-act="next-question">
          ${session.index + 1 === session.total ? 'See result' : 'Next question'}
        </button>`
      : ''}
    ${answered && !session.showFeedback
      ? `<button class="btn btn--block" style="margin-top:14px" data-act="next-question">${session.index + 1 === session.total ? 'Finish' : 'Next question'}</button>`
      : ''}
  </main>`;
}

/* ------------------------------------------------------------- flashcards */
export function renderFlashcards(v, id) {
  const lecture = lectureById(id);
  if (!lecture || !lecture.cards) return `${appbar('Flashcards', { back: true })}<main class="screen"><p class="body">No deck for this lecture.</p></main>`;
  const session = v.cards;
  if (!session || session.lectureId !== id) {
    const deck = deckStats(lecture);
    return `${appbar('Flashcards', { back: true })}
    <main class="screen">
      <div class="card" style="text-align:center">
        <div class="empty__icon" style="margin:0 auto 14px">${icon('cards')}</div>
        <div class="h2" style="margin-bottom:6px">${deck.total} cards</div>
        <p class="small">${deck.known} known · ${deck.review} to review · ${deck.total - deck.seen} new</p>
        <button class="btn btn--block" style="margin-top:16px" data-act="start-cards" data-id="${esc(lecture.id)}">Start review</button>
      </div>
    </main>`;
  }
  if (session.done) {
    return `${appbar('Deck done', { back: true })}
    <main class="screen">
      <div class="card" style="text-align:center;padding:28px">
        <div class="empty__icon" style="margin:0 auto 14px">${icon('check')}</div>
        <div class="h2">Deck reviewed</div>
        <p class="small" style="margin-top:6px">${session.known} marked known · ${session.review} to review</p>
      </div>
      <div class="stack" style="margin-top:16px">
        <button class="btn btn--block" data-act="start-cards" data-id="${esc(lecture.id)}">Go again</button>
        <button class="btn btn--ghost btn--block" data-act="open-lecture" data-id="${esc(lecture.id)}">Back to lecture</button>
      </div>
    </main>`;
  }
  const card = session.cards[session.index];
  const flipped = Boolean(v.flipped);
  return `${appbar((session.index + 1) + ' / ' + session.cards.length, { back: true })}
  <main class="screen">
    <div class="progressbar" style="margin-bottom:22px"><span style="width:${Math.round((session.index / session.cards.length) * 100)}%"></span></div>
    <div class="flip" data-flipped="${flipped}" data-act="flip">
      <div class="flip__inner">
        <div class="flip__face">
          <div class="tiny" style="margin-bottom:12px">${card.kind === 'definition' ? 'Term' : 'Fill the gap'}</div>
          <p style="font-size:19px;line-height:1.45;font-weight:700">${esc(card.front)}</p>
          <div class="flip__hint">Tap the card to reveal</div>
        </div>
        <div class="flip__face flip__face--back">
          <div class="tiny" style="margin-bottom:12px;color:rgba(255,255,255,.6)">Answer</div>
          <p style="font-size:17px;line-height:1.5;font-weight:600">${esc(card.back)}</p>
          <div class="flip__hint">Tap to flip back</div>
        </div>
      </div>
    </div>
    <div class="row" style="margin-top:20px;gap:10px">
      <button class="btn btn--ghost grow" data-act="card-review">${icon('close', 'ic ic--sm')} Review</button>
      <button class="btn grow" data-act="card-known">${icon('check', 'ic ic--sm')} Known</button>
    </div>
    <p class="small" style="text-align:center;margin-top:14px">${session.known} known · ${session.review} to review</p>
  </main>`;
}

/* ------------------------------------------------------------------ tutor */
export function renderTutor(v) {
  const messages = v.chat || [];
  const lectures = libraryLectures().filter(isReady);
  const active = v.tutorLecture && lectureById(v.tutorLecture) ? lectureById(v.tutorLecture) : lectures[0];
  return `${appbar('AI Tutor', { action: `<button class="iconbtn" data-act="go" data-to="settings" aria-label="Settings">${icon('sun')}</button>` })}
  <main class="screen">
    <div class="note" style="margin-bottom:14px">
      ${icon('lock', 'ic ic--sm')} The AI Tutor needs an OpenAI key, which this build does not ship with. Until a key is added, the tutor answers by searching your own lecture text and showing the lines that match. It is labelled that way in every reply.
    </div>
    <div class="chips" style="margin-bottom:14px">
      ${lectures
        .slice(0, 6)
        .map(
          (l) => `<button class="chip" aria-pressed="${active && active.id === l.id}" data-act="tutor-lecture" data-id="${esc(l.id)}">${esc(l.title.split(' - ').slice(-1)[0])}</button>`,
        )
        .join('')}
    </div>
    <div class="stack" data-chat style="min-height:220px;margin-bottom:16px">
      ${messages.length
        ? messages
            .map(
              (m) => `<div class="card" style="align-self:${m.role === 'user' ? 'flex-end' : 'flex-start'};max-width:88%;${m.role === 'user' ? 'background:var(--grad-purple);color:#fff;border:0' : ''}">
                ${m.role === 'bot' && m.offline ? `<div class="pill pill--amber" style="margin-bottom:8px">Offline search · not an AI answer</div>` : ''}
                <p class="small" style="${m.role === 'user' ? 'color:#fff;font-size:14px' : 'color:var(--text);font-size:14px'}">${esc(m.text)}</p>
                ${m.refs && m.refs.length ? `<div class="stack--sm" style="margin-top:10px">${m.refs.map((r) => `<div class="small" style="border-left:2px solid var(--purple);padding-left:9px">${esc(r)}</div>`).join('')}</div>` : ''}
              </div>`,
            )
            .join('')
        : `<div class="card empty"><div class="empty__icon">${icon('spark')}</div>
            <div class="h3" style="margin-bottom:6px">Ask about a lecture</div>
            <p class="small">Try “what causes edema”, “difference between thrombosis and embolism”, or “define surfactants”.</p></div>`}
    </div>
    <form class="row" data-act="chat-send" style="gap:8px;position:sticky;bottom:96px">
      <input class="input grow" name="message" placeholder="Ask about ${esc(active ? active.title : 'a lecture')}..." autocomplete="off" />
      <button class="btn" type="submit" style="width:52px;padding:0" aria-label="Send">${icon('send', 'ic ic--sm')}</button>
    </form>
  </main>
  ${tabbar('tutor')}`;
}

/* --------------------------------------------------------------- progress */
export function renderProgress() {
  const days = activityDays(7);
  const quizzes = state.progress.quizzes;
  const avg = quizzes.length ? Math.round(quizzes.reduce((n, q) => n + (q.correct / q.total) * 100, 0) / quizzes.length) : 0;
  const lib = libraryLectures().filter(isReady);
  const cardsReviewed = Object.keys(state.progress.cards).length;
  const weak = weakTopics(3);
  const subjects = seedContent.subjects
    .map((s) => {
      const items = lib.filter((l) => l.subject === s.name);
      const decks = items.reduce((n, l) => n + deckStats(l).known, 0);
      const totalCards = items.reduce((n, l) => n + deckStats(l).total, 0);
      return { ...s, items: items.length, value: totalCards ? Math.round((decks / totalCards) * 100) : 0 };
    })
    .filter((s) => s.items);

  return `${appbar('Progress', { action: `<button class="iconbtn" data-act="go" data-to="settings" aria-label="Settings">${icon('sun')}</button>` })}
  <main class="screen">
    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="stat__icon">${icon('book', 'ic ic--sm')}</div><div class="stat__value">${lib.length}</div><div class="stat__label">lectures ready</div></div>
      <div class="stat"><div class="stat__icon" style="background:#e6f0ff;color:#3d7bff">${icon('quiz', 'ic ic--sm')}</div><div class="stat__value">${quizzes.length}</div><div class="stat__label">quizzes taken</div></div>
      <div class="stat"><div class="stat__icon" style="background:var(--green-soft);color:var(--green)">${icon('target', 'ic ic--sm')}</div><div class="stat__value">${avg}%</div><div class="stat__label">average score</div></div>
      <div class="stat"><div class="stat__icon" style="background:var(--amber-soft);color:var(--amber)">${icon('cards', 'ic ic--sm')}</div><div class="stat__value">${cardsReviewed}</div><div class="stat__label">cards reviewed</div></div>
    </div>

    <section class="card" style="margin-bottom:16px">
      <div class="row row--between" style="margin-bottom:12px"><h2 class="h3">Study activity</h2><span class="pill pill--purple">${streak()} day streak</span></div>
      ${barChart(days)}
    </section>

    <section class="card" style="margin-bottom:16px">
      <h2 class="h3" style="margin-bottom:14px">Subject mastery</h2>
      <div class="stack">
        ${subjects
          .map(
            (s) => `<div>
              <div class="row row--between" style="margin-bottom:6px"><span class="small" style="font-weight:650;color:var(--text)">${esc(s.name)}</span><span class="small">${s.value}%</span></div>
              ${meter(s.value, s.accent)}
            </div>`,
          )
          .join('')}
      </div>
    </section>

    <section class="card">
      <h2 class="h3" style="margin-bottom:12px">Weak topics</h2>
      ${weak.length
        ? `<div class="stack--sm">${weak
            .map((w) => {
              const l = lectureById(w.lectureId);
              return `<button class="row" style="width:100%;text-align:left" data-act="open-lecture" data-id="${esc(w.lectureId)}">
                <div class="grow"><div class="item__title">${esc(l ? l.title : 'Lecture')}</div><div class="item__sub">${w.correct}/${w.total} correct</div></div>
                <span class="pill ${w.pct < 50 ? 'pill--red' : 'pill--amber'}">${w.pct}%</span>
              </button>`;
            })
            .join('')}</div>`
        : `<p class="small">Take a few quizzes and StudyAI will point out the lectures that need another pass.</p>`}
    </section>
  </main>
  ${tabbar('progress')}`;
}

/* ---------------------------------------------------------------- profile */
export function renderProfile() {
  const user = state.user || { name: 'Student', email: '' };
  const lib = libraryLectures();
  return `${appbar('Profile', { action: `<button class="iconbtn" data-act="go" data-to="settings" aria-label="Settings">${icon('sun')}</button>` })}
  <main class="screen">
    <div class="card" style="text-align:center;margin-bottom:16px">
      <div class="avatar" style="margin:0 auto 12px">${esc(initials(user.name))}</div>
      <div class="h2">${esc(user.name)}</div>
      <p class="small" style="margin-top:4px">${esc(user.email || 'Local account')}</p>
      <div class="row" style="justify-content:center;gap:8px;margin-top:12px">
        <span class="pill pill--purple">${streak()} day streak</span>
        <span class="pill pill--green">${lib.filter(isReady).length} lectures</span>
      </div>
    </div>
    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="stat__value">${state.progress.quizzes.length}</div><div class="stat__label">quizzes taken</div></div>
      <div class="stat"><div class="stat__value">${Object.keys(state.progress.cards).length}</div><div class="stat__label">cards reviewed</div></div>
    </div>
    <div class="card" style="padding:6px 16px;margin-bottom:16px">
      ${[
        ['settings', 'sun', 'Settings & appearance'],
        ['library', 'library', 'My library'],
        ['progress', 'chart', 'Progress dashboard'],
      ]
        .map(
          ([to, ic, label]) => `<button class="kv" style="width:100%;align-items:center" data-act="go" data-to="${to}">
            <span class="row" style="gap:10px;color:var(--text);font-weight:650">${icon(ic, 'ic ic--sm')} ${esc(label)}</span><span>${icon('back', 'ic ic--sm')}</span>
          </button>`,
        )
        .join('')}
    </div>
    <button class="btn btn--ghost btn--block" data-act="sign-out">Sign out</button>
    <p class="small" style="text-align:center;margin-top:14px">StudyAI · local build · nothing leaves your device</p>
  </main>
  ${tabbar('profile')}`;
}

/* --------------------------------------------------------------- settings */
export function renderSettings() {
  const s = state.settings;
  const theme = s.theme;
  return `${appbar('Settings', { back: true })}
  <main class="screen">
    <section class="card" style="margin-bottom:14px">
      <div class="tiny" style="margin-bottom:12px">Appearance</div>
      <div class="segmented">
        ${[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]
          .map(([val, label]) => `<button data-act="theme" data-value="${val}" aria-pressed="${theme === val}">${label}</button>`)
          .join('')}
      </div>
    </section>

    <section class="card" style="margin-bottom:14px">
      <div class="tiny" style="margin-bottom:12px">Study preferences</div>
      <div class="kv"><span>Daily goal</span><span>${s.dailyGoal} sessions</span></div>
      <div class="segmented" style="margin:10px 0 16px">
        ${[1, 2, 3, 5]
          .map((n) => `<button data-act="daily-goal" data-value="${n}" aria-pressed="${s.dailyGoal === n}">${n}</button>`)
          .join('')}
      </div>
      <div class="kv"><span>Default summary</span><span>${s.summaryLength === 'concise' ? 'Concise' : 'Detailed'}</span></div>
      <div class="segmented" style="margin-top:10px">
        <button data-act="summary-length" data-value="concise" aria-pressed="${s.summaryLength === 'concise'}">Concise</button>
        <button data-act="summary-length" data-value="detailed" aria-pressed="${s.summaryLength !== 'concise'}">Detailed</button>
      </div>
    </section>

    <section class="card" style="margin-bottom:14px">
      <div class="tiny" style="margin-bottom:12px">Language</div>
      <div class="segmented">
        <button aria-pressed="true" data-act="lang" data-value="en">English</button>
        <button aria-pressed="false" data-act="lang" data-value="ar" disabled>العربية · soon</button>
      </div>
      <p class="small" style="margin-top:10px">Lecture text is a mix of English and Arabic notes, so the interface starts in English.</p>
    </section>

    <section class="card" style="margin-bottom:14px">
      <div class="row row--between">
        <div><div class="h3" style="font-size:14px">Notifications</div><p class="small">Study reminders on this device</p></div>
        <button class="chip" aria-pressed="${s.notifications}" data-act="toggle-notifications">${s.notifications ? 'On' : 'Off'}</button>
      </div>
    </section>

    <section class="card" style="margin-bottom:14px">
      <div class="tiny" style="margin-bottom:12px">Account</div>
      <div class="kv"><span>Name</span><span>${esc(state.user ? state.user.name : 'Student')}</span></div>
      <div class="kv"><span>Email</span><span>${esc(state.user ? state.user.email : '')}</span></div>
      <div class="kv"><span>Storage</span><span>${Math.round(JSON.stringify(state).length / 1024)} KB on device</span></div>
      <button class="btn btn--danger btn--block btn--sm" style="margin-top:14px" data-act="delete-account">${icon('trash', 'ic ic--sm')} Delete local account and data</button>
    </section>

    <section class="card">
      <div class="tiny" style="margin-bottom:10px">About</div>
      <p class="small">StudyAI build 0.1 · static web app, installable, works offline. Summaries, MCQs and flashcards were generated from your own lecture files; the originals stay in your Drive.</p>
      <p class="small" style="margin-top:8px">AI Tutor is the one feature that needs an API key. Everything else runs on the device.</p>
    </section>
  </main>`;
}

/* ----------------------------------------------------------------- upload */
export function renderUpload(v) {
  const generating = Boolean(v.generating);
  return `${appbar('Add a lecture', { back: true })}
  <main class="screen">
    ${generating
      ? `<div class="card" style="text-align:center;padding:34px">
          <div class="spinner" style="margin:0 auto 18px"></div>
          <div class="h3">Building your study set</div>
          <p class="small" style="margin-top:6px">Reading the text, pulling key points, writing questions and cards.</p>
        </div>`
      : `<form class="stack" data-act="upload-submit">
          <div class="field">
            <label for="title">Lecture title</label>
            <input class="input" id="title" name="title" placeholder="e.g. Lecture 4 - Thrombosis" required />
          </div>
          <div class="field">
            <label for="subject">Subject</label>
            <select class="input" id="subject" name="subject">
              ${seedContent.subjects.map((s) => `<option value="${esc(s.name)}">${esc(s.name)}</option>`).join('')}
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="field">
            <label for="file">Text file (.txt, .md)</label>
            <input id="file" name="file" type="file" accept=".txt,.md,text/plain,text/markdown" data-act="file-input" style="display:none" />
            <label class="filebtn" for="file">${icon('upload', 'ic ic--sm')} <span data-file-label>Choose a .txt or .md file</span></label>
          </div>
          <div class="divider">or paste the text</div>
          <div class="field">
            <textarea class="input" name="text" placeholder="Paste your lecture notes here..." style="min-height:150px"></textarea>
          </div>
          ${v.error ? `<div class="note" style="background:var(--red-soft);color:var(--red)">${esc(v.error)}</div>` : ''}
          <button class="btn btn--block" type="submit">${icon('spark', 'ic ic--sm')} Generate summary, MCQs and cards</button>
          <p class="small" style="text-align:center">Runs entirely on this device. Your text is never uploaded.</p>
        </form>
        <details class="help">
          <summary>${icon('doc', 'ic ic--sm')} How to add a lecture, including scanned PDFs</summary>
          <div class="stack--sm" style="margin-top:12px">
            <p class="small">StudyAI needs text. A PDF with a real text layer can be opened, copied and pasted. A scanned PDF, or a deck that is just pictures of slides, has no text to copy, and no study set can be built from it.</p>
            <div class="help__step"><span class="help__num">1</span><div><div class="h3" style="font-size:14px">Get the text out of a scanned PDF</div><p class="small">In Google Drive, right-click the PDF, then Open with, then Google Docs. Drive reads the scanned pages and gives you a document with the text in it. If the file is too big to convert, convert it in parts.</p></div></div>
            <div class="help__step"><span class="help__num">2</span><div><div class="h3" style="font-size:14px">Copy it here</div><p class="small">Select the text in that Google Doc and paste it in the box above, or save it as a .txt file and choose the file. Give the lecture a title and pick the subject.</p></div></div>
            <div class="help__step"><span class="help__num">3</span><div><div class="h3" style="font-size:14px">Press generate</div><p class="small">The summary, questions and cards are built on your phone in a second or two. Nothing is sent anywhere.</p></div></div>
            <p class="small" style="margin-top:6px">What works best: whole sentences and clear lines such as “Thrombosis: formation of a solid mass of blood elements and fibrin”. Bullet fragments and table cells still work, but they produce fewer usable cards.</p>
          </div>
        </details>`}
  </main>`;
}
