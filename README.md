# Pixel Weather Card

Animated pixel-art weather backdrop for Home Assistant dashboards, with an optional pixel dog.

![Snow, with the dog sitting](docs/gifs/snowy.gif)

The card reads the weather and paints the sky to match: pixel clouds drifting at two depths, stair-step rain, square snowflakes, dithered fog banks, wind gusts, a corner sun with pulsing rays, stars and a moon at night, a dim flash for thunderstorms. A pixel dog (or a cat) lives on a sand line at the bottom: it sits and wags, walks across now and then, lies down, and sleeps at night. It never gets in the way of a tap.

Use it in three ways:

- **On its own**, as a small living weather card with a pixel clock and the temperature.
- **Full screen** in a panel view, for a wall tablet or an old phone.
- **As a background** behind your own cards: put ordinary Home Assistant cards in `cards:` and they are drawn on top of the weather.

| A cat in the snow | Light theme | Your own colours |
| --- | --- | --- |
| ![Cat in the snow](docs/gifs/cat-snowy.gif) | ![Light theme, sunny](docs/gifs/light-sunny.gif) | ![Navy ground, pixel font](docs/gifs/custom-navy.gif) |

**[See every weather situation in the gallery.](docs/GALLERY.md)**

Everything is drawn in one JavaScript file: no build step, no external font, image or library.

## Install

### Through HACS (custom repository)

1. In HACS, open the menu (three dots, top right) and choose **Custom repositories**.
2. Repository: `https://github.com/aperrot42/pixel-weather-card`, type: **Dashboard** (called "Lovelace" or "Plugin" in older HACS versions).
3. Find **Pixel Weather Card** in HACS, download it, and reload the browser.

HACS adds the dashboard resource for you.

### By hand

1. Copy `dist/pixel-weather-card.js` into your Home Assistant `config/www/` folder.
2. Settings, Dashboards, menu (three dots), **Resources**, **Add resource**:
   - URL: `/local/pixel-weather-card.js?v=0.2.0`
   - Type: **JavaScript module**
3. Reload the browser. After each update, change the `?v=` number so browsers fetch the new file.

YAML mode instead:

```yaml
lovelace:
  resources:
    - url: /local/pixel-weather-card.js?v=0.2.0
      type: module
```

## Quick start

```yaml
type: custom:pixel-weather-card
```

That is a complete configuration. With no `entity`, the card finds a weather entity by itself (`weather.home` or `weather.forecast_home` first, then any `weather.*`). A fresh Home Assistant has one from the Met.no integration, which is free and uses your home's location.

## Options

The card has a visual editor for everything below except `cards`, `pet_colors`, `condition_map`, `text_color` and `secondary_text_color`, which stay in YAML.

### Weather

