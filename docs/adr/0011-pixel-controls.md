# 0011. Pixel controls that plug into Home Assistant's own cards

Date: 2026-12-28. Status: accepted.

## Context

The theme (0009) squares corners and sets colours, but toggles, sliders and
dials are drawn by Home Assistant's cards and stay smooth. Home Assistant
2026.2 has about 58 card types; rewriting them is not realistic. It does
let a custom element plug in at three levels: as a card, as a row of the
entities card, and as a feature of the tile card.

## Decision

- The unit is a pixel control, not a pixel card. One control is one drawing
  and one behaviour, offered in three wrappers:
  `pixel-<name>-card`, `pixel-<name>-row`, `pixel-<name>-feature`.
- Controls: toggle, button, value, gauge, slider, choice (a row of mode
  keys), and three cards assembled from them: thermostat, alarm keypad,
  graph. All share one base class and one stylesheet.
- Built-in cards are not rewritten. Where a built-in card has a shape no
  theme can change (the thermostat's round dial), a thin pixel card is
  offered instead, assembled from the controls. The coverage table in
  `docs/CONTROLS.md` says what is pixel and what is only themed.
- Controls live in the same file as the weather card (one install), in
  their own section, and share nothing with the weather scene.
- A control takes its colours from Home Assistant's theme variables, so it
  looks right with any theme and matches the companion theme by default.
- A control is a real `<button>` with a role and a label, takes the tap
  itself and stops it from reaching the card underneath.
- Tile features use the current API (`context`, `isSupported`) and also
  register the older `supported` form. Rows have no documented contract; a
  row is an element with `setConfig` and `hass`, checked on a real Home
  Assistant.

## Consequences

- The repository is no longer only a weather card. Its name stays; the
  README presents the controls as extras.
- A pixel control appears only where the user places it. Home Assistant's
  own dialogs and settings pages keep their smooth controls.
- Layout cards (stacks, grid, sections) need no pixel version.
