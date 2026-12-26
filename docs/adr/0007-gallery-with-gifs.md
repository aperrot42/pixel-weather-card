# 0007. A gallery page with GIFs made from the preview

Date: 2026-12-26. Status: accepted.

## Context

The card's point is movement, and the README shows still pictures. People
decide in seconds, on the repository page or in HACS, whether a card is
worth installing.

## Decision

- A dedicated page, `docs/GALLERY.md`, shows one animated GIF per weather
  situation (day and night where they differ), plus the pets and the light
  theme. The main README shows two or three of them and links to the page.
- GIFs are made by a script, `dev/make-gifs.sh`, from `dev/preview.html` in
  headless Chrome: one screenshot per frame using the preview's `t=`
  parameter (which shifts the animations in time), joined with ffmpeg. No
  screen recording by hand, so the gallery can be remade after any change.
- Size: 640 x 360 (the design grid at scale 1, so every pixel is exact;
  headless Chrome cannot lay out narrower than 500 px anyway), 8 frames per
  second, 4 seconds, a 48-colour palette. Target well under 500 KB per GIF.
- The script and ffmpeg are tools for the maintainer only. The card still
  has no build step and no dependency.

## Consequences

- The repository carries a few megabytes of GIFs in `docs/gifs/`. HACS
  only downloads `dist/`, so installs are not affected.
- The GIFs show the weather loop and the pet's small movements (wag, tail
  flick, breathing). Its walk across the card is driven by a timer and is
  not shown.
- The preview gets a `now=HH:MM` parameter that freezes the clock, so all
  frames of a GIF show the same time.
