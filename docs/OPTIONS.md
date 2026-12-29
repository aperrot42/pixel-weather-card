# All options

Back to the [README](../README.md).

The card has a visual editor for everything below except `cards`, `pet_colors`, `condition_map`, `text_color` and `secondary_text_color`, which stay in YAML.

## Weather

| Option | Default | What it does |
| --- | --- | --- |
| `source` | `entity` | `entity`: read a Home Assistant entity. `open-meteo`: the card asks Open-Meteo itself (see [Weather sources](SOURCES.md)). |
| `entity` | found automatically | The entity that drives the sky. Usually a `weather.*` entity; a sensor or helper whose state is a condition word also works. |
| `condition_map` | none | Translates states that are not Home Assistant condition words, for example `Rain: rainy`. |
| `temperature_entity` | none | A temperature sensor to show instead of the source's temperature. |
| `second_temperature_entity` | none | A second temperature shown smaller next to the first, for example indoors next to outdoors. |
| `sun_entity` | `sun.sun` | Day or night. Without it (or if it is unavailable), night is worked out from the source, from your home's latitude and longitude, or from the clock. |
| `weather_strength` | `normal` | `subtle`: only faint large shapes, dim particles. `normal`: the default look. `strong`: brighter, larger clouds and fog, a lit moon. |

## Pet

| Option | Default | What it does |
| --- | --- | --- |
| `pet` | `dog` | `dog`, `cat` or `none`. (`dog: false`, from version 0.1, still hides the pet.) |
| `pet_size` | `normal` | `small`, `normal` or `large`. A pet too big for the card is drawn one size smaller; if even the small one does not fit (a card under about 50 px high), there is none. |
| `pet_color` | `default` | A ready coat. Dog: `default` (white and fawn), `black_white`, `golden`, `chocolate`, `grey`. Cat: `default` (ginger), `grey`, `black`, `tuxedo`, `white`. |
| `pet_colors` | none | Your own colours, on top of the preset. Any of `coat`, `shade`, `patch`, `patch_shade`, `muzzle`, `eye`. See the example below. |

## Look

| Option | Default | What it does |
| --- | --- | --- |
| `theme` | `auto` | `auto` follows Home Assistant's dark mode; `dark` or `light` fixes it. |
| `background_color` | the theme's ground | The ground colour. With a hex colour (`'#102030'`) the clouds, fog, sun and moon keep their distance from it, and light or dark text is chosen to stay readable. Other CSS values (`transparent`) are used as they are. |
| `text_color` | the theme's | Colour of the clock and the temperature. |
| `secondary_text_color` | the theme's | Colour of the weather word and AM/PM. |
| `font` | `default` | Font of the weather word. `default`: Home Assistant's font. `pixel`: pixel capitals matching the clock. `Jersey 15`: the pixel font that comes with the card. Or any CSS font family your device has, for example `monospace`. |
| `text_size` | `normal` | `small`, `normal` or `large`, for the clock, the temperature and the word together. |
| `show_clock` | `true` | Pixel clock in the top left corner. |
| `show_condition` | `true` | The weather in words ("Partly cloudy"), in your Home Assistant language. |
| `show_temperature` | `true` | The temperature in pixel numerals. |
| `overlay_position` | `top-left` | Where the clock, temperature and word sit: `top-left`, `top-right`, `bottom-left` or `bottom-right`. The bottom positions sit over the sand line and can cover the pet; they are meant for a card without `cards:`. |

In YAML, put colours in quotes: an unquoted `#102030` is read as a comment. Every colour option also takes a theme variable, `var(--info-color)` or `var(--info-color, #7fb0d0)`, so it can follow light and dark mode.

## Layout and behaviour

| Option | Default | What it does |
| --- | --- | --- |
| `height` | `240px` | Height of the card in a masonry view. A number, `240px`, any CSS length, or `full` to fill the screen. Ignored in a panel view, where the card always fills the screen. With `cards:` the card grows to fit them; `height` is then the minimum. |
| `performance` | `auto` | `auto` picks a tier for the device (see below). `high`, `low` and `static` force full animation, reduced animation or a still picture. |
| `cards` | none | A list of ordinary card configurations drawn on top of the weather. Experimental, see below. |
| `columns` | none | With `cards:`, lays the child cards out in columns of these relative widths, for example `[2, 1]` for two thirds and one third. See below. |
| `pet_state` | none | For testing: force `sit`, `walk`, `lie` or `sleep`. (`dog_state` still works.) |
| `time_offset` | `0` | For testing: shift the animations by this many seconds. |

