# Pixel Weather Card

Animated pixel-art weather backdrop for Home Assistant dashboards, with an optional pixel dog.

![Snow, with the dog sitting](docs/snowy.png)

The card reads one `weather.*` entity and paints the sky to match: pixel clouds drifting at two depths, stair-step rain, square snowflakes, dithered fog banks, wind gusts, a corner sun with pulsing rays, stars and a moon at night, a dim flash for thunderstorms. A big white and fawn pixel dog lives on a sand line at the bottom: it sits and wags, walks across now and then, lies down, and sleeps at night. It never gets in the way of a tap.

Use it in three ways:

- **On its own**, as a small living weather card with a pixel clock and the temperature.
- **Full screen** in a panel view, for a wall tablet or an old phone.
- **As a background** behind your own cards: put ordinary Home Assistant cards in `cards:` and they are drawn on top of the weather.

| Clear night, the dog asleep | Fog, the dog walking | Your cards on top |
| --- | --- | --- |
| ![Clear night](docs/clear-night.png) | ![Fog](docs/fog.png) | ![Cards on top](docs/cards.png) |

Everything is drawn in one JavaScript file: no build step, no external font, image or library.

## Install

### Through HACS (custom repository)

1. In HACS, open the menu (three dots, top right) and choose **Custom repositories**.
2. Repository: `https://github.com/OWNER/pixel-weather-card`, type: **Dashboard** (called "Lovelace" or "Plugin" in older HACS versions).
3. Find **Pixel Weather Card** in HACS, download it, and reload the browser.

HACS adds the dashboard resource for you.

> `OWNER` is a placeholder until the repository is published.

### By hand

1. Copy `dist/pixel-weather-card.js` into your Home Assistant `config/www/` folder.
2. Settings, Dashboards, menu (three dots), **Resources**, **Add resource**:
   - URL: `/local/pixel-weather-card.js?v=0.1.0`
   - Type: **JavaScript module**
3. Reload the browser. After each update, change the `?v=` number so browsers fetch the new file.

YAML mode instead:

```yaml
lovelace:
  resources:
    - url: /local/pixel-weather-card.js?v=0.1.0
      type: module
```

## Options

The card has a visual editor (all options below except `cards`, which stays in YAML).

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | required | The `weather.*` entity that drives the sky. |
| `temperature_entity` | none | A temperature sensor to show instead of the weather entity's temperature. |
| `sun_entity` | `sun.sun` | Day or night. Without it (or if it is unavailable), night is worked out from your home's latitude and longitude, or from the clock. |
| `height` | `240px` | Height of the card in a masonry view. A number, `240px`, any CSS length, or `full` to fill the screen. Ignored in a panel view, where the card always fills the screen. With `cards:` the card grows to fit them; `height` is then the minimum. |
| `dog` | `true` | Show the dog. |
| `show_clock` | `true` | Pixel clock in the top left corner. |
| `show_condition` | `true` | The weather in words ("Partly cloudy"), in your Home Assistant language. |
| `show_temperature` | `true` | The temperature in pixel numerals. |
| `weather_strength` | `normal` | `subtle`: only faint large shapes, dim particles. `normal`: the default look. `strong`: brighter, larger clouds and fog, a lit moon. |
| `performance` | `auto` | `auto` picks a tier for the device (see below). `high`, `low` and `static` force full animation, reduced animation or a still picture. |
| `cards` | none | A list of ordinary card configurations drawn on top of the weather. Experimental, see below. |
| `dog_state` | none | For testing: force `sit`, `walk`, `lie` or `sleep`. |
| `time_offset` | `0` | For testing: shift the weather animations by this many seconds. |

Languages: English and French. Weather words come from Home Assistant's own translations when it has them, so they follow your language in any case.

## Examples

### Small weather card

```yaml
type: custom:pixel-weather-card
entity: weather.home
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

The scene and the dog never take a tap: only the child cards do. Child cards keep their own background. To let the weather show through, give them a translucent background with your theme or card-mod, for example `ha-card-background: rgba(27, 24, 20, 0.8)`.

### In a sections view

The card works in sections views. Without `cards:` it asks for a fixed number of rows based on `height`; resize it in the grid like any card. With `cards:` its height follows the child cards.

## Look and theme

The scene always sits on a dark warm ground (`#1b1814`), in light and dark themes alike: the weather tones are tuned against that ground, and the text stays readable on it (at least 4.5:1 over the large shapes). The card follows your theme for the card corners, border, shadow and font. You can change its own colours with these variables in a Home Assistant theme or with card-mod:

