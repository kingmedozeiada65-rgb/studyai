/* On-device study-material generator.
 *
 * This is the same extraction the repo's build script runs over the lecture
 * PDFs, ported to the browser so a pasted lecture or a .txt file can be turned
 * into a summary, MCQs and flashcards with no server and no API key.
 * It only ever reuses the student's own sentences; it never invents facts.
 */

const STOP = new Set(
  ('a about above after again against all am an and any are as at be because been before being below between both but by can cannot could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with you your yours also may might must shall would using used use one two three four five fig figure table chapter lecture slide slides dr prof eg ie etc vs within among upon due per via page part first second third name type types term meaning example examples point points cause causes process features feature key drugs drug notes note summary revision sheet'
  ).split(' '),
);

const ARABIC = /[\u0600-\u06FF]/;

export function cleanLines(raw) {
  const counts = new Map();
  const lines = raw.replace(/\f/g, '\n').split('\n').map((l) => l.replace(/\s{2,}/g, ' ').trim());
  lines.forEach((l) => {
    if (l.length >= 3 && l.length <= 70) counts.set(l, (counts.get(l) || 0) + 1);
  });
  const out = [];
  for (const line of lines) {
    if (!line) continue;
    if (ARABIC.test(line)) {
      const letters = (line.match(/[A-Za-z\u0600-\u06FF]/g) || []).length;
      const arabic = (line.match(/[\u0600-\u06FF]/g) || []).length;
      if (!letters || arabic > letters * 0.25) continue;
    }
    if ((counts.get(line) || 0) >= 4 && line.length < 70) continue;
    if (/^[\d\s./|–-]{1,14}$/.test(line)) continue;
    if ((line.match(/[^A-Za-z]/g) || []).length > line.length - 3) continue;
    out.push(line);
  }
  return out;
}

export function makePoints(lines) {
  const points = [];
  const seen = new Set();
  for (const line of lines) {
    for (let seg of line.split(/\s*·\s*|;\s*/)) {
      seg = seg.replace(/^\s*(?:[•\-–]|\d+[A-Za-z]?\.?)\s+/, '').replace(/^\d+[A-Za-z]?\s+/, '').trim();
      if (seg.split(/\s+/).length < 5) continue;
      if (seg.includes('|') || seg.includes('·')) continue;
      if (!/[A-Za-z]/.test(seg[0] || '')) continue;
      if ((seg.match(/[A-Za-z]/g) || []).length < seg.length * 0.55) continue;
      if ((seg.match(/\d/g) || []).length > seg.length * 0.35) continue;
      seg = seg[0].toUpperCase() + seg.slice(1);
      if (!/[.!?]$/.test(seg)) seg += '.';
      const k = seg.toLowerCase().slice(0, 70);
      if (seen.has(k)) continue;
      seen.add(k);
      points.push(seg);
    }
  }
  return points;
}

export function termsFrom(points) {
  const freq = new Map();
  for (const p of points) {
    for (const w of p.match(/\b[A-Za-z][A-Za-z-]{4,}\b/g) || []) {
      const lw = w.toLowerCase();
      if (STOP.has(lw) || /(ing|ally)$/.test(lw)) continue;
      freq.set(lw, (freq.get(lw) || 0) + 1);
    }
  }
  return [...freq.entries()].filter(([, c]) => c >= 2).map(([w]) => w);
}

function score(point, terms, index, total) {
  const words = (point.toLowerCase().match(/\b[A-Za-z][A-Za-z-]{3,}\b/g) || []);
  if (!words.length) return 0;
  const hits = words.filter((w) => terms.includes(w)).length;
  const density = hits / Math.sqrt(words.length);
  const positional = index < total * 0.35 ? 1 : 0.75;
  const length = words.length >= 7 && words.length <= 26 ? 1 : 0.7;
  const signal = /\b(is|are|refers to|means|defined as|causes|results in|characterized by|due to)\b/i.test(point) ? 1.3 : 1;
  return density * positional * length * signal;
}

const DEF_PATTERNS = [
  /^(?:The\s+)?([A-Z][A-Za-z0-9\- ]{2,42}?)\s*:\s*(.{25,300})$/,
  /^(?:The\s+)?([A-Z][A-Za-z0-9\- ]{2,42}?)\s+(?:is|are|refers to|means|is defined as|are defined as)\s+(.{25,300})$/,
  /^([A-Z][A-Za-z0-9\- ]{2,42}?)\s*[–—-]\s*(.{25,300})$/,
];

function definitions(points, limit = 12) {
  const out = [];
  const seen = new Set();
  for (const p of points) {
    for (const pat of DEF_PATTERNS) {
      const m = p.match(pat);
      if (!m) continue;
      const term = m[1].trim().replace(/[ ,.]+$/, '');
      const body = m[2].trim();
      if (term.split(/\s+/).length > 5 || STOP.has(term.toLowerCase()) || seen.has(term.toLowerCase())) continue;
      if (body.split(/\s+/).length < 6) continue;
      seen.add(term.toLowerCase());
      out.push({ term, definition: body.slice(0, 300) });
      break;
    }
    if (out.length >= limit) break;
  }
  return out;
}

