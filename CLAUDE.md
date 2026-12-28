# Pixel Weather Card: instructions for the model maintaining this repo

## Purpose

A Home Assistant custom card, published through HACS (type "Dashboard"):
an animated pixel-art weather backdrop driven by a weather source (a
`weather.*` entity by default), with an optional pixel pet (dog or cat), an
optional small overlay (pixel clock, condition word, temperature) and
optional child cards drawn on top (`cards:`). Dark and light themes.

The decisions behind all this are in `docs/adr/`. Read them before changing
the shape of the card; record a new decision as a new ADR before coding it.

Short description, used everywhere (README, `window.customCards`, GitHub):
"Animated pixel-art weather backdrop for Home Assistant dashboards, with an
optional pixel dog."

## Non-goals

- Not a weather forecast card: no forecast list, no charts, no service calls.
  The only network request the card may make is the current weather from
  Open-Meteo, and only with `source: open-meteo` (ADR 0006).
- Not a dashboard framework: `cards:` only stacks ordinary cards vertically.
- Not a rewrite of Home Assistant's cards: pixel controls (ADR 0011) are
  small pieces (toggle, button, value, gauge, slider, choice, plus
  thermostat, alarm and graph cards) that plug into the built-in cards as a card,
  an entities row and a tile feature.
- No build step, no npm dependencies, no TypeScript, no Lit. One hand-written
  file.
- No external assets (fonts, images, CDNs). Everything is inline, including
  the one embedded font (Jersey 15, ADR 0010, licence in
  `FONT-LICENSE.txt`), which the card offers to the page for the companion
  theme's pixel-font entry.

## File map

- `dist/pixel-weather-card.js`: the whole card. Sections, in order: strings
  (en, fr), pixel glyphs and pictograms, pets (`PETS`: dog and cat sprites
  built from parts, palettes by colour role), themes (`TONES`,
  `TONES_LIGHT`, `THEMES`, `resolveLook`), the weather scene (`sceneHtml`),
  weather sources (`readEntity`, `readOpenMeteo`), capability tiers
  (`detectTier`), the card class, `STYLE` (all CSS), the embedded font, the editor (`ha-form`), pixel controls
  (`PixelControl` base, one class per control, `PIXEL_CONTROLS` lists them
  and `registerPixelControls` makes the card, row and feature tags),
  registration. `PWC_VERSION` at the top. Everything before the card class
  is data and pure functions; only the card class touches the DOM and
  `hass`.
- `dev/preview.html`: standalone preview with a mock `hass` and mock card
  helpers; URL parameters listed at its top; `?test=1` self-test.
- `dev/make-gifs.sh`: remakes `docs/gifs/*.gif` from the preview (Chrome and
  ffmpeg). Run it after any visible change.
- `docs/GALLERY.md`: one GIF per weather situation, pets, themes.
- `docs/adr/`: architecture decision records.
- `docs/*.png`: screenshots for the README and the guides, each well under 300 KB.
- `.github/workflows/validate.yml`: `node --check` and the HACS check.
- `hacs.json`: HACS metadata (`filename` must equal the file in `dist/`).
- `README.md`: the short front page (English): install, the one-line
  configuration, the five options most people change, links. Keep it short;
  the owner found the long version too complex.
- `docs/OPTIONS.md` (every option, examples, CSS variables, manual
  install), `docs/SOURCES.md` (weather sources), `docs/COMPATIBILITY.md`
  (tiers, known limits), `docs/DEVELOP.md`. Keep them in step with the code.
- The visual editor shows entity, pet, pet colours and theme; everything
  else sits in a folded "More options" group.
- `LICENSE`: MIT, copyright "uningenieur".

## Hard rules

- No build step. One file: `dist/pixel-weather-card.js`. The whole file
  stays wrapped in one IIFE: Home Assistant may load it as a classic script,
  and top-level `const` names would then clash with other cards (seen in
  testing: `KO` already declared).
