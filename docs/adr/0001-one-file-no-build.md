# 0001. One hand-written file, no build step, concerns separated by sections

Date: 2026-12-26. Status: accepted.

## Context

The card must load in any Home Assistant frontend, including old Android
WebViews (Chrome 101), as a module or as a classic script. People who install
it should be able to read it and change it without a toolchain. The card is
growing (pets, themes, weather sources), so the single file needs a clear
inner structure to stay readable.

## Decision

- The card stays one file, `dist/pixel-weather-card.js`, wrapped in one IIFE.
  No npm, no bundler, no TypeScript, no framework.
- Concerns are separated by sections inside the file, each with one job and
  no knowledge of the card class:
  1. strings (languages)
  2. pixel text (glyphs)
  3. pets (sprites, palettes)
  4. themes (colours, tones)
  5. weather scene (shapes and animation markup)
  6. weather sources (where the condition comes from)
  7. capability tiers
  8. the card (layout, reading state, drawing)
  9. style (CSS)
  10. the editor
  11. registration
- Sections 1 to 7 are plain data and pure functions: values in, markup or
  values out. Only the card class touches the DOM and Home Assistant.
- Code style: clear names over comments. A comment says why, never what.
  Short functions. No syntax newer than ES2020.

## Consequences

- The file is long (about 1,900 lines). Sections and names carry the
  structure that folders would carry in a built project.
- Pure sections can be checked from Node without a browser (used to prove
  that the default look did not change, see 0002).