| Option | Default | What it does |
| --- | --- | --- |
| `source` | `entity` | `entity`: read a Home Assistant entity. `open-meteo`: the card asks Open-Meteo itself (see [Weather sources](#weather-sources)). |
| `entity` | found automatically | The entity that drives the sky. Usually a `weather.*` entity; a sensor or helper whose state is a condition word also works. |
| `condition_map` | none | Translates states that are not Home Assistant condition words, for example `Rain: rainy`. |
| `temperature_entity` | none | A temperature sensor to show instead of the source's temperature. |
| `sun_entity` | `sun.sun` | Day or night. Without it (or if it is unavailable), night is worked out from the source, from your home's latitude and longitude, or from the clock. |
| `weather_strength` | `normal` | `subtle`: only faint large shapes, dim particles. `normal`: the default look. `strong`: brighter, larger clouds and fog, a lit moon. |

### Pet

| Option | Default | What it does |
| --- | --- | --- |
| `pet` | `dog` | `dog`, `cat` or `none`. (`dog: false`, from version 0.1, still hides the pet.) |
| `pet_size` | `normal` | `small`, `normal` or `large`. A pet too big for the card is not drawn. |
| `pet_color` | `default` | A ready coat. Dog: `default` (white and fawn), `black_white`, `golden`, `chocolate`, `grey`. Cat: `default` (ginger), `grey`, `black`, `tuxedo`, `white`. |
| `pet_colors` | none | Your own colours, on top of the preset. Any of `coat`, `shade`, `patch`, `patch_shade`, `muzzle`, `eye`. See the example below. |

### Look

| Option | Default | What it does |
| --- | --- | --- |
| `theme` | `auto` | `auto` follows Home Assistant's dark mode; `dark` or `light` fixes it. |
| `background_color` | the theme's ground | The ground colour. With a hex colour (`'#102030'`) the clouds, fog, sun and moon keep their distance from it, and light or dark text is chosen to stay readable. Other CSS values (`transparent`) are used as they are. |
| `text_color` | the theme's | Colour of the clock and the temperature. |
| `secondary_text_color` | the theme's | Colour of the weather word and AM/PM. |
| `font` | `default` | Font of the weather word. `default`: Home Assistant's font. `pixel`: pixel capitals matching the clock. Or any CSS font family your device has, for example `monospace`. |
| `text_size` | `normal` | `small`, `normal` or `large`, for the clock, the temperature and the word together. |
| `show_clock` | `true` | Pixel clock in the top left corner. |
| `show_condition` | `true` | The weather in words ("Partly cloudy"), in your Home Assistant language. |
| `show_temperature` | `true` | The temperature in pixel numerals. |

In YAML, put colours in quotes: an unquoted `#102030` is read as a comment.

### Layout and behaviour

| Option | Default | What it does |
| --- | --- | --- |
| `height` | `240px` | Height of the card in a masonry view. A number, `240px`, any CSS length, or `full` to fill the screen. Ignored in a panel view, where the card always fills the screen. With `cards:` the card grows to fit them; `height` is then the minimum. |
| `performance` | `auto` | `auto` picks a tier for the device (see below). `high`, `low` and `static` force full animation, reduced animation or a still picture. |
| `cards` | none | A list of ordinary card configurations drawn on top of the weather. Experimental, see below. |
| `pet_state` | none | For testing: force `sit`, `walk`, `lie` or `sleep`. (`dog_state` still works.) |
| `time_offset` | `0` | For testing: shift the animations by this many seconds. |

Languages: English and French. Weather words come from Home Assistant's own translations when it has them, so they follow your language in any case.

## Weather sources

The card draws whatever its source says. Pick the one that suits you.

### Automatic (the default)

```yaml
type: custom:pixel-weather-card
```

The card uses `weather.home` or `weather.forecast_home` if you have one, else the first `weather.*` entity it finds. Home Assistant sets up the free Met.no forecast for your home's location when it is first installed, so this works out of the box in most homes. If you removed it: Settings, Devices and services, Add integration, **Meteorologisk institutt (Met.no)**.

### Any weather integration

Name the entity your integration created. The entity ids below are examples; look yours up under Settings, Devices and services.

```yaml
# Met.no (free, no key, built into Home Assistant)
type: custom:pixel-weather-card
entity: weather.forecast_home
```

```yaml
# Open-Meteo integration (free, no key, built into Home Assistant)
type: custom:pixel-weather-card
entity: weather.home
```

```yaml
# OpenWeatherMap (free key)
type: custom:pixel-weather-card
entity: weather.openweathermap
```

```yaml
# Météo-France (free, no key; the entity is named after your town)
type: custom:pixel-weather-card
entity: weather.paris
```

```yaml
# AccuWeather, Pirate Weather, Tomorrow.io, a weather station template...
type: custom:pixel-weather-card
entity: weather.my_station
temperature_entity: sensor.outdoor_temperature   # your own thermometer
```

### A sensor instead of a weather entity

Some integrations and weather stations give a sensor whose state is the condition. If its states are Home Assistant's condition words (`sunny`, `rainy`, `snowy`...), name it as the entity. If they are other words, translate them:

```yaml
type: custom:pixel-weather-card
entity: sensor.station_sky
temperature_entity: sensor.outdoor_temperature
condition_map:
  Clear: sunny
  Clouds: cloudy
  Rain: rainy
  Drizzle: rainy
  Snow: snowy
  Thunderstorm: lightning-rainy
  Mist: fog
```

The conditions the card can draw: `clear-night`, `cloudy`, `exceptional`, `fog`, `hail`, `lightning`, `lightning-rainy`, `partlycloudy`, `pouring`, `rainy`, `snowy`, `snowy-rainy`, `sunny`, `windy`, `windy-variant`.

An `input_select` helper with those words as options makes a handy test source: change the option and watch the sky.

### Open-Meteo, built into the card

```yaml
type: custom:pixel-weather-card
source: open-meteo
```

No entity and no integration: the card itself asks [Open-Meteo](https://open-meteo.com) for the current weather at your Home Assistant location every 15 minutes. It is free and needs no key. Know what it does before you choose it: each browser showing the card sends your home's latitude and longitude, rounded to two decimals (about 1 km), to `api.open-meteo.com`. The card never does this unless you set `source: open-meteo`.

## Examples

### Small weather card

```yaml
type: custom:pixel-weather-card
entity: weather.home
```

### A grey cat on a card that is always light

```yaml
type: custom:pixel-weather-card
pet: cat
pet_color: grey
theme: light
```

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

### Your own colours and a pixel font

```yaml
type: custom:pixel-weather-card
background_color: '#102030'
font: pixel
text_size: large
```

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

![Your cards on top](docs/cards.png)

The scene and the pet never take a tap: only the child cards do. Child cards keep their own background. To let the weather show through, give them a translucent background with your theme or card-mod, for example `ha-card-background: rgba(27, 24, 20, 0.8)`.

### In a sections view

The card works in sections views. Without `cards:` it asks for a fixed number of rows based on `height`; resize it in the grid like any card. With `cards:` its height follows the child cards.

## Look and theme

By default (`theme: auto`) the card follows Home Assistant's dark mode: a dark warm ground (`#1b1814`) in dark mode, a warm paper ground (`#ece4d2`) with dark text otherwise. `theme: dark` or `theme: light` keeps one of the two whatever Home Assistant says. Coming from 0.1.0 on a light Home Assistant theme, add `theme: dark` to keep the old look. In both themes the weather tones are tuned against the ground, and the text stays readable over the large shapes (at least 4.5:1). On the light ground the pet gets a thin outline so a white coat still shows.

The card follows your Home Assistant theme for the card corners, border, shadow and font. Besides the options above, a Home Assistant theme or card-mod can set these variables (a card option wins over a variable):

| Variable | Default (dark, light) | Used for |
| --- | --- | --- |
| `--pixel-weather-text-color` | `#f4ead6`, `#2b2620` | Clock and temperature |
| `--pixel-weather-secondary-text-color` | `#b9ab93`, `#6b6152` | Weather word, AM/PM |
| `--pixel-weather-ground` | `#1b1814`, `#ece4d2` | Ground colour. Set this way, the weather tones do not follow; use `background_color` for that. |

Theme variables read from Home Assistant: `--ha-card-border-radius`, `--ha-card-border-width`, `--ha-card-border-color`, `--divider-color`, `--ha-card-box-shadow`, `--ha-font-family-body`, `--header-height`.

## Compatibility and animation tiers

The card is written to run wherever the Home Assistant frontend runs, including old Android WebViews (the reference old device is Chrome 101 on Android 7). The JavaScript uses nothing newer than ES2020, the CSS gives a plain fallback before any newer feature, and the whole file is wrapped in one function so it never clashes with other cards.

It picks one of three tiers when it draws, and redraws if the situation changes:

| Tier | What you see | Chosen automatically when |
| --- | --- | --- |
| **full** | Everything moves (at most 22 moving shapes, plus the pet). | Nothing below applies. |
| **reduced** | Half the rain, snow and wind particles, slower movement, no lightning flash, no pulsing sun or twinkling stars, the pet does not walk. | The device looks weak (`navigator.hardwareConcurrency` of 2 or less, or `navigator.deviceMemory` of 1 GB or less), or the first 2.5 seconds of animation run slower than about 22 frames per second (median frame time over 45 ms). |
| **static** | A still picture: every shape at a fixed place, so it still reads as the right weather. | The browser has no CSS animations, or the system asks for reduced motion (`prefers-reduced-motion: reduce`). |

`performance: high | low | static` forces a tier. `performance: auto` (the default) uses the table above.

In every tier, animations pause while the page is hidden (another tab, screen off) and while the card is scrolled out of view (when the browser supports `IntersectionObserver`).

Old WebViews and panel views: some old WebViews do not know the `dvh` unit Home Assistant uses to size panel views, and gave the card a height of 0. The card falls back to `vh`, and if its height is still 0 it measures the room left on screen and sets a pixel height itself.

## Known limits

- **`cards:` is experimental.** It uses Home Assistant's own card helpers (`window.loadCardHelpers`), the usual way for a card to hold other cards. It is tested here with mock cards only, not yet in a real Home Assistant, so expect rough edges (card-specific sizing, cards that rely on their parent's layout). If the helpers are missing, the card shows a short note instead of the child cards.
- **The visual editor** is built on Home Assistant's `ha-form` and has only been checked with a mock outside Home Assistant.
- **The light theme, the cat, the pet colours and the built-in Open-Meteo source are new in 0.2.0** and have been checked in the preview only, not yet on a real dashboard or an old WebView.
- `source: open-meteo` needs the browser to reach `api.open-meteo.com`. A dashboard behind a strict content security policy, or a device with no internet, shows "Unavailable". If a request fails, the last answer is kept.
- A custom `font` only works if the device or the dashboard already has that font; the card downloads nothing. `font: pixel` has Latin capitals only: words in other scripts fall back to the default font, and accents are dropped.
- Panel view detection relies on Home Assistant telling the card its layout (`isPanel` or `layout`). If your card does not fill the screen in a panel view, set `height: full`.
- The pet walks along the bottom edge; child cards drawn on top can hide it.
- The pet sleeps from 22:00 to 07:00 (Home Assistant's time zone), whatever the sun does.
- The clock refreshes every 10 seconds, so it can be up to 10 seconds late on the minute.
- `exceptional` is drawn as cloudy. `unavailable` and `unknown` show only the ground and the word.
- The overlay sits in the top left corner; it cannot be moved yet.

## Develop and test

There is nothing to build: edit `dist/pixel-weather-card.js` and reload. The decisions behind the card's shape are recorded in [docs/adr](docs/adr/README.md).

```sh
node --check dist/pixel-weather-card.js
python3 -m http.server 8765        # from the repository root
```

Then open `http://localhost:8765/dev/preview.html`. The preview has a mock Home Assistant and takes URL parameters: `cond=snowy`, `night=1`, `strength=strong`, `perf=static`, `pet=cat`, `dog=walk`, `theme=light`, `bg=102030`, `font=pixel`, `size=400x240`, `view=masonry`, `cards=1`, `lang=fr`, and more (listed at the top of `dev/preview.html`).

`?test=1` runs a self-test: it checks with `elementFromPoint` that no tap ever reaches the scene, the pet or the overlay, that a child card button does receive the tap, that the editor builds, that bad configurations are refused, and that sources, pets and themes behave. Results show as PASS / FAIL lines on the page, in the console and in the page title.

Headless Chrome, for screenshots and the self-test:

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --hide-scrollbars --window-size=640,360 --virtual-time-budget=2500 --screenshot=shot.png "http://localhost:8765/dev/preview.html?cond=snowy"
"$CHROME" --headless=new --window-size=640,360 --virtual-time-budget=6000 --dump-dom "http://localhost:8765/dev/preview.html?test=1" | grep -E "PASS|FAIL"
```

Two traps: headless Chrome will not lay out narrower than 500 px (for a portrait phone, use `size=360x640` in a wider window and crop), and with `--dump-dom` the page is about 87 px shorter than `--window-size`. The self-test prints the real viewport size on its first line.

The gallery GIFs are remade with `sh dev/make-gifs.sh` (needs Chrome and ffmpeg, and the preview server running).

## Licence

MIT, see [LICENSE](LICENSE).
