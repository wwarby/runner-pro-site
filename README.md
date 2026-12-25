# runner-pro-site

The website for Runner Pro, a data field for runners on Garmin watches, with the setup page that turns a screen design into a setup code for the app's settings.

A plain Jekyll site: pages, styles and scripts are plain HTML, CSS and JavaScript modules. It's a companion to [Walker Pro's site](https://walker-pro.wwarby.com) and shares its look: keep the two alike.

| Path | What |
| --- | --- |
| `_layouts/home.html`, `setup.html`, `help.html` | The pages. `404.html` is only in English |
| `index.html`, `setup/`, `help/`, `<language>/...` | Stubs that build each page in each language, made by `scripts/languages.js` |
| `_layouts/default.html` | Every page's head, header, language menus and footer |
| `_includes/structured-data.html` | What search engines read about each page |
| `_data/i18n/<code>.yml` | Every word on the site, a file per language. `en.yml` is the master copy |
| `_data/languages.yml`, `_data/cards.yml` | The languages, and the colours and icons of the home page's cards |
| `_includes/language-choice.html`, `language-menu.html` | Sends a visitor to their language, and the menu to change it |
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

Every code ever made must keep working, on every later watch and every later version of this page. The format and its rules are in the app's repo. Never edit the frozen files (`tests/setup-codes-*.json`, `tests/codes.json`, `tests/fixtures/`) or loosen the tests that read them. The page may only use a new setting once the app that reads it is out.

## Addresses

`setup/#<template>` opens a template, `setup/#layout-<name>` a layout, and `setup/#c=<code>` a setup code.

## Languages

The site is in 27 languages: English at the root, the others in their own folder (`/de/setup/`). A first visit to an English page
goes to the browser's language if it's here. A language picked from a menu is remembered (`localStorage.lang`) and always wins.
Search engines are never sent anywhere.

- **Changing English text:** edit `_data/i18n/en.yml`, then translate the change into every other language. `node scripts/languages.js`
  lists what's missing, wrong or changed, `--todo de` prints what German needs as JSON, and `--add de words.json` puts it in. When
  all is right, `--translated` remembers the English they were made from. The unit tests fail until it's done.
- **Fields, layouts, graphs and rings** are named in English by the catalogue (`scripts/sync_app.py`). Their other names are under
  `names:` in each language's file. The watch's own labels (PACE, HR) stay as the watch shows them.
- **Words that go with a number** have the forms the language needs (`one`, `few`, `many`, `other`). `plural()` in `text.js` picks.
- **The app is in English**, so the help quotes its box as "Setup code" everywhere (`help.code_steps`). Change that when the app is translated.
- **A new language:** a row in `_data/languages.yml`, `node scripts/languages.js` for its pages, then as for a change. Look at it on a phone too.

## Building and checking

```sh
jekyll serve              # look at it
npm ci                    # once, for the tests
npx playwright install    # once: Chrome, Firefox and Safari's engine
npm test                  # build, then everything below but speed
npm run test:unit         # setup codes, layouts, runs, templates and the built pages: seconds
npm run test:browser      # the pages in real browsers; add setup, or -- --project=iphone, for a part
npm run test:speed        # Lighthouse on every page; fails under 95 out of 100
```

`playwright.config.js` says what runs where, never the same thing twice: Chrome all of it; Firefox and an iPhone what
people do on the pages; desktop Safari what engines lay out or guard differently (screens, trouble, spacing, the keyboard).
Add a browser or device only for a fault those can't show. A browser that isn't installed is left out with a warning. In
`tests/browser/`:

- `home`, `setup`, `help`: what people do on each page. `everything` presses every control there is.
- `languages`: finding, changing and keeping a language, and the pages in German, Japanese and Hebrew (right to left), which stand for the
  rest. That every language has every word is a unit test. Don't add a loop over every language.
- `agrees`: after random presses and every field and place, the page shows just what the watch would make of its code; setups, links
  and saved state from earlier versions still open. `tests/watch-reader.js` reads codes as the watch does: it must never import the site's code.
- `screens`: every page at 23 sizes from 320 to 3840 pixels, phones held sideways included.
- `access`: WCAG 2.2 AA, and the designer by keyboard alone. `trouble`: no storage, clipboard, fonts or scripts, and odd links.
- `speed`: Core Web Vitals and the time each tap takes on a slow phone (Chrome only).
- `spacing`: draws every layout, look and template and thousands of random setups on small to large watches, and fails if anything touches or a number is missing. `SETUPS=20000` tries more.

Any test there also fails on a script error, a missing file or a request to another site.

Among the unit tests, `compatibility` holds that every code ever given out still means what it did and the catalogue only grows
(`fixtures/` freezes release 1), `claims` that the pages' words, icons and numbers are true, and `app-sync` that the files copied
from the app are its own (only with the app checked out beside this repo, or `RUNNER_PRO` set to it).

## Publishing

Pushing or merging to `main` publishes nothing and runs nothing on GitHub. Run `npm test` here before pushing. To release what's
on `main`:

```sh
gh api -X POST repos/wwarby/runner-pro-site/actions/workflows/site.yml/dispatches -f ref=main
```

or Actions > Release > Run workflow on GitHub. `.github/workflows/site.yml` then builds the site, runs the tests on that build,
publishes it only if they all pass, and checks the live site. Settings > Pages > Source must stay "GitHub Actions": from a
branch, every push would go live untested.
