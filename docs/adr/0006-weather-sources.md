# 0006. Weather sources: any entity, a free default, optional Open-Meteo

Date: 2026-12-26. Status: accepted, one open point for the owner.

## Context

Version 0.1.0 needs a `weather.*` entity and refuses anything else. People
use many weather integrations, some of which give sensors instead of a
weather entity, and newcomers should get a working card without setting
anything up.

## Decision

A weather source is one small function: it gives the card a condition (one
of Home Assistant's condition words) and, when it has one, a temperature.
The card draws whatever the source says and does not care where it came
from. Three sources:

1. **A Home Assistant entity** (`entity:`), the default.
   - Any `weather.*` entity from any integration (Met.no, Open-Meteo,
     OpenWeatherMap, Météo-France, AccuWeather, Pirate Weather...). The
     README gives an example for each.
   - Also a `sensor.*`, `input_select.*` or `input_text.*` whose state is a
     condition word, for integrations that expose sensors and for testing.
   - `condition_map:` translates states that are not Home Assistant
     condition words (for example `Rain: rainy`).
2. **Automatic** (no `entity:` given): the card picks a weather entity
   itself, `weather.home` or `weather.forecast_home` first, then the first
   `weather.*` it finds. A fresh Home Assistant sets up Met.no for the home
   location during onboarding, so this is the free default that uses Home
   Assistant's location, with no key and no request made by the card.
3. **Open-Meteo, built in** (`source: open-meteo`): the card itself asks
   `api.open-meteo.com` for the current weather at Home Assistant's
   latitude and longitude, every 15 minutes, and maps the WMO weather code
   to a condition. Free, no key, no integration to install. Day and night
   and the temperature come from the same answer.

Open-Meteo is opt-in, never automatic: it sends the home's coordinates from
each browser that shows the card to a third party, and that must be a
choice. Coordinates are rounded to two decimals (about 1 km). With no
entity and no weather entity in Home Assistant, the card shows a short hint
naming both ways out.

## Open point

Should the card fall back to Open-Meteo by itself when Home Assistant has
no weather entity at all? It would make the card work everywhere with zero
setup, at the price of a silent request carrying the home's location. This
record says no. The owner can overrule it; the change is one line.

## Consequences

- `entity` is no longer required. Old configurations are unchanged.
- The non-goal "no forecast, no service calls" stands: the built-in source
  reads the current weather only.
- The card makes a network request only with `source: open-meteo`. If the
  request fails, the last answer is kept; with no answer yet, the card
  shows the ground and "Unavailable".
- A dashboard served under a strict content security policy may block the
  request. That is a known limit.
