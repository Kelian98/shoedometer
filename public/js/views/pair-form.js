import { deletePair, getPair, savePair } from '../db.js';
import { resizeImage } from '../image.js';
import { fromKm, getUnits, roundTo, toKm } from '../units.js';
import { isPairColor, PAIR_COLORS } from '../pair-colors.js';
import { SHOE_TYPES, isShoeType } from '../shoe-types.js';
import { h, todayISO } from '../utils.js';
import { pairName, thumbnail } from './home.js';

const DEFAULT_ALERT = { km: 700, mi: 435 };
const MAX_DISTANCE = 100000;

/** Render the add form (id = null) or the edit form for an existing pair. */
export async function renderPairForm(root, id) {
  const existing = id ? await getPair(id) : null;

  if (id && !existing) {
    root.append(
      h('a', { class: 'back-link', href: '#/home' }, '‹ Back'),
      h('p', { class: 'notice' }, 'This pair no longer exists.'),
    );
    return;
  }

  let photo = existing?.photo ?? null;

  // ---------- Fields ----------
  const field = (name, label, input, hint) => {
    const error = h('p', { class: 'field-error', id: `${name}-error`, 'aria-live': 'polite' });
    input.id = name;
    input.name = name;
    input.setAttribute('aria-describedby', `${name}-error`);
    return {
      input,
      error,
      el: h('div', { class: 'field' },
        h('label', { for: name }, label),
        input,
        hint && h('p', { class: 'hint' }, hint),
        error,
      ),
    };
  };

  const brand = field('brand', 'Brand',
    h('input', { type: 'text', required: true, maxlength: 40, autocomplete: 'off', placeholder: 'e.g. Hoka', value: existing?.brand ?? '' }));
  const model = field('model', 'Model',
    h('input', { type: 'text', required: true, maxlength: 60, autocomplete: 'off', placeholder: 'e.g. Speedgoat 6', value: existing?.model ?? '' }));
  const type = field('type', 'Type (optional)',
    h('select', {},
      h('option', { value: '' }, '—'),
      Object.entries(SHOE_TYPES).map(([value, label]) =>
        h('option', { value, selected: existing?.type === value }, label)),
    ));
  const purchaseDate = field('purchaseDate', 'Date acquired',
    h('input', { type: 'date', required: true, max: todayISO(), value: existing?.purchaseDate ?? todayISO() }));
  const units = getUnits();
  const initialValue = existing ? String(roundTo(fromKm(existing.initialKm), 1)) : '0';
  const alertValue = existing ? String(Math.round(fromKm(existing.alertKm))) : String(DEFAULT_ALERT[units]);
  const initialKm = field('initialKm', 'Distance already run',
    h('input', { type: 'number', inputmode: 'decimal', min: 0, step: 0.1, value: initialValue }),
    `In ${units}. Leave 0 for a new pair.`);
  const alertKm = field('alertKm', 'Alert threshold',
    h('input', { type: 'number', inputmode: 'numeric', min: 1, step: 1, value: alertValue }),
    units === 'mi' ? 'In mi. Most running shoes last 300–500 mi.' : 'In km. Most running shoes last 500–800 km.');

  // ---------- Photo ----------
  const photoInput = h('input', { type: 'file', accept: 'image/*', id: 'photo', class: 'visually-hidden' });
  const photoPreview = h('div', {});
  const photoError = h('p', { class: 'field-error', 'aria-live': 'polite' });
  const removePhotoBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, 'Remove');
  const choosePhotoLabel = h('label', { for: 'photo', class: 'btn btn-secondary' });

  function showPhoto() {
    photoPreview.replaceChildren(thumbnail({ photo }));
    choosePhotoLabel.textContent = photo ? 'Change photo' : 'Add photo';
    removePhotoBtn.hidden = !photo;
  }

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files[0];
    photoInput.value = ''; // allow picking the same file again
    if (!file) return;
    photoError.textContent = '';
    try {
      photo = await resizeImage(file);
      showPhoto();
    } catch (error) {
      console.error(error);
      photoError.textContent = "This file couldn't be read as an image. Try another photo.";
    }
  });

  removePhotoBtn.addEventListener('click', () => {
    photo = null;
    showPhoto();
  });

  showPhoto();

  const photoField = h('div', { class: 'field' },
    h('span', { class: 'label' }, 'Photo (optional)'),
    h('div', { class: 'photo-field' },
      photoPreview,
      h('div', { class: 'photo-actions' }, choosePhotoLabel, photoInput, removePhotoBtn),
    ),
    photoError,
  );

  // ---------- Validation ----------
  function setError(f, message) {
    f.error.textContent = message;
    if (message) f.input.setAttribute('aria-invalid', 'true');
    else f.input.removeAttribute('aria-invalid');
    return !message;
  }

  function readNumber(f) {
    const raw = f.input.value.trim();
    return raw === '' ? NaN : Number(raw);
  }

  function validate() {
    const today = todayISO();
    const dateValue = purchaseDate.input.value;
    const initial = readNumber(initialKm);
    const alert = readNumber(alertKm);

    const results = [
      setError(brand, brand.input.value.trim() ? '' : 'Enter the brand.'),
      setError(model, model.input.value.trim() ? '' : 'Enter the model.'),
      setError(purchaseDate,
        !dateValue ? 'Enter the date you got this pair.'
          : dateValue > today ? "The date can't be in the future."
            : ''),
      setError(initialKm,
        !Number.isFinite(initial) || initial < 0 ? 'Enter a distance of 0 or more.'
          : initial > MAX_DISTANCE ? 'That distance looks too large.'
            : ''),
      setError(alertKm,
        !Number.isFinite(alert) || alert <= 0 ? 'Enter a threshold greater than 0.'
          : alert > MAX_DISTANCE ? 'That threshold looks too large.'
            : ''),
    ];
    const firstInvalid = [brand, model, purchaseDate, initialKm, alertKm][results.indexOf(false)];
    firstInvalid?.input.focus();
    return !firstInvalid;
  }

  // ---------- Submit & delete ----------
  const formError = h('p', { class: 'form-error', role: 'alert' });
  // Colour: a row of round swatches (radio buttons), "none" first.
  const swatch = (value, label) => h('label', { class: 'swatch', 'data-color': value || null, title: label },
    h('input', { type: 'radio', name: 'color', value, checked: (existing?.color ?? '') === value }),
    h('span', { class: 'visually-hidden' }, label),
  );
  const colorField = h('fieldset', { class: 'field swatches' },
    h('legend', {}, 'Colour (optional)'),
    h('div', { class: 'swatch-row' },
      swatch('', 'No colour'),
      Object.entries(PAIR_COLORS).map(([value, label]) => swatch(value, label)),
    ),
  );

  const saveBtn = h('button', { type: 'submit', class: 'btn btn-primary btn-block' },
    existing ? 'Save changes' : 'Add pair');

  const form = h('form', { class: 'form', novalidate: true },
    brand.el,
    model.el,
    type.el,
    colorField,
    photoField,
    purchaseDate.el,
    h('div', { class: 'row' }, initialKm.el, alertKm.el),
    formError,
    h('div', { class: 'form-actions' },
      saveBtn,
      h('a', { class: 'btn btn-secondary btn-block', href: existing ? `#/pair/${existing.id}` : '#/home' }, 'Cancel'),
    ),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError.textContent = '';
    if (!validate()) return;

    const pair = {
      id: existing?.id ?? crypto.randomUUID(),
      brand: brand.input.value.trim(),
      model: model.input.value.trim(),
      type: isShoeType(type.input.value) ? type.input.value : null,
      color: isPairColor(form.elements.color.value) ? form.elements.color.value : null,
      photo,
      purchaseDate: purchaseDate.input.value,
      // Unchanged fields keep their stored value, so km → mi → km rounding never drifts.
      initialKm: existing && initialKm.input.value.trim() === initialValue
        ? existing.initialKm : toKm(readNumber(initialKm)),
      alertKm: existing && alertKm.input.value.trim() === alertValue
        ? existing.alertKm : toKm(readNumber(alertKm)),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    saveBtn.disabled = true;
    try {
      await savePair(pair);
      // replace(): the back button then skips the form we just submitted.
      location.replace(existing ? `#/pair/${pair.id}` : '#/home');
    } catch (error) {
      console.error(error);
      formError.textContent = "Couldn't save this pair. Check that your browser allows site storage, then try again.";
      saveBtn.disabled = false;
    }
  });

  const backHref = existing ? `#/pair/${existing.id}` : '#/home';
  root.append(
    h('a', { class: 'back-link', href: backHref }, '‹ Back'),
    h('header', { class: 'page-header' },
      h('h1', {}, existing ? 'Edit pair' : 'New pair'),
    ),
    form,
  );

  if (existing) {
    const deleteBtn = h('button', { type: 'button', class: 'btn btn-danger btn-block' }, 'Delete this pair');
    deleteBtn.addEventListener('click', async () => {
      const ok = confirm(`Delete "${pairName(existing)}" and all its runs? This can't be undone.`);
      if (!ok) return;
      deleteBtn.disabled = true;
      try {
        await deletePair(existing.id);
        location.replace('#/home');
      } catch (error) {
        console.error(error);
        formError.textContent = "Couldn't delete this pair. Please try again.";
        deleteBtn.disabled = false;
      }
    });
    root.append(h('div', { class: 'danger-zone' }, deleteBtn));
  }
}
