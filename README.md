# runner-pro-site

The website for Runner Pro, a data field for runners on Garmin watches, with the setup page that turns a screen design into a setup code for the app's settings.

A plain Jekyll site: pages, styles and scripts are plain HTML, CSS and JavaScript modules. It's a companion to [Walker Pro's site](https://walker-pro.wwarby.com) and shares its look: keep the two alike.

| Path | What |
| --- | --- |
| `index.html`, `setup/`, `help/`, `404.html` | The pages |
| `_layouts/default.html` | Every page's head, header and footer |
| `_data/i18n/en.yml` | Every word on the site |
| `assets/css/site.css` | The look shared with Walker Pro, in Runner blue |
| `assets/css/runner.css` | What only this site has: the home page's sections, the setup page and help |
| `assets/js/designer.js` | The setup page |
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
jekyll serve                      # look at it
npm test                          # after jekyll build: setup codes, then spacing
node tests/designer.js            # presses everything on the setup page
```

`tests/spacing.js` draws every layout, look and template and thousands of random setups on small to large watches, and fails if anything touches or a number is missing. Give it a number to change how many random setups it tries. The browser tests need Playwright; set `PLAYWRIGHT` to its folder if it's installed elsewhere.
