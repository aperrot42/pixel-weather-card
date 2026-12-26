# 0005. Fonts without external files

Date: 2026-12-26. Status: accepted.

## Context

The clock and the temperature are drawn in the card's own pixel numerals.
The weather word uses Home Assistant's font. People want to choose fonts,
and the card must not load any external file.

## Decision

- `font: default | pixel | <any CSS font-family>` for the weather word.
  - `default`: Home Assistant's font, as today.
  - `pixel`: the word is drawn in the card's own 5 x 7 pixel capitals,
    matching the clock. Accents are dropped. If the word has a character
    the card has no glyph for (non-Latin languages), it falls back to the
    default font for that word.
  - anything else is passed as a CSS `font-family` (for example
    `monospace`, or a font the dashboard already loads).
- `text_size: small | normal | large` scales the clock, the temperature and
  the word together. Default `normal`.
- The clock and temperature stay in pixel numerals in every case: they are
  the card's signature and need no font.

## Consequences

- No font is ever downloaded by the card. A custom family only works if the
  device or the dashboard already has it.
- The glyph table grows by the capital letters A to Z.