| Variable | Default | Used for |
| --- | --- | --- |
| `--pixel-weather-text-color` | `#f4ead6` | Clock and temperature |
| `--pixel-weather-secondary-text-color` | `#b9ab93` | Weather word, AM/PM |
| `--pixel-weather-ground` | `#1b1814` | Ground colour. The weather tones are tuned for the default: a much lighter ground makes the clouds and fog disappear. |

Theme variables read from Home Assistant: `--ha-card-border-radius`, `--ha-card-border-width`, `--ha-card-border-color`, `--divider-color`, `--ha-card-box-shadow`, `--ha-font-family-body`, `--header-height`.

## Compatibility and animation tiers

The card is written to run wherever the Home Assistant frontend runs, including old Android WebViews (the reference old device is Chrome 101 on Android 7). The JavaScript uses nothing newer than ES2020, the CSS gives a plain fallback before any newer feature, and the whole file is wrapped in one function so it never clashes with other cards.

It picks one of three tiers when it draws, and redraws if the situation changes:

| Tier | What you see | Chosen automatically when |
| --- | --- | --- |
| **full** | Everything moves (at most 22 moving shapes, plus the dog). | Nothing below applies. |
| **reduced** | Half the rain, snow and wind particles, slower movement, no lightning flash, no pulsing sun or twinkling stars, the dog does not walk. | The device looks weak (`navigator.hardwareConcurrency` of 2 or less, or `navigator.deviceMemory` of 1 GB or less), or the first 2.5 seconds of animation run slower than about 22 frames per second (median frame time over 45 ms). |
| **static** | A still picture: every shape at a fixed place, so it still reads as the right weather. | The browser has no CSS animations, or the system asks for reduced motion (`prefers-reduced-motion: reduce`). |

`performance: high | low | static` forces a tier. `performance: auto` (the default) uses the table above.

In every tier, animations pause while the page is hidden (another tab, screen off) and while the card is scrolled out of view (when the browser supports `IntersectionObserver`).

Old WebViews and panel views: some old WebViews do not know the `dvh` unit Home Assistant uses to size panel views, and gave the card a height of 0. The card falls back to `vh`, and if its height is still 0 it measures the room left on screen and sets a pixel height itself.

## Known limits

- **`cards:` is experimental.** It uses Home Assistant's own card helpers (`window.loadCardHelpers`), the usual way for a card to hold other cards. It is tested here with mock cards only, not yet in a real Home Assistant, so expect rough edges (card-specific sizing, cards that rely on their parent's layout). If the helpers are missing, the card shows a short note instead of the child cards.
- **The visual editor** is built on Home Assistant's `ha-form` and has only been checked with a mock outside Home Assistant.
- Panel view detection relies on Home Assistant telling the card its layout (`isPanel` or `layout`). If your card does not fill the screen in a panel view, set `height: full`.
- The dog walks along the bottom edge; child cards drawn on top can hide it.
- The dog sleeps from 22:00 to 07:00 (Home Assistant's time zone), whatever the sun does.
- The clock refreshes every 10 seconds, so it can be up to 10 seconds late on the minute.
- `exceptional` is drawn as cloudy. `unavailable` and `unknown` show only the ground and the word.
- The overlay sits in the top left corner; it cannot be moved yet.

## Develop and test

There is nothing to build: edit `dist/pixel-weather-card.js` and reload.

```sh
node --check dist/pixel-weather-card.js
python3 -m http.server 8765        # from the repository root
```

Then open `http://localhost:8765/dev/preview.html`. The preview has a mock Home Assistant and takes URL parameters: `cond=snowy`, `night=1`, `strength=strong`, `perf=static`, `dog=walk`, `size=400x240`, `view=masonry`, `cards=1`, `lang=fr`, and more (listed at the top of `dev/preview.html`).

`?test=1` runs a self-test: it checks with `elementFromPoint` that no tap ever reaches the scene, the dog or the overlay, that a child card button does receive the tap, that the editor builds, and that bad configurations are refused. Results show as PASS / FAIL lines on the page, in the console and in the page title.

Headless Chrome, for screenshots and the self-test:

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --hide-scrollbars --window-size=640,360 --virtual-time-budget=2500 --screenshot=shot.png "http://localhost:8765/dev/preview.html?cond=snowy"
"$CHROME" --headless=new --window-size=640,360 --virtual-time-budget=6000 --dump-dom "http://localhost:8765/dev/preview.html?test=1" | grep -E "PASS|FAIL"
```

Two traps: headless Chrome will not lay out narrower than 500 px (for a portrait phone, use `size=360x640` in a wider window and crop), and with `--dump-dom` the page is about 87 px shorter than `--window-size`. The self-test prints the real viewport size on its first line.

## Licence

MIT, see [LICENSE](LICENSE).
