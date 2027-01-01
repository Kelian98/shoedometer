// Entry point: a tiny hash router. The part of the URL after "#" decides which view is shown.
import { isAndroidApp } from './android.js';
import { showPendingAlert } from './alerts.js';
import { applyTheme } from './theme.js';
import { h, revokeUrls, takePhotoUrls } from './utils.js';
import { renderHome } from './views/home.js';
import { renderPairDetail } from './views/pair-detail.js';
import { renderPairForm } from './views/pair-form.js';
import { renderRunForm } from './views/run-form.js';
import { renderSettings } from './views/settings.js';
import { renderStats } from './views/stats.js';

const routes = [
  { pattern: /^#\/home$/, tab: 'home', render: (root) => renderHome(root) },
  { pattern: /^#\/pair\/new$/, tab: 'home', render: (root) => renderPairForm(root, null) },
  { pattern: /^#\/pair\/([\w-]+)\/edit$/, tab: 'home', render: (root, [, id]) => renderPairForm(root, id) },
  { pattern: /^#\/pair\/([\w-]+)$/, tab: 'home', render: (root, [, id]) => renderPairDetail(root, id) },
  { pattern: /^#\/run\/new(?:\?pair=([\w-]+))?$/, tab: 'home', render: (root, [, pairId]) => renderRunForm(root, { pairId }) },
  { pattern: /^#\/run\/([\w-]+)\/edit$/, tab: 'home', render: (root, [, runId]) => renderRunForm(root, { runId }) },
  { pattern: /^#\/stats$/, tab: 'stats', render: (root) => renderStats(root) },
  { pattern: /^#\/settings$/, tab: 'settings', render: (root) => renderSettings(root) },
];

const view = document.getElementById('view');
let navigationId = 0;

async function router() {
  const hash = location.hash || '#/home';
  const route = routes.find((r) => r.pattern.test(hash));
  if (!route) {
    location.replace('#/home');
    return;
  }

  // Ignore the result of a slower, older navigation if the user has already moved on.
  const current = ++navigationId;
  const staleUrls = takePhotoUrls(); // photos shown by the view we are leaving
  const fragment = document.createDocumentFragment();

  try {
    await route.render(fragment, hash.match(route.pattern));
  } catch (error) {
    console.error(error);
    fragment.replaceChildren(
      h('p', { class: 'notice' }, 'Something went wrong. Please reload the page.'),
    );
  }
  if (current !== navigationId) return;

  view.replaceChildren(fragment);
  revokeUrls(staleUrls);
  window.scrollTo(0, 0);
  showPendingAlert().catch((error) => console.error(error));

  document.querySelectorAll('.tab').forEach((tab) => {
    if (tab.dataset.tab === route.tab) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
}

applyTheme();
window.addEventListener('hashchange', router);
router();

// Offline support: register the service worker (ignored by browsers that lack it).
// Not in the Android app: its files are already inside the APK.
if ('serviceWorker' in navigator && !isAndroidApp) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => console.error('Service worker', error));
  });
}
