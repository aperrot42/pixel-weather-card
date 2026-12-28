# 0010. A pixel font embedded in the card, offered to the whole page

Date: 2026-12-28. Status: accepted. Adds to 0005 and 0009.

## Context

The companion theme (0009) can name a font but cannot carry one: a Home
Assistant theme is only a list of variables. A pixel font for the whole
dashboard therefore has to come from a JavaScript file. A third repository
just for a font would add an install step, and install steps cost users.

## Decision

- The card file embeds Jersey 15 (SIL Open Font Licence 1.1, no reserved
  name), cut down to Latin letters with accents, about 15 KB, as text
  inside the one file. Nothing is downloaded.
- Jersey 15 was chosen on a real dashboard. The first choice, Pixelify
  Sans, was dropped there: its 5 reads as an S and its C as a 0, so
  "15.6 °C" could be misread. Tiny5 (poor percent sign), VT323 (thin) and
  Press Start 2P (too wide) were also compared.
- Jersey 15 is drawn small in its box, so it is registered enlarged by 25%
  (`size-adjust`) to sit level with ordinary text.
- When the card file loads it registers the font with the page under the
  family name `Jersey 15`. The browser only decodes it if something asks
  for that family, so a dashboard that does not use it pays nothing.
- The theme gets a second entry, "Pixel Weather Pixel Font", that names the
  family for all text. The plain "Pixel Weather" entry keeps Home
  Assistant's font. Without the card the variant falls back to a normal
  font.
- The card's own `font` option can name it too (`font: Jersey 15`).
  `font: pixel` keeps meaning the card's own capitals (0005).

## Consequences

- The card now does one thing outside itself: it offers a font to the page.
  It changes nothing unless the font is asked for by name.
- The licence text ships as `FONT-LICENSE.txt`, and the font's copyright
  line sits next to the embedded data.
- 0005's "a custom family only works if the device already has it" still
  holds for every other font.
- Pixel fonts are tiring in dense screens such as the settings pages; that
  is why the font is a separate theme entry and never the default.