function buildMcqs(points, terms, limit = 8) {
  const pool = terms.filter((t) => t.length >= 5 && t.length <= 20);
  const ranked = [...points].sort((a, b) => {
    const aDef = /\b(is|are|refers to|means|defined as)\b/i.test(a) ? 0 : 1;
    const bDef = /\b(is|are|refers to|means|defined as)\b/i.test(b) ? 0 : 1;
    return aDef - bDef || b.split(/\s+/).length - a.split(/\s+/).length;
  });
  const used = new Set();
  const mcqs = [];
  for (const point of ranked) {
    if (mcqs.length >= limit) break;
    if (point.split(/\s+/).length < 7) continue;
    const low = point.toLowerCase();
    for (const term of pool) {
      if (used.has(term)) continue;
      const hits = low.match(new RegExp('\\b' + term + '\\b', 'g')) || [];
      if (hits.length !== 1) continue;
      const idx = low.search(new RegExp('\\b' + term + '\\b'));
      const shown = point.slice(idx, idx + term.length);
      let distractors = pool.filter((d) => d !== term && !used.has(d) && Math.abs(d.length - term.length) <= 5 && d[0] === term[0]).slice(0, 3);
      if (distractors.length < 3) distractors = pool.filter((d) => d !== term && !used.has(d) && Math.abs(d.length - term.length) <= 9).slice(0, 3);
      if (distractors.length < 3) break;
      const blanked = point.slice(0, idx) + '______' + point.slice(idx + term.length);
      const options = [...distractors, term].map((o) => (shown[0] === shown[0].toUpperCase() ? o[0].toUpperCase() + o.slice(1) : o));
      const answer = (term.length + point.length) % 4;
      [options[answer], options[3]] = [options[3], options[answer]];
      const words = point.split(/\s+/).length;
      mcqs.push({
        prompt: blanked,
        options,
        answer,
        explanation: 'From the lecture: “' + point + '”',
        difficulty: words <= 12 ? 'easy' : words >= 24 ? 'hard' : 'medium',
      });
      used.add(term);
      break;
    }
  }
  return mcqs;
}

function buildCards(points, defs, terms, limit = 14) {
  const cards = defs.map((d) => ({ front: d.term, back: d.definition, kind: 'definition' }));
  const used = new Set(defs.map((d) => d.term.toLowerCase()));
  for (const point of points) {
    if (cards.length >= limit) break;
    const low = point.toLowerCase();
    const sorted = [...terms].sort((a, b) => b.length - a.length);
    for (const term of sorted) {
      if (term.length < 6 || term.length > 20 || used.has(term)) continue;
      const idx = low.search(new RegExp('\\b' + term + '\\b'));
      if (idx < 0) continue;
      const blanked = point.slice(0, idx) + '______' + point.slice(idx + term.length);
      if (blanked.split(/\s+/).length < 6) continue;
      cards.push({ front: blanked, back: point.slice(idx, idx + term.length)[0].toUpperCase() + point.slice(idx + 1, idx + term.length), kind: 'cloze' });
      used.add(term);
      break;
    }
  }
  return cards.slice(0, limit);
}

export function generateStudySet(rawText, options = {}) {
  const text = (rawText || '').trim();
  const lines = cleanLines(text);
  const points = makePoints(lines);
  const terms = termsFrom(points);
  const total = Math.max(1, points.length);
  const scored = points
    .map((p, i) => ({ p, i, s: score(p, terms, i, total) }))
    .sort((a, b) => b.s - a.s);
  const seen = new Set();
  const picked = [];
  for (const item of scored) {
    const k = item.p.toLowerCase().slice(0, 60);
    if (seen.has(k)) continue;
    seen.add(k);
    picked.push(item);
  }
  picked.sort((a, b) => a.i - b.i);
  const ordered = picked.map((x) => x.p);
  const keyPoints = ordered.slice(0, options.concise ? 4 : 6);
  const rest = ordered.slice(6);
  const size = Math.max(2, Math.floor(rest.length / 4) || 2);
  const sections = [];
  for (let i = 0; i < Math.min(rest.length, size * 4); i += size) {
    sections.push({ title: 'Key ideas ' + (sections.length + 1), points: rest.slice(i, i + size).slice(0, 3) });
  }
  const defs = definitions(points);
  const mcqs = buildMcqs(points, terms, options.questionCount || 8);
  const cards = buildCards(points, defs, terms);
  const words = points.reduce((n, p) => n + p.split(/\s+/).length, 0);
  return {
    summary: { keyPoints, sections, revision: ordered.slice(6, 14), definitions: defs },
    mcqs,
    cards,
    words,
    ready: mcqs.length >= 3 && cards.length >= 4,
    readingMinutes: Math.max(2, Math.round(words / 160)),
  };
}
