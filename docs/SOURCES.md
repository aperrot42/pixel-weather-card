# Weather sources

Back to the [README](../README.md).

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
