// Public links of the project: source code and donations.
// A donation link still set to its placeholder is not shown anywhere in the app.

export const SOURCE_URL = 'https://github.com/Kelian98/shoedometer';
export const LICENSE_NAME = 'GPL-3.0-or-later';

const LIBERAPAY_USERNAME = 'LIBERAPAY_USERNAME'; // TODO: Kélian's Liberapay username
const PAYPAL_ME = 'PAYPAL_ME'; // TODO: Kélian's paypal.me name

const isSet = (value) => !/^[A-Z_]+$/.test(value);

/** Donation links that are configured, in display order. */
export function donationLinks() {
  return [
    isSet(LIBERAPAY_USERNAME) && { label: 'Donate with Liberapay', url: `https://liberapay.com/${LIBERAPAY_USERNAME}/donate` },
    isSet(PAYPAL_ME) && { label: 'Donate with PayPal', url: `https://paypal.me/${PAYPAL_ME}` },
  ].filter(Boolean);
}
