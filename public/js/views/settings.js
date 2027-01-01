import { BackupError, downloadBackup, readBackup, restoreBackup } from '../backup.js';
import { exportAll } from '../db.js';
import { getTheme, setTheme, THEME_NAMES } from '../theme.js';
import { getUnits, setUnits, UNIT_NAMES } from '../units.js';
import { h } from '../utils.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A row of radio buttons styled as a segmented control. Returns the option labels. */
function segments(name, options, current, onChange) {
  return Object.entries(options).map(([value, label]) => {
    const input = h('input', { type: 'radio', name, value, checked: value === current });
    input.addEventListener('change', () => onChange(value));
    return h('label', { class: 'segment' }, input, h('span', {}, label));
  });
}

/** Tick the option whose value matches (after a backup import). */
function select(options, value) {
  options.forEach((label) => {
    const input = label.querySelector('input');
    input.checked = input.value === value;
  });
}

export function renderSettings(root) {
  const themeOptions = segments('theme', THEME_NAMES, getTheme(), setTheme);
  const unitOptions = segments('units', UNIT_NAMES, getUnits(), setUnits);

  // ---------- Backup ----------
  const status = h('p', { class: 'backup-status', role: 'status' });
  const showStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  };

  const exportBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, 'Export backup');
  exportBtn.addEventListener('click', async () => {
    exportBtn.disabled = true;
    showStatus('');
    try {
      const counts = await downloadBackup();
      showStatus(`Backup downloaded: ${plural(counts.pairs, 'pair')}, ${plural(counts.runs, 'run')}.`);
    } catch (error) {
      console.error(error);
      showStatus("Couldn't create the backup. Please try again.", true);
    } finally {
      exportBtn.disabled = false;
    }
  });

  const importInput = h('input', {
    type: 'file', id: 'import-file', class: 'visually-hidden', accept: '.json,application/json',
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    importInput.value = ''; // allow picking the same file again
    if (!file) return;
    showStatus('Reading backup…');
    try {
      const backup = await readBackup(file);
      const now = await exportAll();
      const ok = confirm(
        `This will replace all your current data (${plural(now.pairs.length, 'pair')}, ${plural(now.runs.length, 'run')}) `
        + `with the backup (${plural(backup.pairs.length, 'pair')}, ${plural(backup.runs.length, 'run')}). Continue?`,
      );
      if (!ok) {
        showStatus('Import cancelled. Nothing was changed.');
        return;
      }
      await restoreBackup(backup);
      select(unitOptions, backup.settings.units);
      select(themeOptions, backup.settings.theme);
      showStatus(`Backup restored: ${plural(backup.pairs.length, 'pair')}, ${plural(backup.runs.length, 'run')}.`);
    } catch (error) {
      if (error instanceof BackupError) {
        showStatus(error.message, true); // expected: the file itself is wrong
      } else {
        console.error(error);
        showStatus("Couldn't import this backup. Nothing was changed.", true);
      }
    }
  });

  root.append(
    h('header', { class: 'page-header' }, h('h1', {}, 'Settings')),

    h('section', { class: 'settings-section' },
      h('h2', {}, 'Appearance'),
      h('fieldset', { class: 'card segmented' },
        h('legend', { class: 'visually-hidden' }, 'Colour theme'),
        themeOptions,
      ),
    ),

    h('section', { class: 'settings-section' },
      h('h2', {}, 'Units'),
      h('fieldset', { class: 'card segmented' },
        h('legend', { class: 'visually-hidden' }, 'Distance units'),
        unitOptions,
      ),
    ),

    h('section', { class: 'settings-section' },
      h('h2', {}, 'Backup'),
      h('div', { class: 'card backup' },
        h('p', { class: 'muted' },
          'Your data lives only on this device. Export a backup file regularly, and import it to restore '
          + 'your shoes on a new phone or after clearing your browser.'),
        exportBtn,
        h('label', { for: 'import-file', class: 'btn btn-secondary btn-block' }, 'Import backup'),
        importInput,
        h('p', { class: 'hint' }, 'Importing replaces all current data.'),
        status,
      ),
    ),
  );
}
