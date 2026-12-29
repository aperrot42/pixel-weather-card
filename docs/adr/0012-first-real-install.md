# 0012. What the first real install asked for

Date: 2026-12-29. Status: accepted.

## Context

A real house (Home Assistant 2026.12, YAML dashboards, a 1280 x 800 wall
tablet used with a finger, phones) prepared its move to the card and the
theme and listed what stopped it. The list was handed to the maintainer as a note
(`REQUIREMENTS-first-real-install.md`); this record keeps what was decided.

## Decision

- `cards:` gets columns: `columns: [2, 1]` gives weights, each child names
  its column with `column: 2`. A child alone in its column, or marked
  `fill: true`, takes the column's height. In a panel view the columns fill
  the screen and each scrolls by itself, so the page never does. A child is
  laid out as in a masonry view: natural height, full column width; the card
  does not pretend to be a sections view.
- Alarm keypad follows the entity: modes from `supported_features` (or
  `states`), no keypad to arm when `code_arm_required` is false, none at all
  without `code_format`, a "code refused" notice when Home Assistant rejects
  the action or the state has not moved after four seconds.
- Thermostat and choice take lists to pick and order what they show
  (`preset_modes`, `hvac_modes`, `options`); an empty list hides the row.
- Every colour option accepts `var(--name)` and `var(--name, fallback)`.
- Graph: up to two extra series on the same scale (`extra:`), the first
  dashed and by default a thermostat's setpoint; a numeric cycle runs when
  above zero.
- Controls: `icon:`, names on two lines before an ellipsis, taller keys
  under a finger (`pointer: coarse`), sliders that leave vertical scrolling
  to the page, the graph at full width in a sections view.
- Weather card: `overlay_position`, `second_temperature_entity`, and a pet
  too big for the card is drawn one size smaller instead of being dropped.
- Theme: heating gets its own orange so `error-color` keeps meaning errors.

## Consequences

- One exception more to 0002: on a card too small for its pet, a smaller pet
  now shows where there was none.
- The graph stays one drawing made of columns; it is not a charting library
  and has no axis.
- Still not tried on the wall tablet itself. The touch rules were checked
  with touch emulation in a desktop browser only.
