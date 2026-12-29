# Pixel controls

Back to the [README](../README.md).

Small pixel-art controls that come with the card file and plug into Home Assistant's own cards. They take their colours from your theme.

| Dark | Light |
| --- | --- |
| ![Pixel controls, dark](controls.png) | ![Pixel controls, light](controls-light.png) |

## How to use one

Most controls come in three forms. Replace `toggle` by the control's name.

As a card (also in the visual "Add card" list):

```yaml
type: custom:pixel-toggle-card
entity: light.living_room
name: Living room        # optional
icon: mdi:sofa           # optional, replaces the entity's icon
```

A long name wraps on two lines before it is cut. A tap on the icon or the name opens the entity's dialog.

As a row of the entities card (YAML only):

```yaml
type: entities
entities:
  - entity: light.living_room
    type: custom:pixel-toggle-row
```

As a feature of the tile card (it uses the tile's entity; also in the tile's "Add feature" list):

```yaml
type: tile
entity: light.living_room
features:
  - type: custom:pixel-toggle-feature
```

## The controls

| Name | What it does | Works with | Forms | Extra options |
| --- | --- | --- | --- | --- |
| `toggle` | On/off switch | light, switch, fan, input_boolean, automation, humidifier, siren, group | card, row, feature | |
| `button` | Runs it | scene, script, automation, button, input_button | card, row, feature | `label` |
| `value` | The reading in pixel numerals | sensor, number, input_number, counter | card, row, feature | `size` (pixel size, default 2) |
| `gauge` | The reading as a bar of ten segments | sensor, number, input_number, counter | card, row, feature | `min`, `max` (default 0 and 100) |
| `slider` | Drag or tap to set | light (brightness), cover (position), fan (speed), media_player (volume), number, input_number | card, row, feature | |
| `choice` | One key per mode, preset or option | climate (modes or presets), select, input_select | card, row, feature | `of: presets` for a thermostat's presets (default: its modes); `options: [eco, comfort]` to pick and order the keys |
| `thermostat` | Temperature, target with plus and minus, modes, and presets when the thermostat has some | climate | card | `preset_modes: [eco, comfort, boost]` and `hvac_modes: [heat, off]` pick and order the keys; an empty list (`hvac_modes: []`) hides that row |
| `alarm` | Keypad, every arming mode the alarm offers (home, away, night, vacation, custom bypass), disarm | alarm_control_panel | card | `states` to show only some modes, for example `[arm_away, arm_night]` |
| `graph` | The last hours as a stepped pixel curve, filled only where a cycle such as heating was running | sensor, climate, binary_sensor, number, input_number, switch, light, input_boolean | card | `hours`, `style`, `color`, `attribute`, `extra`, `cycle`, `cycle_attribute`, `cycle_color` (see below) |

Examples:

```yaml
type: custom:pixel-thermostat-card
entity: climate.living_room
```

```yaml
type: custom:pixel-graph-card
entity: sensor.outdoor_temperature
hours: 48
```

```yaml
type: tile
entity: cover.living_room_window
features:
  - type: custom:pixel-slider-feature
```

```yaml
# Preset keys (eco, comfort, boost...) under a thermostat tile
type: tile
entity: climate.living_room
features:
  - type: custom:pixel-choice-feature
    of: presets
```

```yaml
type: custom:pixel-alarm-card
entity: alarm_control_panel.home
states:
  - arm_home
  - arm_night
```

## Graphs

![Graph styles and heating cycles](graphs.png)

```yaml
type: custom:pixel-graph-card
entity: sensor.outdoor_temperature
hours: 48            # default 24
style: line          # stripes (default), line or filled
color: '#7fb0d0'      # the curve; default: the theme's main colour
```

Point at the graph (or touch it) to read a column's value and time in the corner; tap it to open the entity's own history dialog. On every control, a tap on the icon or the name opens that dialog too.

A thermostat needs no options: its temperature is the curve, its setpoint a dashed line, and the curve is filled only during the periods when it was heating.

```yaml
type: custom:pixel-graph-card
entity: climate.living_room
```

Any on/off entity can be the cycle, for example a boiler switch under a temperature sensor:

```yaml
type: custom:pixel-graph-card
entity: sensor.living_room_temperature
cycle: switch.boiler
```

A numeric entity works as a cycle too: it counts as running while above zero, for example a valve's opening in percent.

![Room temperature, dashed setpoint, outdoor temperature, and the valve's open periods filled](graph-lines.png)

`extra` adds up to two thinner lines on the same scale: the first dashed, the second plain and dimmer. Each is an entity, or an attribute of the graph's own entity:

```yaml
type: custom:pixel-graph-card
entity: climate.living_room
extra:
  - attribute: temperature             # the setpoint (the default for a thermostat)
  - sensor.outdoor_temperature
cycle: sensor.living_room_valve        # filled while the valve is open
cycle_color: var(--info-color)
```

`extra: []` removes a thermostat's setpoint line. Colours take theme variables as well as fixed colours.

An on/off entity on its own draws as blocks; `style: filled` suits it. `attribute` and `cycle_attribute` pick an attribute instead of the state (a thermostat uses `current_temperature` and `hvac_action` by itself). With a cycle, `style: filled` makes the filled periods solid; the rest of the curve always stays a bare line. The filled periods take the theme's heating colour, or its cooling colour when a thermostat was cooling. `cycle_color: '#e07a5f'` sets one colour of your own for them.

## What is covered

| Home Assistant card | How it gets the pixel look |
| --- | --- |
| Tile | the theme, plus pixel controls as features |
| Entities | the theme, plus pixel controls as rows |
| Button | `pixel-button-card` |
| Light | `pixel-slider-card`, `pixel-toggle-card` |
| Thermostat | `pixel-thermostat-card` |
| Alarm panel | `pixel-alarm-card` |
| Sensor, gauge, statistic | `pixel-value-card`, `pixel-gauge-card` |
| History graph | `pixel-graph-card` (one curve, plus one on/off cycle) |
| Glance, entity, heading, markdown, to-do list, calendar, logbook, weather forecast, clock | the [theme](https://github.com/aperrot42/pixel-weather-theme) only: colours, square corners, pixel font |
| Stacks, grid, sections, conditional, entity filter | nothing needed, they have no look of their own |
| Humidifier, media control, map, pictures, cameras, statistics graph, energy dashboard | the theme only; no pixel version |
| Dialogs and settings pages | the theme only; their switches and sliders stay smooth |

## Known limits

- In a narrow tile, mode and preset keys shrink, then wrap on a second line. In a sections view a tile has a fixed number of rows: give it one more (`grid_options: { rows: 3 }`) when the keys wrap, or shorten the list with `options`.
- The graph's plot is 72 px high at least and takes any extra height its card is given, for example `grid_options: { rows: 6 }` in a sections view.

- Checked on Home Assistant 2026.2 in a desktop browser, with a mouse and with touch emulation: every control draws in dark and light, and a click or a tap does what it should, once, without opening the card underneath. Under a finger the keys, switches and sliders are at least 44 px high, and sliders and the graph leave vertical scrolling to the page. Not yet tried on a real phone, a wall tablet or an old WebView.
- The alarm keypad follows the alarm: no keypad when it has no code, none to arm when arming needs no code, a "Code refused" notice when the code is wrong, and Disarm stays available while it is arming or pending.
- The thermostat handles one target temperature; thermostats with a low and a high target show a dash.
- The graph needs Home Assistant's history (on by default) and refreshes every five minutes. It has no axis and at most three lines.
- Entities rows are not a documented part of Home Assistant; they work on 2026.2.
