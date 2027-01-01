import { getPair, getRunsForPair, savePair } from '../db.js';
import { resizeImage } from '../image.js';
import { pairMeta } from '../shoe-types.js';
import { formatDistance } from '../units.js';
import { formatDate, h, icon } from '../utils.js';
import { isWorn, pairName, thumbnail, wearSummary } from './home.js';

/** A pair's page: photo, wear summary and run history. */
export async function renderPairDetail(root, id) {
  const [pair, runs] = await Promise.all([getPair(id), getRunsForPair(id)]);

  if (!pair) {
    root.append(
      h('a', { class: 'back-link', href: '#/home' }, '‹ Back'),
      h('p', { class: 'notice' }, 'This pair no longer exists.'),
    );
    return;
  }

  const totalKm = pair.initialKm + runs.reduce((sum, run) => sum + run.km, 0);

  // ---------- Photo (changed in place, saved right away) ----------
  const photoBox = h('div', { class: 'detail-photo' }, thumbnail(pair, 'detail-photo-img'));
  const photoInput = h('input', { type: 'file', accept: 'image/*', id: 'detail-photo', class: 'visually-hidden' });
  const photoError = h('p', { class: 'field-error', 'aria-live': 'polite' });

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files[0];
    photoInput.value = '';
    if (!file) return;
    photoError.textContent = '';
    try {
      pair.photo = await resizeImage(file);
      await savePair(pair);
      photoBox.replaceChildren(thumbnail(pair, 'detail-photo-img'));
      photoLabel.textContent = 'Change photo';
    } catch (error) {
      console.error(error);
      photoError.textContent = "Couldn't update the photo. Try another image.";
    }
  });

  const photoLabel = h('label', { for: 'detail-photo', class: 'btn btn-secondary' },
    pair.photo ? 'Change photo' : 'Add photo');

  // ---------- History ----------
  const history = runs.length === 0
    ? h('p', { class: 'muted history-empty' }, 'No runs yet.')
    : h('table', { class: 'history' },
      h('thead', {}, h('tr', {},
        h('th', { scope: 'col' }, 'Date'),
        h('th', { scope: 'col', class: 'num' }, 'Distance'),
      )),
      h('tbody', {}, runs.map((run) =>
        h('tr', {},
          h('td', {},
            h('a', {
              class: 'row-link', href: `#/run/${run.id}/edit`,
              'aria-label': `Edit run of ${formatDate(run.date)}, ${formatDistance(run.km)}`,
            }, formatDate(run.date)),
          ),
          h('td', { class: 'num' }, formatDistance(run.km), h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›')),
        ),
      )),
    );

  root.append(
    h('div', { class: 'detail-nav' },
      h('a', { class: 'back-link', href: '#/home' }, '‹ Back'),
      h('a', { class: 'back-link', href: `#/pair/${pair.id}/edit` }, 'Edit'),
    ),
    photoBox,
    h('div', { class: 'detail-photo-actions' }, photoLabel, photoInput),
    photoError,
    h('section', { class: `pair-card detail-summary${isWorn(pair, totalKm) ? ' is-worn' : ''}`, 'data-color': pair.color },
      h('div', {},
        h('h1', { class: 'detail-title' }, pairName(pair)),
        pairMeta(pair, `Since ${formatDate(pair.purchaseDate)}`),
      ),
      ...wearSummary(pair, totalKm),
    ),
    h('a', { class: 'btn btn-primary btn-block', href: `#/run/new?pair=${pair.id}` },
      icon('M12 5v14M5 12h14'), 'Log a run'),
    h('section', { class: 'detail-history' },
      h('h2', {}, 'History'),
      history,
      h('p', { class: 'pair-meta' }, `Starting distance: ${formatDistance(pair.initialKm)}`),
    ),
  );
}
