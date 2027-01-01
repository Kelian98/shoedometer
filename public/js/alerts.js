// Wear alert: when a saved run makes a pair reach its limit, show a message in the app and,
// if the user turned it on, a local system notification (no server: it is sent right away).
import * as android from './android.js';
import { getPair, getRunsForPair } from './db.js';
import { formatDistance } from './units.js';
import { h, icon } from './utils.js';
import { pairName } from './views/home.js';

const PENDING_KEY = 'shoedometer.pendingAlert'; // sessionStorage: pair id to announce on the next page
const NOTIFY_KEY = 'shoedometer.notify'; // localStorage: "on" when system notifications are wanted

/** Total distance of a pair: starting distance + all its runs. */
export async function pairTotalKm(pair) {
  const runs = await getRunsForPair(pair.id);
  return pair.initialKm + runs.reduce((sum, run) => sum + run.km, 0);
}

/** True when going from `beforeKm` to `afterKm` reaches the pair's limit. */
export const crossesLimit = (pair, beforeKm, afterKm) => beforeKm < pair.alertKm && afterKm >= pair.alertKm;

/** Remember the alert for the page we are about to show, and send the notification now. */
export function raiseWearAlert(pair) {
  try {
    sessionStorage.setItem(PENDING_KEY, pair.id);
  } catch {
    // Storage blocked: the notification (if on) and the orange card still tell the user.
  }
  notify(pair);
}

// ---------- In-app message ----------

/** Called after each page is drawn: shows the pending alert, if any. */
export async function showPendingAlert() {
  let pairId = null;
  try {
    pairId = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    return;
  }
  if (!pairId) return;
  const pair = await getPair(pairId);
  if (!pair) return;

  const onPairPage = location.hash === `#/pair/${pair.id}`;
  const dialog = h('dialog', { class: 'alert-dialog', 'aria-labelledby': 'alert-title' },
    icon('M12 4 2.5 20h19L12 4Z', 'M12 10v4.5M12 17.2v.1'),
    h('h2', { id: 'alert-title' }, `Time to replace your ${pairName(pair)}`),
    h('p', {}, `It just reached ${formatDistance(pair.alertKm)}, the limit you set.`),
    h('div', { class: 'alert-actions' },
      !onPairPage && h('a', { class: 'btn btn-secondary', href: `#/pair/${pair.id}` }, 'See pair'),
      h('button', { type: 'button', class: 'btn btn-primary' }, 'OK'),
    ),
  );
  dialog.querySelectorAll('a, button').forEach((el) => el.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- System notification ----------

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * What this device allows: "ok", "install" (iPhone Safari tab: only the installed app can notify)
 * or "unsupported".
 */
export function notificationSupport() {
  if (android.isAndroidApp) return 'ok';
  if ('Notification' in window && 'serviceWorker' in navigator) return 'ok';
  return isIOS() ? 'install' : 'unsupported';
}

/** The phone's answer for notifications: "granted", "denied" or "default" (not asked yet). */
export function notificationPermission() {
  if (android.isAndroidApp) return android.notificationPermission();
  return 'Notification' in window ? Notification.permission : 'default';
}

/** True when the user turned notifications on and the phone allows them. */
export function notificationsOn() {
  try {
    return notificationSupport() === 'ok'
      && notificationPermission() === 'granted'
      && localStorage.getItem(NOTIFY_KEY) === 'on';
  } catch {
    return false;
  }
}

/**
 * Turn notifications on (asks the phone's permission) or off.
 * @returns {Promise<"on"|"off"|"denied">}
 */
export async function setNotifications(wanted) {
  if (!wanted) {
    localStorage.removeItem(NOTIFY_KEY);
    return 'off';
  }
  const permission = android.isAndroidApp
    ? await android.requestNotificationPermission()
    : await Notification.requestPermission();
  if (permission !== 'granted') {
    localStorage.removeItem(NOTIFY_KEY);
    return 'denied';
  }
  localStorage.setItem(NOTIFY_KEY, 'on');
  return 'on';
}

async function notify(pair) {
  if (!notificationsOn()) return;
  const title = `Time to replace your ${pairName(pair)}`;
  const body = `It just reached ${formatDistance(pair.alertKm)}, the limit you set.`;
  if (android.isAndroidApp) {
    android.showNotification(`wear-${pair.id}`, title, body, `#/pair/${pair.id}`);
    return;
  }
  const options = {
    body,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: `wear-${pair.id}`, // one notification per pair, replaced rather than stacked
    data: { url: `./#/pair/${pair.id}` },
  };
  try {
    // Android only allows notifications through the service worker.
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options); // eslint-disable-line no-new
  } catch (error) {
    console.warn('Notification not shown', error);
  }
}
