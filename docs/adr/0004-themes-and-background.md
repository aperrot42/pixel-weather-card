# 0004. Dark and light themes, following Home Assistant, custom background

Date: 2026-12-26. Status: accepted.

## Context

The scene is tuned for one dark ground. On a light dashboard the card is a
dark block. People also want their own background colour.

## Decision

- `theme: dark | light | auto`. Default `auto`, the owner's choice and the
  one exception to 0002. `auto` follows
  Home Assistant's dark mode (`hass.themes.darkMode`), and the browser's
  colour scheme when Home Assistant does not say.
- A theme is one table: ground, text colours, the pet's sand line, the
  sprite outline, and the weather tones for the three strengths. The scene
  code receives the tones and knows nothing about themes.
- The light theme has its own tones: large shapes a step darker than the
  warm paper ground, snow and rain in blue-grey so they show on a light
  ground, dark text with at least 4.5:1 over the largest shapes.
- `background_color` sets the ground. When it is a hex colour, the large
  shapes keep their distance from the ground (each tone is moved by the
  same amount as the ground), and the theme is picked from the colour's
  brightness so the text stays readable. Any other CSS value (for example
  `transparent`) is used as it is, with the tones of the chosen theme.
- `text_color` and `secondary_text_color` set the text colours.
- The existing CSS variables (`--pixel-weather-ground`,
  `--pixel-weather-text-color`, `--pixel-weather-secondary-text-color`) keep
  working for Home Assistant themes and card-mod. A card option wins over a
  variable.

## Consequences

- The light tones are new and not yet approved by eye by the owner on a
  real dashboard. They can be tuned without touching the dark ones.
- A ground set only through the CSS variable does not move the tones: the
  card cannot cheaply read it. `background_color` is the way to get that.
