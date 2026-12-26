# Develop and test

Back to the [README](../README.md).

There is nothing to build: edit `dist/pixel-weather-card.js` and reload. The decisions behind the card's shape are recorded in [docs/adr](adr/README.md).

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
