# Gallery

Every weather situation the card draws, as it moves. Each picture is the card at 640 x 360 with its default settings unless the caption says otherwise. Back to the [README](../README.md).

The condition names are Home Assistant's: the card shows whatever your weather source reports.

## Clear sky

| `sunny` | `clear-night` |
| --- | --- |
| ![Sunny](gifs/sunny.gif) | ![Clear night](gifs/clear-night.gif) |
| A corner sun with pulsing rays. | Stars, a few of them twinkling, and a moon. The dog sleeps from 22:00 to 07:00. |

## Clouds and fog

| `partlycloudy` | `cloudy` |
| --- | --- |
| ![Partly cloudy](gifs/partlycloudy.gif) | ![Cloudy](gifs/cloudy.gif) |
| The sun (or the stars at night) behind a few clouds. | Clouds drifting at two depths. `exceptional` is drawn the same way. |

| `fog` | `windy`, `windy-variant` |
| --- | --- |
| ![Fog](gifs/fog.gif) | ![Windy](gifs/windy.gif) |
| Dithered fog banks sliding past each other. | Gusts streaking across under a couple of clouds. |

## Rain

| `rainy` | `pouring` |
| --- | --- |
| ![Rainy](gifs/rainy.gif) | ![Pouring](gifs/pouring.gif) |
| Stair-step rain. `hail` is drawn the same way. | More of it. |

| `lightning`, `lightning-rainy` |
| --- |
| ![Lightning and rain](gifs/lightning-rainy.gif) |
| Rain, and every 30 seconds a short dim double flash (never white, never bright). |

## Snow

| `snowy` | `snowy-rainy` |
| --- | --- |
| ![Snowy](gifs/snowy.gif) | ![Snowy and rainy](gifs/snowy-rainy.gif) |
| Square flakes at two depths, swaying as they fall. Snow settles on the pet's back. | Half rain, half snow. |

## The cat

| `pet: cat` | `pet: cat`, `pet_size: large`, asleep at night |
| --- | --- |
| ![Cat in the snow](gifs/cat-snowy.gif) | ![Cat asleep](gifs/cat-night.gif) |

## Light theme

| `theme: light` | `theme: light`, `pet: cat`, `pet_color: grey` |
| --- | --- |
| ![Light theme, sunny](gifs/light-sunny.gif) | ![Light theme, snow, grey cat](gifs/light-snowy-cat.gif) |

| `theme: light`, `pet_color: black_white`, `font: pixel` |
| --- |
| ![Light theme, rain, black and white dog](gifs/light-rainy.gif) |

## Your own look

| `background_color: '#102030'`, `font: pixel`, `pet: cat`, `pet_size: large` | `weather_strength: strong`, `pet_color: golden` |
| --- | --- |
| ![Navy ground](gifs/custom-navy.gif) | ![Strong fog, golden dog](gifs/strong-fog.gif) |

## How these are made

By a script, from the card's own preview page, so they can be remade after any change:

```sh
python3 -m http.server 8765 --bind 127.0.0.1    # from the repository root
sh dev/make-gifs.sh                             # needs Chrome and ffmpeg
```

Each GIF is 4 seconds at 8 frames per second. The real card is smoother, and its pet moves around: it sits, walks across, lies down.
