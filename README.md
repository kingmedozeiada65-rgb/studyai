# StudyAI

A study assistant for your own lecture files. It turns a lecture into a summary, a set of
multiple-choice questions and a flashcard deck, and then lets you practise them.

It is a static web app: no build step, no server, no accounts, no API keys. It installs on a
phone as a PWA and keeps working with no internet.

## What is in here

```
index.html               app shell, icon sprite, PWA hooks
styles.css               the design system (colours, cards, tabs, quiz states, dark mode)
src/main.js              router, events, quiz/flashcard sessions, offline tutor
src/screens.js           every screen as a render function
src/store.js             local state, progress, streaks, persistence
src/gen.js               on-device generator: summary, MCQs, flashcards from pasted text
src/ui.js                small view helpers (icons, rings, charts, toast)
src/data/content.js      the generated study material (see below)
tools/build_content.py   offline generator that built src/data/content.js from the PDFs
sw.js                    service worker: caches the shell so the app opens offline
manifest.webmanifest     PWA manifest
.github/workflows/pages.yml   deploys the repo to GitHub Pages on every push to main
```

## Run it

```bash
python3 -m http.server 8080     # then open http://localhost:8080
```

Opening `index.html` from the filesystem also works, except for the service worker.

Add `?preview=1` to the URL to seed a demo account and a week of activity.

## Where the study material comes from

`tools/build_content.py` reads the text extracted from the semester-3 lecture PDFs and writes
`src/data/content.js`. For each file it pulls key points, definitions, cloze questions and
flashcards **from that file's own sentences**; nothing is invented. Files that are only slide
images (no text layer) are listed in the library with a link to the original PDF in Drive.

The PDFs themselves are not in this repo. Each lecture links back to its Google Drive file.

To rebuild after adding a lecture:

```bash
pdftotext "Lecture.pdf" /tmp/raw/"Lecture.txt"
# add the file to MANIFEST in tools/build_content.py, then:
python3 tools/build_content.py /tmp/raw > src/data/content.js
```

## What works

- Onboarding, local sign-up/sign-in (password hashed with SHA-256, stored on the device)
- Library with subjects, search, per-file status
- Summary view with concise/detailed modes, key points, definitions, revision list
- MCQ practice with instant explanations, exam mode, scoring and review of wrong answers
- Flashcard decks with flip animation and Known / Review marking
- Progress: streak, activity chart, subject mastery, weak topics, average score
- Notes per lecture, dark mode, daily goal, delete-my-data
- Upload: paste text or drop a `.txt`, generate a study set on the device
- Offline: service worker caches the shell; all data is in localStorage

## What needs a key

The AI Tutor tab is a chat interface that currently answers by searching your lecture text and
showing the matching lines, clearly labelled as offline search rather than an AI answer. Real
AI answers need an OpenAI key and a small server to keep that key private; the app is built so
that only this one feature changes when that is added.

## Privacy

Everything runs on the device. No analytics, no network calls at runtime, no accounts on a
server. Clearing site data removes all of it.
