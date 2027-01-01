import { exportAll } from '../db.js';
import { formatDistance, formatValue, fromKm, getUnits } from '../units.js';
import { formatDate, h, icon, todayISO } from '../utils.js';
import { isWorn, pairName } from './home.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------- Date helpers (all dates are "YYYY-MM-DD" strings, compared as text) ----------

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Monday of the current week, as "YYYY-MM-DD". */
function weekStartISO() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // getDay(): 0 = Sunday
  return isoDate(d);
}

/** The last 12 months, oldest first: [{ key: "2026-02", date: Date }, …]. */
function last12Months() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return { key: `${date.getFullYear()}-${pad(date.getMonth() + 1)}`, date };
  });
}

/** Sum and count of runs whose date is in [from, today]. */
function periodTotals(runs, from) {
  const today = todayISO();
  const inPeriod = runs.filter((r) => r.date >= from && r.date <= today);
  return { km: inPeriod.reduce((s, r) => s + r.km, 0), count: inPeriod.length };
}

// ---------- View ----------

export async function renderStats(root) {
  const { pairs, runs } = await exportAll();

  root.append(h('header', { class: 'page-header' }, h('h1', {}, 'Stats')));

  if (runs.length === 0) {
    root.append(
      h('div', { class: 'empty' },
        icon('M4 20V11', 'M10 20V5', 'M16 20v-6', 'M3 20h18'),
        h('p', {}, h('strong', {}, 'No stats yet')),
        h('p', { class: 'muted' }, 'Log your first run to see your stats.'),
        h('a', { class: 'btn btn-primary', href: pairs.length ? '#/run/new' : '#/pair/new' },
          pairs.length ? 'Log a run' : 'Add a pair'),
      ),
    );
    return;
  }

  const today = todayISO();
  const tiles = [
    ['This week', periodTotals(runs, weekStartISO())],
    ['This month', periodTotals(runs, `${today.slice(0, 7)}-01`)],
    ['This year', periodTotals(runs, `${today.slice(0, 4)}-01-01`)],
  ];

  root.append(
    h('section', { class: 'stat-tiles', 'aria-label': 'Totals' },
      tiles.map(([label, t]) =>
        h('div', { class: 'card stat-tile' },
          h('p', { class: 'stat-label' }, label),
          h('p', { class: 'stat-value' }, formatValue(t.km), ' ', h('small', {}, getUnits())),
          h('p', { class: 'stat-meta' }, plural(t.count, 'run')),
        )),
    ),
    monthlySection(runs),
    pairsSection(pairs, runs),
  );
}

// ---------- Last 12 months: column chart ----------

/** A "nice" axis: round step (1, 2, 2.5 or 5 × 10ⁿ), at most 4 steps, top just above max. */
function niceScale(max) {
  if (max <= 0) return { top: 10, step: 5 };
  const magnitude = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => Math.ceil(max / s) <= 4);
  return { top: Math.ceil(max / step) * step, step };
}

function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/** Column path: 4px rounded top, square at the baseline. */
function columnPath(x, y, w, baseline) {
  const r = Math.min(4, w / 2, baseline - y);
  if (baseline - y < 0.5) return '';
  return `M${x} ${baseline}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${baseline}Z`;
}

