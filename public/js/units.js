// Distance units. Everything is stored in kilometres; miles only exist on screen and in forms.

const STORAGE_KEY = 'shoedometer.units';
const KM_PER_MI = 1.609344;

export const UNIT_NAMES = { km: 'Kilometres', mi: 'Miles' };

/** Current unit: "km" (default) or "mi". */
export function getUnits() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'mi' ? 'mi' : 'km';
  } catch {
    return 'km'; // storage blocked (private mode on some browsers)
  }
}

export function setUnits(units) {
  try {
    localStorage.setItem(STORAGE_KEY, units === 'mi' ? 'mi' : 'km');
  } catch {
    // Ignore: the choice just won't survive a reload.
  }
}

/** Kilometres → current unit (number). */
export const fromKm = (km) => (getUnits() === 'mi' ? km / KM_PER_MI : km);

/** Current unit → kilometres, rounded to the metre to avoid float noise. */
export const toKm = (value) => roundKm(getUnits() === 'mi' ? value * KM_PER_MI : value);

export const roundKm = (km) => Math.round(km * 1000) / 1000;

/** Round to `decimals` places (for pre-filling form fields). */
export const roundTo = (value, decimals) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/** A distance in the current unit, number only, 1 decimal at most: "12.3". */
export function formatValue(km) {
  return (Math.round(fromKm(km) * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
}

/** A distance with its unit: "12.3 km" or "7.6 mi". */
export const formatDistance = (km) => `${formatValue(km)} ${getUnits()}`;
