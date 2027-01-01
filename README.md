# Shoedometer

**Track the distance on each pair of running shoes, privately.**

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
![Tracking: none](https://img.shields.io/badge/tracking-none-2F5D50)
![Account: none](https://img.shields.io/badge/account-none-2F5D50)

Shoedometer tells you at a glance how far each of your running shoes has gone, and warns you
when a pair reaches the end of its life. Everything stays on your device: no cloud, no account,
no server, no subscription, no ads, no tracking.

<p>
  <img src="docs/screenshots/home.jpg" alt="Home screen: each pair with its distance and wear bar" width="240">
  <img src="docs/screenshots/stats-calendar.jpg" alt="Stats: totals and a 4-week calendar coloured by pair" width="240">
  <img src="docs/screenshots/stats-graph.jpg" alt="Stats: 12-month chart stacked by pair" width="240">
</p>

## Features

- **Pairs**: brand, model, type (road, trail, race…), colour, photo, purchase date, starting
  distance and a wear limit.
- **Runs**: log a run in a few taps; edit or delete it from the pair's history.
- **Wear alerts**: a message, and optionally a notification, when a pair reaches its limit.
- **Stats**: week, month and year totals; a 4-week calendar and a 12-month chart coloured by
  pair; distance per pair, overall or over the last 4 weeks, with a projection of when each pair
  will reach its limit.
- **Kilometres or miles**, light or dark theme.
- **Your data is yours**: export a readable JSON backup at any time, import it on another
  device.
- **Works offline**.

## Install

- **Android**: coming soon on [F-Droid](https://f-droid.org).
- **Web**: open [shoedometer.netlify.app](https://shoedometer.netlify.app) and add it to your home
  screen.

## Privacy

Shoedometer has no server. Your shoes, runs and photos are stored in your browser's or the app's
local storage (IndexedDB) and never leave your device, unless you export a backup yourself.
There are no analytics, no ads and no third-party requests; the font is shipped with the app.

## Development

Plain HTML, CSS and JavaScript modules: no framework, no build step, no npm dependency.

```bash
git clone https://github.com/Kelian98/shoedometer.git
cd shoedometer
python3 -m http.server 8000 --directory public
```

Then open <http://localhost:8000>.

### Android app

The Android app (`android/`) is a small Kotlin shell: a WebView that shows the files of `public/`,
packaged inside the APK and served locally. It has **no Internet permission**. Building it needs
JDK 17 or later and the Android SDK (platform 35, build-tools 34):

```bash
cd android
echo "sdk.dir=$HOME/Android/Sdk" > local.properties
./gradlew assembleDebug   # app/build/outputs/apk/debug/app-debug.apk
```

## Support

Shoedometer is free and will stay free. If it helps you, you can support its development with a
donation on [Liberapay](https://liberapay.com/Kelian6798/donate) or
[PayPal](https://paypal.me/KelianSommer). Bug reports and ideas are welcome in the
[issues](https://github.com/Kelian98/shoedometer/issues).

## License

Copyright (C) 2027 Kélian Sommer

Shoedometer is free software: you can redistribute it and/or modify it under the terms of the
GNU General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. See [LICENSE](LICENSE).

The Archivo font (`public/fonts/`) is licensed under the SIL Open Font License 1.1; see
[`public/fonts/OFL.txt`](public/fonts/OFL.txt).
