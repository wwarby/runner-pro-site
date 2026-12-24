# runner-pro-site

The website for Runner Pro, a data field for runners on Garmin watches, with the setup page that turns a screen design into a setup code for the app's settings.

A plain Jekyll site: pages, styles and scripts are plain HTML, CSS and JavaScript modules. It's a companion to [Walker Pro's site](https://walker-pro.wwarby.com) and shares its look: keep the two alike.

| Path | What |
| --- | --- |
| `index.html`, `setup/`, `help/`, `404.html` | The pages |
| `_layouts/default.html` | Every page's head, header and footer |
| `_includes/structured-data.html` | What search engines read about each page |
| `_data/i18n/en.yml` | Every word on the site |
| `assets/css/site.css` | The look shared with Walker Pro, in Runner blue |
| `assets/css/runner.css` | What only this site has: the home page's sections, the setup page and help |
| `assets/js/designer.js` | The setup page |
| `assets/js/later.js` | Puts off work until a tap has been shown, which keeps the pages quick |
| `assets/js/setup.js`, `templates.js` | What a setup holds and may hold, and the templates |
| `assets/js/layout.js`, `watch.js` | Place and draw a watch screen as SVG by the app's layout rules (`source/RunnerLayout.mc`, `Graphs.mc`, `Theme.mc` there). Change both together |
| `assets/js/run.js` | The made-up runs the watches show |
| `assets/js/home.js`, `watch-case.js`, `page.js` | The home page's watches, the drawn case, and what every page does |
| `assets/js/setup-code.js`, `catalogue.js`, `icons.js`, `watches.js` | Copied from the app's repo by `scripts/sync_app.py`. Never edit them here |
| `assets/js/qrcode.js` | QR code maker |
| `scripts/scene.py` | Draws the pictures behind the watches |
| `scripts/pictures.js` | Makes the icons and the sharing picture |

## Setup codes

Every code ever made must keep working, on every later watch and every later version of this page. The format and its rules are in the app's repo. Never edit the fixtures in `tests/` or loosen `tests/codes.test.js`. The page may only use a new setting once the app that reads it is out.

## Addresses

`setup/#<template>` opens a template, `setup/#layout-<name>` a layout, and `setup/#c=<code>` a setup code.

## Building and checking

```sh
jekyll serve              # look at it
npm ci                    # once, for the tests
npx playwright install    # once: Chrome, Firefox and Safari's engine
npm test                  # build, then everything below but speed
npm run test:unit         # setup codes, layouts, runs, templates and the built pages: seconds
npm run test:browser      # every page in every browser; add setup, or -- --project=iphone, for a part
npm run test:speed        # Lighthouse on every page; fails under 95 out of 100
```

`playwright.config.js` lists the browsers and devices. One that isn't installed is left out with a warning. In `tests/browser/`:

- `home`, `setup`, `help`: what people do on each page. `everything` presses every control there is.
- `screens`: every page at 23 sizes from 320 to 3840 pixels, phones held sideways included.
- `access`: WCAG 2.2 AA, and the designer by keyboard alone. `trouble`: no storage, clipboard, fonts or scripts, and odd links.
- `speed`: Core Web Vitals and the time each tap takes on a slow phone (Chrome only).
- `spacing`: draws every layout, look and template and thousands of random setups on small to large watches, and fails if anything touches or a number is missing. `SETUPS=20000` tries more.

Any test there also fails on a script error, a missing file or a request to another site.
