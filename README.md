# Pixel Weather Card

Animated pixel-art weather backdrop for Home Assistant dashboards, with an optional pixel dog.

![Snow, with the dog sitting](docs/gifs/snowy.gif)

The card paints the sky to match your weather: clouds, rain, snow, fog, wind, sun, stars. A pixel dog or cat lives at the bottom. **[See it move in the gallery.](docs/GALLERY.md)**

## Install

In HACS, open the menu, choose **Custom repositories**, add `https://github.com/aperrot42/pixel-weather-card` with type **Dashboard**, then download **Pixel Weather Card** and reload the browser.

Without HACS: see [installing by hand](docs/OPTIONS.md#installing-by-hand).

## Use

```yaml
type: custom:pixel-weather-card
```

That is all. The card finds your weather entity by itself and follows Home Assistant's light or dark mode.

## The options most people change

Everything is optional. The visual editor shows these first (`cards` is YAML only).

| Option | Choices | Default |
| --- | --- | --- |
| `entity` | any weather entity | found automatically |
| `pet` | `dog`, `cat`, `none` | `dog` |
| `pet_color` | dog: `black_white`, `golden`, `chocolate`, `grey`. Cat: `grey`, `black`, `tuxedo`, `white` | white and fawn dog, ginger cat |
| `theme` | `auto`, `dark`, `light` | `auto` |
| `cards` | a list of your own cards, drawn on top of the weather | none |

```yaml
type: custom:pixel-weather-card
entity: weather.home
pet: cat
pet_color: grey
theme: light
```

In a panel view the card fills the screen, which suits a wall tablet. With `columns: [2, 1]` your own cards sit in columns over the sky ([example](docs/OPTIONS.md#a-board-in-columns-over-the-weather)).

## Pixel controls for the rest of the dashboard

The same file also brings pixel-art controls for your other entities: toggle, button, slider, gauge, value, mode keys, a thermostat, an alarm keypad and a graph. They work as cards, as rows of the entities card and as features of the tile card. **[See the controls.](docs/CONTROLS.md)**

![Pixel controls](docs/controls.png)

## More

- [All options](docs/OPTIONS.md): sizes, colours, fonts, clock and temperature, child cards, examples.
- [Weather sources](docs/SOURCES.md): any weather integration, a plain sensor, or free Open-Meteo with no setup.
- [Compatibility and known limits](docs/COMPATIBILITY.md): old tablets, animation tiers, what is still rough.
- [Develop and test](docs/DEVELOP.md), and the [decisions](docs/adr/README.md) behind the card.
- [Pixel Weather Theme](https://github.com/aperrot42/pixel-weather-theme): a matching Home Assistant theme, so your other cards share the card's colours and square corners, and its pixel font if you like.

## Support

If you enjoy the card, you can [buy me a coffee](https://www.buymeacoffee.com/antonin.uningenieur).

MIT licence, see [LICENSE](LICENSE).