- Conservative JavaScript: nothing newer than ES2020. Not allowed: top-level
  await, private `#fields`, `Array.prototype.at`, `structuredClone`,
  `String.prototype.replaceAll`, `Object.hasOwn`, logical assignment
  (`||=`, `&&=`, `??=`), numeric separators. Optional chaining and `??` are
  ES2020 and allowed, but the file currently avoids them; keep it that way
  unless there is a reason.
- Conservative CSS: always a fallback before a newer feature. Not allowed
  without a fallback or `@supports`: `dvh` (put the `vh` line first), `inset`
  (use top/left/right/bottom), `aspect-ratio`, container queries,
  `color-mix`, CSS nesting, `:has()`, `fit-content` sizing.
- Keep the old-WebView fallbacks: the `:host([panel])` vh-then-dvh heights
  and min-heights, and the JS pixel min-height in `_layout()` when the card
  gets a height of 0. They exist because a real Android 7 wall phone
  (Chrome 101 WebView) showed a card of height 0 in a panel view.
- Never let the backdrop take touches: `.stage`, `.wx`, `.doglayer`, `.ov`
  and `.fg` have `pointer-events: none`; only `.child` (child cards) and the
  fallback `.note` take them. Any new layer over the card gets
  `pointer-events: none` unless it is meant to be tapped.
- The approved default look must not change without the owner asking: the
  `normal` strength tones in `TONES`, the shapes and sizes in `sceneHtml`,
  the full-tier particle counts and durations, the dog's sprites and
  palette, the ground colour `#1b1814`. On 2026-12-26 the scene markup was
  checked identical (84 of 84 condition / night / strength cases, 640 x 360)
  to the private card it was extracted from. If a change is asked for, add
  it as an option or a non-default strength rather than altering `normal`.
- Test on an old WebView engine (Chrome 101 or similar) before a release
  when layout, CSS or JS syntax changed. If none is available, say so in the
  report; do not claim it works there.
- No personal data anywhere: no names, emails, hostnames, IP addresses,
  real entity ids from someone's house. Use `weather.home`, `sun.sun`,
  `sensor.outdoor_temperature` in examples.
- Code style: clear names before comments; a comment says why, never what.
  One job per function, one concern per section.
- Every new option defaults to the 0.1.0 look and behaviour (ADR 0002),
  except `theme`, which defaults to `auto` by the owner's choice: 0.1.0's
  look on a dark Home Assistant, the light theme on a light one. To
  prove it, dump `sceneHtml` for every kind, day and night, strength, tier,
  640 x 360 and 360 x 640, plus the default dog frames, from the last
  release and from the working file (append an export line before the
  closing `})();` and `eval` the file in Node with stub globals) and compare
  the strings. For 0.2.0: 416 of 416 identical to 0.1.0.
- The dark `TONES` and the dog are approved. The light tones
  (`TONES_LIGHT`), the cat and the extra palettes are new in 0.2.0 and not
  yet approved by eye on a real dashboard: they may be tuned.
- Writing: plain English, no em-dashes.
- Git: no Co-Authored-By lines. Commit only when asked. Nothing is pushed,
  tagged, released or published (GitHub, HACS, forums) without an explicit
  yes from the owner for that action.

## Capability tiers (keep README and code in step)

- `full`: everything animates.
- `reduced`: half the particles, 1.5x slower, no flash, pulse or twinkle,
  no dog walk. Auto when `hardwareConcurrency <= 2`, `deviceMemory <= 1`,
  or the median frame time over the first 2.5 s of a visible card exceeds
  45 ms (`_measure`, shared by all cards on the page through
  `MEASURED_SLOW`).
- `static`: no `anim` class, every shape at its still position. Auto when
  CSS animations are missing or `prefers-reduced-motion: reduce`.
