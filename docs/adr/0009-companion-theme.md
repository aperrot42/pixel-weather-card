# 0009. A companion theme, in its own repository

Status: Accepted (2026-12-27)

## Context

People asked whether the card can give the whole dashboard its look
(thermostats, lights and so on). A card cannot: it only draws itself and the
cards listed in `cards:`. Home Assistant's own way to restyle every card is
a theme, a list of CSS variables. Projects that publish a complete look ship
a theme next to their cards, with fonts and card-mod styling as extras.

## Decision

- The look is a package of separate, optional pieces: this card, and a
  companion theme `pixel-weather-theme` (`aperrot42/pixel-weather-theme`).
  HACS lists cards and themes as different kinds of repository, so they
  cannot share one.
- The theme uses only Home Assistant's own theme variables: the card's dark
  and light grounds and text colours, square corners, flat borders, and
  slightly see-through cards so the weather shows behind cards placed in
  `cards:`. It needs nothing else installed.
- A pixel font and card-mod styling stay optional extras, documented in the
  theme's repository, never required.
- The card does not depend on the theme and keeps its own colours when the
  theme is absent.

## Consequences

- The card's two grounds and text colours now live in two places (`THEMES`
  in the card, the theme's YAML). A change to one must be copied to the
  other.
- Pixel versions of other cards (a thermostat first) would be new cards,
  each decided in its own record.
