import { addRun, deleteRun, getLastUsedPairId, getPairs, getRun, saveRun } from '../db.js';
import { formatDistance, fromKm, getUnits, roundTo, toKm } from '../units.js';
import { formatDate, h, todayISO } from '../utils.js';
import { crossesLimit, pairTotalKm, raiseWearAlert } from '../alerts.js';
import { pairName } from './home.js';

const MAX_RUN_KM = 1000;

/**
 * Log a new run, or edit an existing one.
 * @param {{ runId?: string, pairId?: string }} options
 *   runId: edit that run; pairId: pre-select that pair for a new run (and come back to its page).
 */
export async function renderRunForm(root, { runId = null, pairId = null } = {}) {
  const [pairs, lastPairId, existing] = await Promise.all([
    getPairs(),
    getLastUsedPairId(),
    runId ? getRun(runId) : null,
  ]);

  // Where to go back to: the pair's page when we came from it, otherwise Home.
  const returnPairId = existing?.pairId ?? (pairs.some((p) => p.id === pairId) ? pairId : null);
  const backHref = returnPairId ? `#/pair/${returnPairId}` : '#/home';

  root.append(
    h('a', { class: 'back-link', href: backHref }, '‹ Back'),
    h('header', { class: 'page-header' }, h('h1', {}, existing ? 'Edit run' : 'Log a run')),
  );

  if (runId && !existing) {
    root.append(h('p', { class: 'notice' }, 'This run no longer exists.'));
    return;
  }

  if (pairs.length === 0) {
    root.append(
      h('div', { class: 'empty' },
        h('p', {}, h('strong', {}, 'Add a pair first')),
        h('p', { class: 'muted' }, 'Runs are logged against a pair of shoes.'),
        h('a', { class: 'btn btn-primary', href: '#/pair/new' }, 'Add a pair'),
      ),
    );
    return;
  }

  const has = (id) => pairs.some((p) => p.id === id);
  const selectedId = existing?.pairId
    ?? (has(pairId) ? pairId : has(lastPairId) ? lastPairId : pairs[pairs.length - 1].id);

  const pairSelect = h('select', { id: 'pairId', name: 'pairId', required: true },
    pairs.map((pair) => h('option', { value: pair.id, selected: pair.id === selectedId }, pairName(pair))),
  );
  const units = getUnits();
  const maxRun = Math.round(fromKm(MAX_RUN_KM));
  const initialValue = existing ? String(roundTo(fromKm(existing.km), 2)) : '';
  const kmInput = h('input', {
    type: 'number', id: 'km', name: 'km', inputmode: 'decimal', min: 0.1, step: 0.01,
    required: true, placeholder: 'e.g. 10.5', 'aria-describedby': 'km-error',
    value: initialValue,
  });
  const dateInput = h('input', {
    type: 'date', id: 'date', name: 'date', required: true, max: todayISO(),
    value: existing?.date ?? todayISO(), 'aria-describedby': 'date-error',
  });
  const kmError = h('p', { class: 'field-error', id: 'km-error', 'aria-live': 'polite' });
  const dateError = h('p', { class: 'field-error', id: 'date-error', 'aria-live': 'polite' });
  const formError = h('p', { class: 'form-error', role: 'alert' });
  const saveBtn = h('button', { type: 'submit', class: 'btn btn-primary btn-block' },
    existing ? 'Save changes' : 'Save run');

  function setError(input, errorEl, message) {
    errorEl.textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    return !message;
  }

  function validate() {
    const raw = kmInput.value.trim();
    const km = raw === '' ? NaN : Number(raw);
    const date = dateInput.value;
    const kmOk = setError(kmInput, kmError,
      !Number.isFinite(km) || km <= 0 ? 'Enter a distance greater than 0.'
        : km > maxRun ? `A single run can't be more than ${maxRun} ${units}.`
          : '');
    const dateOk = setError(dateInput, dateError,
      !date ? 'Enter the date of the run.'
        : date > todayISO() ? "The date can't be in the future."
          : '');
    if (!kmOk) kmInput.focus();
    else if (!dateOk) dateInput.focus();
    return kmOk && dateOk ? km : null;
  }

  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'pairId' }, 'Shoes'), pairSelect),
    h('div', { class: 'row' },
      h('div', { class: 'field' }, h('label', { for: 'km' }, `Distance (${units})`), kmInput, kmError),
      h('div', { class: 'field' }, h('label', { for: 'date' }, 'Date'), dateInput, dateError),
    ),
    formError,
    h('div', { class: 'form-actions' },
      saveBtn,
      h('a', { class: 'btn btn-secondary btn-block', href: backHref }, 'Cancel'),
    ),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError.textContent = '';
    const km = validate();
    if (km === null) return;

    const run = {
      id: existing?.id ?? crypto.randomUUID(),
      pairId: pairSelect.value,
      date: dateInput.value,
      // Unchanged field: keep the stored value, so km → mi → km rounding never drifts.
      km: existing && kmInput.value.trim() === initialValue ? existing.km : toKm(km),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    saveBtn.disabled = true;
    try {
      const pair = pairs.find((p) => p.id === run.pairId);
      const beforeKm = await pairTotalKm(pair);
      await (existing ? saveRun(run) : addRun(run));
      if (crossesLimit(pair, beforeKm, await pairTotalKm(pair))) raiseWearAlert(pair);
      // replace(): the back button then skips the form we just submitted.
      location.replace(returnPairId ? `#/pair/${run.pairId}` : '#/home');
    } catch (error) {
      console.error(error);
      formError.textContent = "Couldn't save this run. Please try again.";
      saveBtn.disabled = false;
    }
  });

  root.append(form);

  if (existing) {
    const deleteBtn = h('button', { type: 'button', class: 'btn btn-danger btn-block' }, 'Delete this run');
    deleteBtn.addEventListener('click', async () => {
      const ok = confirm(`Delete the ${formatDistance(existing.km)} run of ${formatDate(existing.date)}?`);
      if (!ok) return;
      deleteBtn.disabled = true;
      try {
        await deleteRun(existing.id);
        location.replace(backHref);
      } catch (error) {
        console.error(error);
        formError.textContent = "Couldn't delete this run. Please try again.";
        deleteBtn.disabled = false;
      }
    });
    root.append(h('div', { class: 'danger-zone' }, deleteBtn));
  }
}
