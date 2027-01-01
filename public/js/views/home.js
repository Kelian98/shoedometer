import { getAllRuns, getPairs } from '../db.js';
import { pairMeta } from '../shoe-types.js';
import { formatDistance, formatValue, getUnits } from '../units.js';
import { formatDate, h, icon, photoUrl, shoeIcon, todayISO } from '../utils.js';

export function pairName(pair) {
  return `${pair.brand} ${pair.model}`;
}

export function thumbnail(pair, className = 'thumb') {
  return pair.photo
    ? h('img', { class: className, src: photoUrl(pair.photo), alt: '' })
    : h('div', { class: className }, shoeIcon());
}

export async function renderHome(root) {
  const [pairs, runs] = await Promise.all([getPairs(), getAllRuns()]);
  const totals = {};
  for (const run of runs) totals[run.pairId] = (totals[run.pairId] ?? 0) + run.km;

  root.append(
    h('header', { class: 'page-header brand-header' },
      h('h1', { class: 'brand' }, h('img', { class: 'brand-logo', src: 'icons/icon.svg', alt: '' }), 'Shoedometer'),
    ),
    ...addButton(pairs.length > 0),
  );

  if (pairs.length === 0) {
    root.append(
      h('div', { class: 'empty' },
        shoeIcon(),
        h('p', {}, h('strong', {}, 'No shoes yet')),
        h('p', { class: 'muted' }, 'Add your first pair to start tracking its mileage.'),
        h('a', { class: 'btn btn-primary', href: '#/pair/new' }, 'Add your first pair'),
      ),
    );
    return;
  }

  root.append(
    summary(pairs, runs, totals),
    h('ul', { class: 'pair-list' },
      pairs.map((pair) => h('li', {}, pairCard(pair, pair.initialKm + (totals[pair.id] ?? 0)))),
    ),
  );
}

/** Monday of the current week, as "YYYY-MM-DD". */
function weekStartISO() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "4 shoes · 128.5 km this month", an encouraging line, and a note when pairs need replacing. */
function summary(pairs, runs, totals) {
  const today = todayISO();
  const monthKm = runs.filter((r) => r.date >= `${today.slice(0, 7)}-01` && r.date <= today)
    .reduce((s, r) => s + r.km, 0);
  const ranThisWeek = runs.some((r) => r.date >= weekStartISO() && r.date <= today);
  const worn = pairs.filter((p) => isWorn(p, p.initialKm + (totals[p.id] ?? 0))).length;

  let cheer;
  if (monthKm === 0) cheer = 'New month, fresh legs. Let’s go!';
  else if (ranThisWeek) cheer = 'Keep it up!';
  else cheer = 'Nice month so far. Time for the next run!';

  return h('section', { class: 'summary', 'aria-label': 'Summary' },
    h('p', { class: 'summary-main' },
      `${pairs.length} ${pairs.length === 1 ? 'shoe' : 'shoes'} · `,
      h('strong', {}, formatDistance(monthKm)), ' this month'),
    h('p', { class: 'summary-cheer' },
      ranThisWeek && monthKm > 0 && icon('M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1.2-3.6 2.4-4.6.3 1.6 1.1 2.6 2.1 2.6 0-3 .5-5.5.5-8Z'),
      cheer),
    worn > 0 && h('p', { class: 'summary-worn' },
      icon('M12 4 2.5 20h19L12 4Z', 'M12 10v4.5M12 17.2v.1'),
      worn === 1 ? '1 pair is ready to retire.' : `${worn} pairs are ready to retire.`),
  );
}

/** True once a pair has reached its alert threshold. */
export const isWorn = (pair, totalKm) => totalKm >= pair.alertKm;

/** Distance figures, progress bar and status line for a pair (shared by card and detail page). */
export function wearSummary(pair, totalKm) {
  const worn = isWorn(pair, totalKm);
  const percent = Math.min(100, Math.round((totalKm / pair.alertKm) * 100));
  const status = worn
    ? `Time to replace${totalKm > pair.alertKm ? ` · ${formatDistance(totalKm - pair.alertKm)} over` : ''}`
    : `${formatDistance(pair.alertKm - totalKm)} left`;

  return [
    h('div', { class: 'pair-card-figures' },
      h('p', { class: 'pair-distance' }, formatValue(totalKm), ' ', h('small', {}, getUnits())),
      h('p', { class: 'pair-meta' }, `of ${formatDistance(pair.alertKm)}`),
    ),
    h('div', {
      class: 'progress', role: 'progressbar', 'aria-label': `${pairName(pair)} wear`,
      'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent,
    }, h('div', { class: 'progress-fill', style: `width: ${percent}%` })),
    h('p', { class: 'pair-status' }, worn && icon('M12 4 2.5 20h19L12 4Z', 'M12 10v4.5M12 17.2v.1'), status),
  ];
}

/** A pair's card on Home: photo, name and wear summary; opens the pair's page. */
function pairCard(pair, totalKm) {
  return h('a', { class: `pair-card${isWorn(pair, totalKm) ? ' is-worn' : ''}`, href: `#/pair/${pair.id}`, 'data-color': pair.color },
    h('div', { class: 'pair-card-head' },
      thumbnail(pair),
      h('div', { class: 'pair-info' },
        h('p', { class: 'pair-name' }, pairName(pair)),
        pairMeta(pair, `Since ${formatDate(pair.purchaseDate)}`),
      ),
    ),
    ...wearSummary(pair, totalKm),
  );
}

/**
 * Floating "+" button (returns a list of elements). With no pair yet it goes straight to the pair form;
 * otherwise it opens a bottom sheet (a native <dialog>) to choose what to add.
 */
function addButton(hasPairs) {
  const plus = () => icon('M12 5v14M5 12h14');

  if (!hasPairs) {
    return [h('a', { class: 'fab', href: '#/pair/new', 'aria-label': 'Add a pair' }, plus())];
  }

  const sheet = h('dialog', { class: 'sheet', 'aria-label': 'Add' },
    h('a', { class: 'sheet-action', href: '#/run/new' },
      icon('M4 17h16', 'M6 13l3-3 3 3 5-6'),
      h('span', {}, h('strong', {}, 'Log a run'), h('small', {}, 'Add distance to a pair')),
    ),
    h('a', { class: 'sheet-action', href: '#/pair/new' },
      shoeIcon(),
      h('span', {}, h('strong', {}, 'Add a pair'), h('small', {}, 'Start tracking new shoes')),
    ),
    h('button', { type: 'button', class: 'btn btn-secondary btn-block', onclick: () => sheet.close() }, 'Cancel'),
  );

  // Tapping the dimmed backdrop (outside the sheet's content) closes it.
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet) sheet.close();
  });
  // Close before navigating, so the page underneath is usable right away.
  sheet.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => sheet.close()));

  const fab = h('button', {
    type: 'button', class: 'fab', 'aria-label': 'Add', 'aria-haspopup': 'dialog',
    onclick: () => sheet.showModal(),
  }, plus());

  return [fab, sheet];
}
