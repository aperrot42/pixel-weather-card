# Pixel controls

Back to the [README](../README.md).

Small pixel-art controls that come with the card file and plug into Home Assistant's own cards. There is one so far: the toggle.

![Pixel toggles as a card, as rows and as a tile feature](controls.png)

## What is covered

Pixel controls:

| Control | For | Status |
| --- | --- | --- |
| Toggle | lights, switches, fans, helpers, automations | Done |
| Button | scenes, scripts, buttons, any action | Planned |
| Value | a sensor reading in pixel numerals | Planned |
| Slider | brightness, cover position, volume, fan speed, numbers | Planned |
| Choice | modes and presets (heat, cool, off), input selects | Planned |
| Alarm keypad | arming and disarming with a code | Planned |
| Graph | history of a sensor, drawn in pixel steps | Planned |

Home Assistant's own cards:

| Card | How it gets the pixel look | Status |
| --- | --- | --- |
| Tile | the theme, plus pixel controls as features | Toggle done, others follow the controls |
| Entities | the theme, plus pixel controls as rows (YAML) | Toggle done, others follow the controls |
| Button, light | replaced by the pixel button and slider cards | Planned |
| Thermostat, humidifier | a pixel thermostat card built from value, button and choice; the built-in round dial cannot be themed | Planned |
| Alarm panel | replaced by the pixel alarm keypad card | Planned |
| Sensor, gauge, statistic | replaced by the pixel value card | Planned |
| History graph, statistics graph | replaced by the pixel graph card | Planned |
| Glance, entity, heading, markdown, to-do list, calendar, logbook, weather forecast, clock | the theme only: colours, square corners, pixel font | Done by the theme |
| Stacks, grid, sections, conditional, entity filter | nothing needed, they have no look of their own | Done |
| Media control, map, pictures, cameras, energy dashboard | the theme only | Not planned |
| Dialogs and settings pages | the theme only; their switches and sliders stay smooth | Cannot be changed from a card |

## Pixel toggle

An on/off switch for a light, switch, fan, input boolean, automation, humidifier, siren or group. It takes its colours from your theme.

As a card:

```yaml
type: custom:pixel-toggle-card
entity: light.living_room
name: Living room        # optional
```

As a row of the entities card:

```yaml
type: entities
entities:
  - entity: light.living_room
    type: custom:pixel-toggle-row
  - sensor.outdoor_temperature
```

As a feature of the tile card (it uses the tile's entity):

```yaml
type: tile
entity: light.living_room
features:
  - type: custom:pixel-toggle-feature
```

The card and the tile feature also appear in the visual editor's pickers. The row is YAML only.

Checked on Home Assistant 2026.2 in a desktop browser: the three forms draw, a tap switches the entity, and the tap does not open the card underneath. Not yet tried on a phone or an old WebView.
