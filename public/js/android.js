// Bridge to the Android app (see android/): `ShoedometerAndroid` exists only inside the app's
// WebView. In a browser `isAndroidApp` is false and nothing here is used.

const bridge = window.ShoedometerAndroid ?? null;
export const isAndroidApp = bridge !== null;

// Calls that wait for the user (file dialog, permission prompt) answer later through this callback.
let nextId = 0;
const pending = new Map();
window.shoedometerAndroidCallback = (id, value) => {
  pending.get(id)?.(value);
  pending.delete(id);
};
const call = (method, ...args) => new Promise((resolve) => {
  nextId += 1;
  pending.set(nextId, resolve);
  bridge[method](nextId, ...args);
});

/** Opens Android's "Save as" dialog. Resolves to true once written, false if cancelled or failed. */
export const saveFile = (name, mimeType, text) => call('saveFile', name, mimeType, text);

/** "granted", "denied" or "default", like Notification.permission. */
export const notificationPermission = () => bridge.notificationPermission();

/** Asks Android for the notification permission. Resolves to the new permission. */
export const requestNotificationPermission = () => call('requestNotificationPermission');

/** Colours the phone's status and navigation bars like the page. Does nothing in a browser. */
export const setSystemBars = (dark) => bridge?.setSystemBars(dark);

/** Shows a system notification; tapping it opens `hash` in the app. */
export const showNotification = (tag, title, body, hash) => bridge.showNotification(tag, title, body, hash);
