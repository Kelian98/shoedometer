// Colour theme: "system" (follow the phone), "light" or "dark".
// The effective theme is written on <html data-theme="…">; the CSS only reads that attribute.
// index.html runs the same logic inline in <head> first, so the page never flashes the wrong theme.

import { setSystemBars } from './android.js';

const STORAGE_KEY = 'shoedometer.theme';
const BAR_COLOURS = { light: '#F6F4EF', dark: '#15181A' }; // phone status bar, matches --bg

export const THEME_NAMES = { system: 'System', light: 'Light', dark: 'Dark' };

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

/** Saved preference: "system" (default), "light" or "dark". */
export function getTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

/** Put the effective theme on the page. */
export function applyTheme() {
  const preference = getTheme();
  const effective = preference === 'system' ? (systemDark.matches ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = effective;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOURS[effective]);
  setSystemBars(effective === 'dark'); // Android app only: status and navigation bars follow the theme
}

export function setTheme(preference) {
  try {
    if (preference === 'light' || preference === 'dark') localStorage.setItem(STORAGE_KEY, preference);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the choice applies until the page is reloaded.
    document.documentElement.dataset.theme = preference === 'system'
      ? (systemDark.matches ? 'dark' : 'light') : preference;
    return;
  }
  applyTheme();
}

// In "system" mode, follow the phone live (e.g. automatic dark mode at sunset).
systemDark.addEventListener('change', () => {
  if (getTheme() === 'system') applyTheme();
});
