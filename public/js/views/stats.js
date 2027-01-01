import { exportAll } from '../db.js';
import { formatDistance, formatValue, fromKm, getUnits } from '../units.js';
import { formatDate, h, icon, todayISO } from '../utils.js';
import { isWorn, pairName } from './home.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Small line icons for the Stats headings and tiles (24×24, drawn like the app's other icons).
const ICONS = {
  flame: ['M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1.2-3.6 2.4-4.6.3 1.6 1.1 2.6 2.1 2.6 0-3 .5-5.5.5-8Z'],
  calendar: ['M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', 'M4 10h16', 'M8 3v4M16 3v4'],
  trophy: ['M8 4h8v5a4 4 0 0 1-8 0V4Z', 'M8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3', 'M12 13v4M9 20h6M10 17h4'],
  chart: ['M4 20V12M10 20V5M16 20v-6M3 20h18'],
  target: ['M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0Z', 'M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0Z', 'M13 12a1 1 0 1 1-2 0a1 1 0 1 1 2 0Z'],
};
const statIcon = (name) => {
  const svg = icon(...ICONS[name]);
  svg.classList.add('stat-icon', `stat-icon-${name}`);
  return svg;
};
/** A section heading with its icon. */
const heading = (name, text) => h('h2', { class: 'stats-heading' }, statIcon(name), h('span', {}, text));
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
    ['This week', 'flame', periodTotals(runs, weekStartISO())],
    ['This month', 'calendar', periodTotals(runs, `${today.slice(0, 7)}-01`)],
    ['This year', 'trophy', periodTotals(runs, `${today.slice(0, 4)}-01-01`)],
  ];

  root.append(
    h('section', { class: 'stat-tiles', 'aria-label': 'Totals' },
      tiles.map(([label, iconName, t]) =>
        h('div', { class: 'card stat-tile' },
          h('p', { class: 'stat-label' }, statIcon(iconName), label),
          // 4-digit totals ("1,234.5") get a smaller size, with the unit on its own line.
          h('p', { class: `stat-value${formatValue(t.km).length >= 6 ? ' is-long' : ''}` },
            formatValue(t.km), ' ', h('small', {}, getUnits())),
          h('p', { class: 'stat-meta' }, plural(t.count, 'run')),
        )),
    ),
    activitySection(pairs, runs),
    pairsSection(pairs, runs),
  );
}

// ---------- Activity: "4 weeks" calendar or "12 months" chart ----------

function activitySection(pairs, runs) {
  const title = h('h2', { class: 'stats-heading' });
  const body = h('div', {});
  const views = {
    weeks: { label: '4 weeks', title: 'Last 4 weeks', icon: 'calendar', render: () => calendarCard(pairs, runs) },
    months: { label: '12 months', title: 'Last 12 months', icon: 'chart', render: () => monthlyCard(pairs, runs) },
  };
  const show = (key) => {
    title.replaceChildren(statIcon(views[key].icon), h('span', {}, views[key].title));
    body.replaceChildren(views[key].render());
  };
  const options = Object.entries(views).map(([key, v]) => {
    const input = h('input', { type: 'radio', name: 'activity-range', value: key, checked: key === 'weeks' });
    input.addEventListener('change', () => show(key));
    return h('label', { class: 'segment' }, input, h('span', {}, v.label));
  });
  show('weeks');
  return h('section', { class: 'stats-section' },
    title,
    h('fieldset', { class: 'card segmented' }, h('legend', { class: 'visually-hidden' }, 'Time range'), options),
    body,
  );
}

// ---------- Last 4 weeks: one cell per day, coloured by its main pair ----------
// A pair without a colour is shown in neutral grey (the app green would look like "Green").

const DARK_INK_LUMINANCE = 0.0095; // #15181A
const MIN_INTENSITY = 30; // % of the pair colour on the lightest running day (keeps hues apart)