- `performance: high | low | static` overrides; `auto` is the default.
- All tiers pause on `visibilitychange` (hidden page) and when an
  `IntersectionObserver` reports the card off screen (`.paused`).

## Running the preview and the self-test

```sh
node --check dist/pixel-weather-card.js
python3 -m http.server 8765 --bind 127.0.0.1 &   # from the repo root; note the pid
# open http://127.0.0.1:8765/dev/preview.html?cond=snowy&dog=walk
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --window-size=640,360 --virtual-time-budget=6000 --dump-dom "http://127.0.0.1:8765/dev/preview.html?test=1" | grep -E "PASS|FAIL|viewport"
kill <pid>   # stop only the server you started
```

Run the self-test at least with: `test=1` (panel), `test=1&perf=static`,
`test=1&perf=low&cond=fog`, `test=1&view=masonry&lang=fr`,
`test=1&size=360x640` (in a 500 px wide window), `test=1&cond=missing&dog=0`,
`test=1&pet=cat&theme=light&font=pixel&cond=snowy`,
`test=1&entity=auto&petsize=large&bg=dfe8f0`. Every line must be PASS.

Headless Chrome traps: it will not lay out narrower than 500 px (for
portrait use `size=360x640` inside a 500 x 640 window and crop the
screenshot); with `--dump-dom` the viewport is about 87 px shorter than
`--window-size`, while `--screenshot` uses the full size. Read the
`viewport` line of the self-test, never assume.

## Testing on a real Home Assistant

The preview only has mocks. Before a release that touches the editor, child
cards, the font or the pixel controls, run a throwaway Home Assistant:

- `uv venv --python 3.13 venv` then `uv pip install homeassistant numpy pip
  pymicro-vad pyspeex-noise` (the last four are needed by the `demo`
  integration and are not pulled in by themselves).
- `configuration.yaml`: `demo:`, `recorder:`, `history:` (the graph needs
  it), an `http:` port other than 8123, `frontend: themes:`, and the card
  under `lovelace: resources:` in YAML mode. Do not load the card with
  `extra_module_url`: it sometimes failed to register on a first load.
- Create the first user through `/api/onboarding/users`, then drive headless
  Chrome through its debugging port: put the login tokens in `localStorage`
  (`hassTokens`), emulate `prefers-color-scheme`, click with real mouse
  events and read `hass.states` back. `--virtual-time-budget` hangs on the
  Home Assistant page.
- Fake a history by posting states to `/api/states/<entity>` every few
  seconds and giving the graph a tiny `hours` value.

## Judging visual changes

Look at screenshots at real sizes: 640 x 360 (a landscape phone), 360 x 640
(portrait), 1280 x 800 (a tablet), and a 400 x 240 card (`size=400x240`), for
at least sunny, snowy, rainy, fog and clear-night, in the full and static
tiers, in the dark and the light theme, with the dog and the cat. Open the
images and look at them yourself.

Images are not enough. Also check real taps: run the self-test, and with
`cards=1` tap a child card in a real browser. Judging images alone once
shipped a dashboard card on which nothing could be tapped (an empty
full-size overlay was catching every touch). A card that looks right and
cannot be tapped is broken.

## Release checklist (HACS)

1. Bump `PWC_VERSION` in `dist/pixel-weather-card.js` (semantic versioning).
2. Update the README (options, tiers, limits, the `?v=` in the manual
   install) if anything changed.
3. `node --check`, the self-test runs above, screenshots looked at.
4. Check `hacs.json`: `name`, `filename` equal to `pixel-weather-card.js`
   (the repository name plus `.js`; HACS looks for it in `dist/` or the
   root), `render_readme: true`.
5. Commit when asked. Then, only with an explicit yes: push, tag `vX.Y.Z`
   and publish a GitHub **release** for that tag (HACS offers releases, a
   bare tag is not enough), with short release notes.
6. The repository is `aperrot42/pixel-weather-card`; the README and
   `documentationURL` point there.
