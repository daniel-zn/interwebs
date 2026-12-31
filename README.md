# interwebs

Small web projects, served at **https://interwebs.danielzn.com**.

| Address | What's there |
| --- | --- |
| [`/`](https://interwebs.danielzn.com/) | The landing page: an art deco city of the future with a brass spider's web strung over it, a lamp hanging from the web for every place on the site, and an index of everything below |
| [`/arcade/`](https://interwebs.danielzn.com/arcade/) | The pixel-art "select an experience" screen: a title card per game |
| `/<folder>/` | Each project: `reentry-surf/` is served at [/reentry-surf](https://interwebs.danielzn.com/reentry-surf) |

Both pages are generated at build time from the top-level folders that have an
`index.html`. What a project says it is decides where it goes:

- `interwebs:kind` is `Game`: a card in the arcade, and a small lamp on the web.
- Any other kind (`Walk`, or whatever is next): a big lamp of its own on the web, and
  a place in the index under its kind. `KINDS`
  in `build.mjs` has each kind's heading; a new kind works without an entry.

Both work with the mouse, touch, arrow keys and Enter, or a gamepad (d-pad and A; B
leaves the arcade).

## Adding a project

1. Create a folder with an `index.html`. When the site is built, it's listed
   automatically: in the arcade if it's a `Game`, straight on the landing page if not.
2. Use relative asset paths (`style.css`, `src/main.js`), not root paths
   (`/style.css`), because each project lives under its own subdirectory. The
   build warns if it finds root paths.
3. Optional, for a nicer listing:

   | In the project's `index.html` | Used for |
   | --- | --- |
   | `<title>` | its name (also what the web spells out in wire) |
   | `<meta name="description" content="…">` | blurb (the landing page's index uses a game's first sentence) |
   | `<meta name="interwebs:kind" content="Game">` | where it's listed, and a small label (default "Experience") |
   | `<meta name="interwebs:accent" content="#f3c252">` | card highlight colour (falls back to `theme-color`, then a palette colour) |
   | `<meta name="interwebs:order" content="1">` | sort order (lower first; otherwise alphabetical by title) |
   | `cover.png` (or `.webp`, `.jpg`, `.svg`) next to `index.html` | its picture, 16:9: card art, and the view inside its lamp |

   Without a cover, it gets a generated pixel-art cover with the project's name.
   `npm run covers` captures `cover.png` for any project that lacks one. It grabs
   the project's own `<canvas>` at native pixel size, which suits pixel-art games,
   and falls back to a screenshot. Use `npm run covers -- --force` to recapture all.

**Sound on phones.** Phones only let WebAudio start inside a finished tap
(`pointerup`, `touchend`, `click`) or a key press, never on `pointerdown` or
`touchstart`. Headless Chromium doesn't enforce this, so it's easy to miss. The
games' `SoundEngine`s listen for those gestures on the whole page, resume the
context (also after iOS "interrupts" it), and ask iOS for the `playback` audio
session so the silent switch doesn't mute them. `npm run check` fakes the
phone rule and taps every project that creates an `AudioContext` to make sure
its sound starts.

**Gestures on phones.** iOS Safari ignores `user-scalable=no`, so each game
stops double-tap zoom with `touch-action: manipulation` on every element,
blocks pinch-zoom by cancelling `gesturestart`, and turns off text selection
and long-press callouts on the whole page (text fields excepted). Otherwise a
double tap on a button, or a gap between buttons, zooms the page, and a long
press highlights text, sometimes text that's only there for screen readers.
`npm run check` reads the computed styles of every element in every project
to make sure none of it creeps back.

**Edge to edge on iPhones.** Safari shows the page behind the status bar,
the Dynamic Island and its toolbars, outside the area a game's canvas fills.
Each game's `src/bleed.js` samples the colours along the canvas's top and
bottom edges a few times a second and paints them into soft layers behind
the game that reach well past the top and bottom of the screen (the body has
no background of its own, so they show wherever the canvas stops, including
behind Safari's toolbar, which sits inside the page), and sets the page
background to match. No page sets `theme-color`, so Safari's
bars stay see-through instead of solid. In the arcade the fixed layers
(the starfield) reach down behind the toolbar and none has a solid
background, so its own background runs behind the bars as you scroll. The landing
page's canvas also reaches down behind the toolbar, and its top edge fades to
exactly the page's colour, which darkens with it as you scroll. `npm run check`
makes sure both pages and every game with a canvas do this.

Dev-only files and folders at the top of a project are not published:
`node_modules`, `tests`, `test-results`, `scripts`, `tools`, `package.json`,
`package-lock.json`, `eslint.config.js`, `README.md` and `AGENTS.md`; nor are dotfiles,
anywhere. The list is in `build.mjs`.

`_archive/` holds things kept for reference but never published (for example
`_archive/site-concepts/`, eight website prototypes).

Folders starting with `_` or `.`, plus `scripts`, `dist` and `node_modules`,
are never treated as projects. `arcade` is taken: the build stops if a project uses it.

## Mounting another repo

A project can also live in its own repository and Cloudflare Worker and still be
served at `interwebs.danielzn.com/<folder>/`, listed or not. For example, `/yarr/` is the `yarr` Worker (Blackbeard's Wake)
and `/starship-cycle/` the `starship-cycle` Worker, both with cards in the arcade; `/infall/` is the `surprise-me`
Worker (Infall) and `/kalumkari/` the `kalumkari-site` Worker, both unlisted. The site's `worker.js`
forwards that folder's requests to the Worker through a service binding. Only
mounted paths run it (`assets.run_worker_first`); everything else is served as
plain static assets.

To mount another one:

1. In the other repo's `wrangler.jsonc`, set `"assets": { …, "base_path": "/<folder>/" }`
   and `"workers_dev": false` (it needs no public URL of its own), then deploy it.
   Its pages should use relative asset paths.
2. Here, add an entry to `_mounts/mounts.json`:
   `"<folder>": { "binding": "<BINDING>", "title": "…", "description": "…" }`
   (optional `kind`, `accent`, `order`, as for cards). Add a 16:9 cover as
   `_mounts/<folder>.jpg` (or `.png`, `.webp`, `.svg`). For an unlisted
   page, the entry is just `"<folder>": { "binding": "<BINDING>", "card": false }`.
   Moving a mount to a new folder just changes its folder (entry, cover, `run_worker_first` and the Worker's `base_path`); the old one isn't redirected.
3. In `wrangler.jsonc`, add `{ "binding": "<BINDING>", "service": "<worker name>" }`
   to `services`, and add `"/<folder>"` and `"/<folder>/*"` to `assets.run_worker_first`.

`npm run check` makes sure every mount has its binding, its `run_worker_first`
paths, a cover and a listing (or none, if it has `"card": false`), that `/<folder>` redirects to `/<folder>/` and that
its paths reach its Worker unchanged. To try both Workers together locally, run
`npx wrangler dev -c wrangler.jsonc -c ../<other repo>/wrangler.jsonc` (the other
repo checked out next to this one, without its `node_modules`, which wrangler
would otherwise watch as site files).

## How it works

- `build.mjs` copies each project into `dist/` and generates the landing page, the
  arcade, a 404 page, and placeholder covers.
- `_site/arcade/` is the arcade's style, script and picture.
- `_site/web/` is the landing page's, published at `/_web/`. No libraries:
  `city.js` builds the skyline and its air traffic, `rig.js` the web and its physics
  (waves on a network of threads), `letters.js` bends any title out of parallel wires,
  `paint.js` draws it all with WebGL2, `spider.js` walks, `strings.js` makes the sound,
  and `web.js` lays it out, moves the page's real links with the lamps, and handles
  input. Without WebGL2 the page is a still picture and a list; with reduced motion
  nothing moves by itself. The type is Federo (`fonts/LICENSE.txt`).
- `wrangler.jsonc` configures a Cloudflare Worker with static assets from `dist/`,
  bound to `interwebs.danielzn.com`. Its `worker.js` only runs for mounted
  projects (see "Mounting another repo").

## Local development and checks

Requires **Node.js 22.12+** (required by Wrangler 4).

```sh
npm ci
npx playwright-core install --only-shell chromium   # once, for check and covers
npm run build                  # build dist/
npm run check                  # build, then test the site in headless Chromium
npm run covers                 # capture missing cover.png files
npm run pictures               # recapture the landing page's and arcade's own pictures
npm run preview                # serve with wrangler at http://localhost:8787 (builds first)
npx wrangler deploy --dry-run  # verify Worker packaging without deploying
```

Use `npm ci` at the root so the locked `playwright-core` version (`1.63.0`) stays
in sync with its Chromium build. `check` and `covers` also accept
`CHROMIUM_PATH=/path/to/chromium` if Playwright's own browsers aren't installed.

Most projects are standalone packages with their own `package.json`: run
`cd <project> && npm install && npm run check` to run a project's own checks (or
`npm ci` in projects that include a `package-lock.json`, and `npm start` to serve
locally where provided). Projects with browser checks pin the same Playwright
version (`1.63.0`), so the Chromium install above covers them as well.
`crater-crane/` is plain static files with no `package.json`.

## Deploying

Cloudflare does not build this repository automatically from Git pushes; pushing
to `main` alone does not update the live site. Deploying to
`interwebs.danielzn.com` is owner-only and runs `npm run deploy`
(`npx wrangler deploy`) with Cloudflare credentials (`CLOUDFLARE_API_TOKEN` or a
logged-in `wrangler` session) for the account that owns the domain and mounted
Workers.