/** Relative luminance of a computed CSS colour ("rgb(…)" or "color(srgb …)"). */
function luminance(css) {
  const n = css.match(/[\d.]+/g).map(Number);
  const rgb = css.startsWith('color(') ? n.slice(0, 3) : n.slice(0, 3).map((v) => v / 255);
  const lin = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function calendarCard(pairs, runs) {
  const today = todayISO();
  const start = addDays(weekStartISO(), -21); // Monday, three weeks before this one
  const byId = new Map(pairs.map((p) => [p.id, p]));
  const weekday = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const days = Array.from({ length: 28 }, (_, i) => {
    const date = addDays(start, i);
    const perPair = new Map();
    for (const run of runs) {
      if (run.date === date) perPair.set(run.pairId, (perPair.get(run.pairId) ?? 0) + run.km);
    }
    const parts = [...perPair].map(([id, km]) => ({ pair: byId.get(id), km })).filter((p) => p.pair)
      .sort((a, b) => b.km - a.km);
    return { date, parts, km: parts.reduce((s, p) => s + p.km, 0), future: date > today };
  });
  const maxKm = Math.max(...days.map((d) => d.km), 1e-9);
  const describe = (d) => {
    if (d.future) return `${weekday(d.date)} · still to come`;
    if (!d.parts.length) return `${weekday(d.date)} · rest day`;
    return `${weekday(d.date)} · ${d.parts.map((p) => `${pairName(p.pair)} ${formatDistance(p.km)}`).join(' + ')}`;
  };

  const readout = h('p', { class: 'chart-readout', 'aria-hidden': 'true' }, 'Tap a day for details');
  const cells = days.map((d) => {
    const main = d.parts[0]?.pair;
    const intensity = d.km > 0 ? Math.round(MIN_INTENSITY + (100 - MIN_INTENSITY) * (d.km / maxKm)) : 0;
    const cell = h('button', {
      type: 'button', tabindex: '-1', 'aria-hidden': 'true',
      class: `cal-day${d.future ? ' is-future' : ''}${d.date === today ? ' is-today' : ''}${d.km > 0 ? ' has-run' : ''}`,
      'data-color': main?.color ?? null,
      style: d.km > 0 ? `--intensity: ${intensity}%` : null,
    }, String(Number(d.date.slice(8))));
    cell.addEventListener('click', () => {
      readout.textContent = describe(d);
      cells.forEach((c) => c.classList.toggle('is-active', c === cell));
    });
    return cell;
  });

  // Day number: white or near-black ink, whichever contrasts more with the cell's actual colour.
  requestAnimationFrame(() => cells.forEach((cell) => {
    if (!cell.classList.contains('has-run')) return;
    const L = luminance(getComputedStyle(cell).backgroundColor);
    const withWhite = 1.05 / (L + 0.05);
    const withDark = (L + 0.05) / (DARK_INK_LUMINANCE + 0.05);
    cell.classList.add(withWhite >= withDark ? 'ink-white' : 'ink-dark');
  }));

  // Legend: every pair that ran in these 4 weeks (colour alone never identifies a pair).
  const used = [...new Set(days.flatMap((d) => d.parts.map((p) => p.pair)))];
  const legend = used.length > 0 && h('ul', { class: 'cal-legend' },
    used.map((pair) => h('li', {}, h('span', { class: 'cal-key', 'data-color': pair.color ?? null }), pairName(pair))));

  const table = h('table', { class: 'visually-hidden' },
    h('caption', {}, `Runs per day (${getUnits()}), last 4 weeks`),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Day'), h('th', { scope: 'col' }, 'Shoes and distance'))),
    h('tbody', {}, days.filter((d) => d.parts.length).map((d) => h('tr', {},
      h('th', { scope: 'row' }, weekday(d.date)),
      h('td', {}, d.parts.map((p) => `${pairName(p.pair)} ${formatDistance(p.km)}`).join(', ')),
    ))),
  );

  return h('div', { class: 'card chart-card' },
    readout,
    h('div', { class: 'cal-grid', 'aria-hidden': 'true' },
      ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l) => h('span', { class: 'cal-head' }, l)),
      cells,
    ),
    legend,
    table,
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

const SEGMENT_GAP = 2; // surface-coloured gap between stacked segments (SVG units)

function monthlyCard(pairs, runs) {
  const units = getUnits();
  // km is kept in km (formatValue converts); `value` is in the display unit, for the axis.
  // Each month is split by pair, always stacked in the same pair order (colour follows the pair).
  const months = last12Months().map((m) => {
    const inMonth = runs.filter((r) => r.date.startsWith(m.key));
    const km = inMonth.reduce((s, r) => s + r.km, 0);
    const parts = pairs
      .map((pair) => ({ pair, km: inMonth.filter((r) => r.pairId === pair.id).reduce((s, r) => s + r.km, 0) }))
      .filter((p) => p.km > 0);
    return { ...m, km, value: fromKm(km), count: inMonth.length, parts };
  });
  const breakdown = (m) => m.parts.map((p) => `${pairName(p.pair)} ${formatDistance(p.km)}`).join(', ');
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
    readout.textContent = `${longName(m.date)} · ${formatDistance(m.km)} · ${plural(m.count, 'run')}`
      + (m.parts.length > 1 ? ` (${breakdown(m)})` : m.parts.length ? ` · ${pairName(m.parts[0].pair)}` : '');
    chart.classList.add('has-active');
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
    // Stacked segments, bottom to top; the top one gets the rounded cap.
    let below = 0;
    m.parts.forEach((part, k) => {
      const v0 = below;
      below += fromKm(part.km);
      const yTop = y(below);
      const yBottom = y(v0) - (k > 0 ? SEGMENT_GAP : 0);
      if (yBottom - yTop < 0.5) return; // too thin to draw; still in the readout and table
      const isTop = k === m.parts.length - 1;
      group.append(svg('path', {
        class: 'chart-seg',
        'data-color': part.pair.color ?? null,
        d: isTop ? columnPath(x, yTop, colW, yBottom) : `M${x} ${yBottom}V${yTop}H${x + colW}V${yBottom}Z`,
      }));
    });
    group.append(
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
      h('th', { scope: 'col' }, 'Month'), h('th', { scope: 'col' }, `Distance (${units})`),
      h('th', { scope: 'col' }, 'Runs'), h('th', { scope: 'col' }, 'Shoes'))),
    h('tbody', {}, months.map((m) => h('tr', {},
      h('th', { scope: 'row' }, longName(m.date)),
      h('td', {}, formatValue(m.km)),
      h('td', {}, String(m.count)),
      h('td', {}, breakdown(m)),
    ))),
  );

  // Legend: the pairs that appear in these 12 months, in stacking order.
  const used = pairs.filter((pair) => months.some((m) => m.parts.some((p) => p.pair === pair)));
  const legend = used.length > 0 && h('ul', { class: 'cal-legend' },
    used.map((pair) => h('li', {}, h('span', { class: 'cal-key', 'data-color': pair.color ?? null }), pairName(pair))));

  return h('div', { class: 'card chart-card' }, readout, chart, legend, table);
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
  const rows = pairs.map((pair) => {
    const own = runs.filter((r) => r.pairId === pair.id);
    const recent = own.filter((r) => r.date >= since && r.date <= today);
    const totalKm = pair.initialKm + own.reduce((s, r) => s + r.km, 0);
    const recentKm = recent.reduce((s, r) => s + r.km, 0);
    return { pair, totalKm, recentKm, recentRuns: recent.length, worn: isWorn(pair, totalKm) };
  });

  const body = h('div', {});
  const views = { overall: ['Overall', () => overallBars(rows)], recent: ['Last 4 weeks', () => recentBars(rows)] };
  const options = Object.entries(views).map(([key, [label, render]]) => {
    const input = h('input', { type: 'radio', name: 'pair-range', value: key, checked: key === 'overall' });
    input.addEventListener('change', () => body.replaceChildren(render()));
    return h('label', { class: 'segment' }, input, h('span', {}, label));
  });
  body.replaceChildren(overallBars(rows));

  return h('section', { class: 'stats-section' },
    heading('target', 'Distance per pair'),
    h('fieldset', { class: 'card segmented' }, h('legend', { class: 'visually-hidden' }, 'Period'), options),
    body,
  );
}

