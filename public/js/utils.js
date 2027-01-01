// Small DOM and formatting helpers shared by the views.

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Create an element: h('a', { href: '#/home', class: 'btn' }, 'Home').
 * Text children are inserted as text nodes, never as HTML, so user input is safe.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value);
    } else {
      el.setAttribute(key, value === true ? '' : value);
    }
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

/** Build an inline SVG icon from path `d` strings (24×24 viewBox). */
export function icon(...paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

export const shoeIcon = () =>
  icon('M3 16.5c0-1.2.6-2 1.8-2.3l4.6-1.2 2.4-4.5c.3-.6 1-.8 1.6-.5l.9.5c.5.3.7.9.5 1.4l-.4.9 3.3 1.6c1.6.8 3.3 1.2 5.1 1.3.2 0 .3.2.3.4v2.4H3v-.1Z', 'M3 18.5h18', 'M9.5 13l1.5 1M11.2 11.4l1.5 1');

// ---------- Object URLs (photo previews) ----------
// Blob URLs keep the image in memory until revoked; the router clears them between views.
let objectUrls = [];

export function photoUrl(blob) {
  const url = URL.createObjectURL(blob);
  objectUrls.push(url);
  return url;
}

/** Hand over the URLs created so far (and start a new list), so they can be revoked later. */
export function takePhotoUrls() {
  const taken = objectUrls;
  objectUrls = [];
  return taken;
}

export function revokeUrls(urls) {
  urls.forEach((url) => URL.revokeObjectURL(url));
}

// ---------- Dates & numbers ----------

/** Today's date in local time, as "YYYY-MM-DD". */
export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "2027-01-01" → localized short date, in the browser's language. */
export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

/** Kilometres with one decimal at most: 12 → "12", 12.34 → "12.3". */
export function formatKm(km) {
  return (Math.round(km * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
}
