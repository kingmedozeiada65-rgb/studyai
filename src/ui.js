/* Small view helpers shared by every screen. */
export const esc = (value) =>
  String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const icon = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

export const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);

export function ring(value, total, label) {
  const r = 28;
  const c = 2 * Math.PI * r;
  const ratio = total ? Math.min(1, value / total) : 0;
  return `<div class="ring"><svg width="68" height="68" viewBox="0 0 68 68">
      <circle class="track" cx="34" cy="34" r="${r}"/>
      <circle class="fill" cx="34" cy="34" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - ratio)}"/>
    </svg><div class="ring__label">${esc(label)}</div></div>`;
}

export function barChart(days) {
  const max = Math.max(1, ...days.map((d) => d.value));
  return `<div class="chart">${days
    .map(
      (d) => `<div class="chart__bar" title="${esc(d.key)}">
        <div class="chart__fill${d.value ? '' : ' chart__fill--empty'}" style="height:${Math.max(6, Math.round((d.value / max) * 84))}px"></div>
        <div class="chart__label">${esc(d.label)}</div>
      </div>`,
    )
    .join('')}</div>`;
}

export function meter(value, color) {
  return `<div class="meter"><span style="width:${Math.min(100, Math.max(0, value))}%;background:${color}"></span></div>`;
}

export const initials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase() || 'S';

export function timeAgo(iso) {
  const then = new Date(iso).getTime();
  if (!then) return '';
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + 'h ago';
  const days = Math.round(hrs / 24);
  if (days < 7) return days + 'd ago';
  return new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short' });
}

let toastTimer = null;
export function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2400);
}

export const kindLabel = { lecture: 'Lecture', sheet: 'Revision sheet', practical: 'Practical', quiz: 'Questions', summary: 'Summary' };

export function thumbStyle(accent) {
  return `background:linear-gradient(135deg, ${accent}, ${accent}cc)`;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Good night';
}

export const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