function monthlySection(runs) {
  const units = getUnits();
  // km is kept in km (formatValue converts); `value` is in the display unit, for the axis.
  const months = last12Months().map((m) => {
    const inMonth = runs.filter((r) => r.date.startsWith(m.key));
    const km = inMonth.reduce((s, r) => s + r.km, 0);
    return { ...m, km, value: fromKm(km), count: inMonth.length };
  });
  const longName = (d) => d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  // Geometry in SVG user units; the SVG scales to the card width.
  const W = 340; const H = 190;
  const left = 34; const right = 6; const top = 22; const bottom = 24;
  const plotW = W - left - right; const baseline = H - bottom;
  const { top: yMax, step } = niceScale(Math.max(...months.map((m) => m.value)));
  const y = (v) => baseline - (v / yMax) * (baseline - top);
  const slot = plotW / months.length;
  const colW = Math.min(24, slot - 6);
  const peak = months.reduce((a, b) => (b.value > a.value ? b : a));

  const readout = h('p', { class: 'chart-readout', 'aria-hidden': 'true' }, 'Tap a month for details');
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', 'aria-hidden': 'true' });
  const groups = [];
  const show = (i) => {
    const m = months[i];
    readout.textContent = `${longName(m.date)} · ${formatDistance(m.km)} · ${plural(m.count, 'run')}`;
    groups.forEach((g, j) => g.classList.toggle('is-active', j === i));
  };

  // Recessive gridlines and y ticks (0, step, 2·step).
  for (let v = 0; v <= yMax + 1e-9; v += step) {
    chart.append(
      svg('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v === 0 ? 'chart-baseline' : 'chart-grid' }),
      svg('text', { x: left - 6, y: y(v) + 4, class: 'chart-tick', 'text-anchor': 'end' },
        Number(v.toFixed(1)).toLocaleString('en-US')),
    );
  }

  months.forEach((m, i) => {
    const x = left + i * slot + (slot - colW) / 2;
    const isCurrent = i === months.length - 1;
    const group = svg('g', { class: `chart-col${isCurrent ? ' is-current' : ''}` });
    group.append(
      svg('path', { d: columnPath(x, y(m.value), colW, baseline), class: 'chart-bar' }),
      svg('text', { x: x + colW / 2, y: H - 7, class: 'chart-label', 'text-anchor': 'middle' },
        m.date.toLocaleDateString('en-US', { month: 'narrow' })),
      // Hit target: the whole slot, larger than the column.
      svg('rect', { x: left + i * slot, y: top - 16, width: slot, height: baseline - top + 16, class: 'chart-hit' }),
    );
    group.addEventListener('pointerenter', () => show(i));
    group.addEventListener('click', () => show(i));
    groups.push(group);
    chart.append(group);
  });

  // Selective direct label: the busiest month's value on its cap.
  if (peak.value > 0) {
    const i = months.indexOf(peak);
    chart.append(svg('text', {
      x: left + i * slot + slot / 2, y: y(peak.value) - 6, class: 'chart-value', 'text-anchor': 'middle',
    }, formatValue(peak.km)));
  }

  // Same numbers as a table, for screen readers.
  const table = h('table', { class: 'visually-hidden' },
    h('caption', {}, `Distance per month (${units}), last 12 months`),
    h('thead', {}, h('tr', {},
      h('th', { scope: 'col' }, 'Month'), h('th', { scope: 'col' }, `Distance (${units})`), h('th', { scope: 'col' }, 'Runs'))),
    h('tbody', {}, months.map((m) => h('tr', {},
      h('th', { scope: 'row' }, longName(m.date)),
      h('td', {}, formatValue(m.km)),
      h('td', {}, String(m.count)),
    ))),
  );

  return h('section', { class: 'stats-section' },
    h('h2', {}, 'Last 12 months'),
    h('div', { class: 'card chart-card' }, readout, chart, table),
  );
}

// ---------- Distance per pair: horizontal bars with limit marker and projection ----------

const PACE_DAYS = 28;

/** "YYYY-MM-DD" shifted by n days. */
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

/** Line under the bar: the limit, then how far over it, or when it will be reached at the recent pace. */
function projection(pair, totalKm, recentKm) {
  const limit = `Limit ${formatDistance(pair.alertKm)}`;
  if (totalKm >= pair.alertKm) {
    return totalKm > pair.alertKm ? `${limit} · ${formatDistance(totalKm - pair.alertKm)} over` : limit;
  }
  if (recentKm <= 0) return `${limit} · not used in the last 4 weeks`;
  const perDay = recentKm / PACE_DAYS;
  const days = Math.ceil((pair.alertKm - totalKm) / perDay);
  return `${limit} · ~${formatDistance(perDay * 7)}/week, reached around ${formatDate(addDays(todayISO(), days))}`;
}

function pairsSection(pairs, runs) {
  const today = todayISO();
  const since = addDays(today, -(PACE_DAYS - 1)); // the last 28 days, today included
  const rows = pairs
    .map((pair) => {
      const own = runs.filter((r) => r.pairId === pair.id);
      const totalKm = pair.initialKm + own.reduce((s, r) => s + r.km, 0);
      const recentKm = own.filter((r) => r.date >= since && r.date <= today).reduce((s, r) => s + r.km, 0);
      return { pair, totalKm, recentKm, worn: isWorn(pair, totalKm) };
    })
    .sort((a, b) => b.totalKm - a.totalKm);
  // One scale for every bar, wide enough to show each pair's limit marker too.
  const max = Math.max(...rows.map((r) => Math.max(r.totalKm, r.pair.alertKm)), 1e-9);
  const pct = (km) => `${Math.min(100, (km / max) * 100)}%`;

  return h('section', { class: 'stats-section' },
    h('h2', {}, 'Distance per pair'),
    h('ul', { class: 'card pair-bars' },
      rows.map(({ pair, totalKm, recentKm, worn }) =>
        h('li', { class: `pair-bar${worn ? ' is-worn' : ''}` },
          h('a', { href: `#/pair/${pair.id}`, class: 'pair-bar-label' },
            h('span', { class: 'pair-bar-name' }, pairName(pair)),
            worn && h('span', { class: 'pair-bar-flag' },
              icon('M12 4 2.5 20h19L12 4Z', 'M12 10v4.5M12 17.2v.1'), 'Time to replace'),
          ),
          h('div', { class: 'pair-bar-row' },
            h('div', { class: 'pair-bar-track' },
              h('div', { class: 'pair-bar-fill', style: `width: ${Math.max(1, (totalKm / max) * 100)}%` }),
              h('div', { class: 'pair-bar-limit', style: `left: ${pct(pair.alertKm)}`, 'aria-hidden': 'true' }),
            ),
            h('span', { class: 'pair-bar-value' }, formatDistance(totalKm)),
          ),
          h('p', { class: 'pair-bar-projection' }, projection(pair, totalKm, recentKm)),
        )),
    ),
  );
}
