import { getPairs, getRunTotals } from '../db.js';
import { formatDate, formatKm, h, icon, photoUrl, shoeIcon } from '../utils.js';

export function pairName(pair) {
  return `${pair.brand} ${pair.model}`;
}

export function thumbnail(pair, className = 'thumb') {
  return pair.photo
    ? h('img', { class: className, src: photoUrl(pair.photo), alt: '' })
    : h('div', { class: className }, shoeIcon());
}

export async function renderHome(root) {
  const [pairs, totals] = await Promise.all([getPairs(), getRunTotals()]);

  root.append(
    h('header', { class: 'page-header' }, h('h1', {}, 'My shoes')),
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
    h('ul', { class: 'pair-list' },
      pairs.map((pair) =>
        h('li', {},
          h('a', { class: 'pair-item', href: `#/pair/${pair.id}/edit` },
            thumbnail(pair),
            h('div', { class: 'pair-info' },
              h('p', { class: 'pair-name' }, pairName(pair)),
              h('p', { class: 'pair-meta' }, `Since ${formatDate(pair.purchaseDate)}`),
            ),
            h('p', { class: 'pair-distance' }, formatKm(pair.initialKm + (totals[pair.id] ?? 0)), ' ', h('small', {}, 'km')),
          ),
        ),
      ),
    ),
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