Languages: English and French. Weather words come from Home Assistant's own translations when it has them, so they follow your language in any case.

## More examples

### Your own dog

```yaml
type: custom:pixel-weather-card
pet: dog
pet_size: large
pet_colors:
  coat: '#f6f1e5'
  patch: '#3d3732'
  patch_shade: '#262220'
  muzzle: '#3d3732'
```

`coat` and `shade` are the main coat and its darker edge (the cat's stripes). `patch` and `patch_shade` are the second colour (the dog's ears and saddle, the cat's chest and paws). `muzzle` is the dog's muzzle or the cat's nose, `eye` the eyes and the dog's nose.

### Full screen on a wall tablet (panel view)

```yaml
views:
  - title: Weather
    path: weather
    type: panel
    cards:
      - type: custom:pixel-weather-card
        entity: weather.home
        temperature_entity: sensor.outdoor_temperature
```

### A living background behind your own cards

```yaml
views:
  - title: Home
    type: panel
    cards:
      - type: custom:pixel-weather-card
        entity: weather.home
        show_condition: false
        cards:
          - type: entities
            title: Living room
            entities:
              - light.living_room
              - climate.living_room
          - type: button
            entity: light.porch
```

![Your cards on top](cards.png)

The scene and the pet never take a tap: only the child cards do. Child cards keep their own background. To let the weather show through, give them a translucent background with your theme or card-mod, for example `ha-card-background: rgba(27, 24, 20, 0.8)`.

### A board in columns over the weather

![A board in two columns over the night sky](board.png)

```yaml
type: custom:pixel-weather-card
columns: [2, 1]          # two thirds, one third
cards:
  - type: entities       # alone in column 1: it takes the column's height
    column: 1
    entities:
      - light.living_room
  - type: tile
    column: 2
    entity: light.porch
  - type: tile
    column: 2
    entity: climate.living_room
```

Each child names its column with `column:` (1 by default). A child alone in its column, or marked `fill: true`, is at least as tall as the column (`fill: false` keeps a lone child at its natural height) and scrolls inside its own box when its content is taller. In a panel view the columns fill the screen and each scrolls by itself, so the page never scrolls. A child is laid out as in a masonry view: its natural height, the full width of its column (a tile is one row high). `column` and `fill` are removed before the child card sees its configuration.

### In a sections view

The card works in sections views. Without `cards:` it asks for a fixed number of rows based on `height`; resize it in the grid like any card. With `cards:` its height follows the child cards.

## Themes and CSS variables

By default (`theme: auto`) the card follows Home Assistant's dark mode: a dark warm ground (`#1b1814`) in dark mode, a warm paper ground (`#ece4d2`) with dark text otherwise. `theme: dark` or `theme: light` keeps one of the two whatever Home Assistant says. Coming from 0.1.0 on a light Home Assistant theme, add `theme: dark` to keep the old look. In both themes the weather tones are tuned against the ground, and the text stays readable over the large shapes (at least 4.5:1). On the light ground the pet gets a thin outline so a white coat still shows.

The card follows your Home Assistant theme for the card corners, border, shadow and font. Besides the options above, a Home Assistant theme or card-mod can set these variables (a card option wins over a variable):

| Variable | Default (dark, light) | Used for |
| --- | --- | --- |
| `--pixel-weather-text-color` | `#f4ead6`, `#2b2620` | Clock and temperature |
| `--pixel-weather-secondary-text-color` | `#b9ab93`, `#6b6152` | Weather word, AM/PM |
| `--pixel-weather-ground` | `#1b1814`, `#ece4d2` | Ground colour. Set this way, the weather tones do not follow; use `background_color` for that. |

Theme variables read from Home Assistant: `--ha-card-border-radius`, `--ha-card-border-width`, `--ha-card-border-color`, `--divider-color`, `--ha-card-box-shadow`, `--ha-font-family-body`, `--header-height`.

## Installing by hand

1. Copy `dist/pixel-weather-card.js` into your Home Assistant `config/www/` folder.
2. Settings, Dashboards, menu (three dots), **Resources**, **Add resource**:
   - URL: `/local/pixel-weather-card.js?v=0.6.1`
   - Type: **JavaScript module**
3. Reload the browser. After each update, change the `?v=` number so browsers fetch the new file.

YAML mode instead:

```yaml
lovelace:
  resources:
    - url: /local/pixel-weather-card.js?v=0.6.1
      type: module
```
