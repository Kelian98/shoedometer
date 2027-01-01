// Shoe types: stored value → label shown in the app. Optional on each pair (null = no type).
import { h } from './utils.js';

export const SHOE_TYPES = {
  road: 'Road',
  trail: 'Trail',
  track: 'Track',
  'long-run': 'Long run',
  race: 'Race',
  other: 'Other',
};

export const isShoeType = (value) => Object.hasOwn(SHOE_TYPES, value);

/** "TRAIL" badge followed by the date line, or the date line alone when the pair has no type. */
export function pairMeta(pair, text) {
  return h('p', { class: 'pair-meta' },
    isShoeType(pair.type) && [
      h('span', { class: 'badge', 'data-type': pair.type }, SHOE_TYPES[pair.type]),
      h('span', { class: 'visually-hidden' }, ', '), // read as "Trail, Since…"
    ],
    text,
  );
}
