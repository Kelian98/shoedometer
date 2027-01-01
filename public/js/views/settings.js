import { h } from '../utils.js';

export function renderSettings(root) {
  root.append(
    h('header', { class: 'page-header' }, h('h1', {}, 'Settings')),
    h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Units and backup options are coming in a later update.'),
    ),
  );
}
