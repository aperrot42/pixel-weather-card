# Compatibility, animation tiers and known limits

Back to the [README](../README.md).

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

- **`columns:`** for `cards:` was checked on Home Assistant 2026.2 at 1280 x 800 in a panel view: two thirds and one third, nothing scrolls as a whole, a long list scrolls inside its column. Not yet on a real tablet.
- **`cards:` is experimental.** It uses Home Assistant's own card helpers (`window.loadCardHelpers`), the usual way for a card to hold other cards. It has been checked on Home Assistant 2026.2 in a desktop browser with a thermostat and an entities card (they draw, and a tap on a switch works), not with every card type, so expect rough edges (card-specific sizing, cards that rely on their parent's layout). If the helpers are missing, the card shows a short note instead of the child cards.
- **The visual editor** is built on Home Assistant's `ha-form`. It has been seen to draw on Home Assistant 2026.2, "More options" included; older versions are untested.
- **The light theme, the cat, the pet colours and the built-in Open-Meteo source are new in 0.2.0.** The light theme has been seen on Home Assistant 2026.2 in a desktop browser; none of them has been tried on an old WebView yet.
- **The pixel controls** (0.4.0 and 0.5.0) have been checked on Home Assistant 2026.2 in a desktop browser with a mouse. Their own limits are listed in [CONTROLS.md](CONTROLS.md#known-limits).
- **Load the card as a dashboard resource** (HACS does this). Loaded through `extra_module_url` instead, it sometimes failed to register on a first page load in testing.
- `source: open-meteo` needs the browser to reach `api.open-meteo.com`. A dashboard behind a strict content security policy, or a device with no internet, shows "Unavailable". If a request fails, the last answer is kept.
- The card comes with one font, Jersey 15 (Latin letters with accents). Any other custom `font` only works if the device or the dashboard already has it; the card downloads nothing. `font: pixel` has Latin capitals only: words in other scripts fall back to the default font, and accents are dropped.
- Panel view detection relies on Home Assistant telling the card its layout (`isPanel` or `layout`). If your card does not fill the screen in a panel view, set `height: full`.
- The pet walks along the bottom edge; child cards drawn on top can hide it.
- The pet sleeps from 22:00 to 07:00 (Home Assistant's time zone), whatever the sun does.
- The clock refreshes every 10 seconds, so it can be up to 10 seconds late on the minute.
- `exceptional` is drawn as cloudy. `unavailable` and `unknown` show only the ground and the word.
- The overlay sits in the top left corner; it cannot be moved yet.
