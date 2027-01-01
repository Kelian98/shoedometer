// Pair colours: stored key → name shown in the app. Optional on each pair (null = no colour).
// The hex values live in styles.css (one step for the light theme, one for the dark theme).
// Six hues checked with a colour-blindness validator: next to each other in this order they stay
// distinct for protan and deutan vision, in both themes. Orange and yellow are left out on purpose:
// orange is the wear alert.
export const PAIR_COLORS = {
  aqua: 'Aqua',
  blue: 'Blue',
  pink: 'Pink',
  green: 'Green',
  violet: 'Violet',
  red: 'Red',
};

export const isPairColor = (value) => Object.hasOwn(PAIR_COLORS, value);