/** One row: name (with the wear flag), bar track, value, and a line of detail underneath. */
function barRow({ pair, worn }, track, value, detail) {
  return h('li', { class: `pair-bar${worn ? ' is-worn' : ''}`, 'data-color': pair.color },
    h('a', { href: `#/pair/${pair.id}`, class: 'pair-bar-label' },
      h('span', { class: 'pair-bar-name' }, pairName(pair)),
      worn && h('span', { class: 'pair-bar-flag' },
        icon('M12 4 2.5 20h19L12 4Z', 'M12 10v4.5M12 17.2v.1'), 'Time to replace'),
    ),
    h('div', { class: 'pair-bar-row' }, track, h('span', { class: 'pair-bar-value' }, value)),
    h('p', { class: 'pair-bar-projection' }, detail),
  );
}

/** Overall: total distance against each pair's limit (marker, orange beyond it, projection). */
function overallBars(rows) {
  const sorted = [...rows].sort((a, b) => b.totalKm - a.totalKm);
  // One scale for every bar, wide enough to show each pair's limit marker too.
  const max = Math.max(...sorted.map((r) => Math.max(r.totalKm, r.pair.alertKm)), 1e-9);
  const pct = (km) => `${Math.min(100, (km / max) * 100)}%`;
  return h('ul', { class: 'card pair-bars' }, sorted.map((row) => {
    const { pair, totalKm, recentKm, worn } = row;
    const track = h('div', { class: 'pair-bar-track' },
      // Pair colour up to the limit, orange for the distance beyond it.
      h('div', { class: 'pair-bar-fill', style: `width: ${Math.max(1, (Math.min(totalKm, pair.alertKm) / max) * 100)}%` }),
      worn && totalKm > pair.alertKm && h('div', {
        class: 'pair-bar-over',
        style: `left: ${pct(pair.alertKm)}; width: ${((totalKm - pair.alertKm) / max) * 100}%`,
      }),
      h('div', { class: 'pair-bar-limit', style: `left: ${pct(pair.alertKm)}`, 'aria-hidden': 'true' }),
    );
    return barRow(row, track, formatDistance(totalKm), projection(pair, totalKm, recentKm));
  }));
}

/** Last 4 weeks: distance of the last 28 days, scaled to the most used pair; unused pairs last. */
function recentBars(rows) {
  const sorted = [...rows].sort((a, b) => b.recentKm - a.recentKm || b.totalKm - a.totalKm);
  const max = Math.max(...sorted.map((r) => r.recentKm), 1e-9);
  return h('ul', { class: 'card pair-bars' }, sorted.map((row) => {
    const { recentKm, recentRuns } = row;
    const track = h('div', { class: 'pair-bar-track' },
      recentKm > 0 && h('div', { class: 'pair-bar-fill', style: `width: ${Math.max(1, (recentKm / max) * 100)}%` }));
    const detail = recentKm > 0
      ? `${plural(recentRuns, 'run')} · ~${formatDistance(recentKm / 4)}/week`
      : 'Not used in the last 4 weeks';
    return barRow(row, track, formatDistance(recentKm), detail);
  }));
}
