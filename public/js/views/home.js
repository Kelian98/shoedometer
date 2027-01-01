import { getPairs } from '../db.js';
import { formatDate, formatKm, h, photoUrl, shoeIcon } from '../utils.js';

export function pairName(pair) {
  return `${pair.brand} ${pair.model}`;
}

export function thumbnail(pair, className = 'thumb') {
  return pair.photo
    ? h('img', { class: className, src: photoUrl(pair.photo), alt: '' })
    : h('div', { class: className }, shoeIcon());
}

export async function renderHome(root) {
  const pairs = await getPairs();

  root.append(
    h('header', { class: 'page-header' },
      h('h1', {}, 'My shoes'),
      pairs.length > 0 && h('a', { class: 'btn btn-primary', href: '#/pair/new' }, 'Add pair'),
    ),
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
            h('p', { class: 'pair-distance' }, formatKm(pair.initialKm), ' ', h('small', {}, 'km')),
          ),
        ),
      ),
    ),
  );
}
