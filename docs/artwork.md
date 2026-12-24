# Drift artwork

```sh
node brand/make.mjs    # the logo, the loading screen and the icon, as SVG
npm run startup        # the iOS launch images (needs Python with Pillow)
npm run artwork        # all of those, the icons as PNG and the social card
npm run newspaper      # the flat portrait front page in brand/newspaper.webp
```

`npm run artwork` starts its own dev server and needs Playwright's headless Chromium or Chrome (set `CHROME_BIN` to point elsewhere).

- **Logo** (`public/assets/ui/logo.svg`): a paper boat at the end of a dotted line of waves, over letters folded from one strip as in Whoosh. `brand/make.mjs` draws it.
- **Loading screen** (`brand/splash.svg`): the logo and tagline. The dots start faint and light up as the game loads. The build puts it inside `index.html`.
- **Launch images** (`public/assets/startup/`): the same picture with no dots lit, from `brand/splash.webp`, so that launching runs into loading without a jump. They aren't committed: the workflow makes them before the build. For a new device, add its size to `scripts/startup-images.py`, run it and paste the tags it prints into `index.html`.
- **Icons** (`public/assets/ui/`): the same boat and its ripples on puddle blue, from `brand/icon.svg`. They are square and full-bleed, because iOS and Android cut their own corners.
- **Social card** (`public/assets/img/og-image.jpg`): the running game, a second after a tap, with the logo and tagline over it. `scripts/artwork.mjs` sets up the scene.

## Colours

| | |
| --- | --- |
| Puddle blue (page, launch and theme colour) | `#256577` |
| Cream (lettering) | `#fff8e8` |
| Orange (main button, choices) | `#ffb95e` |
| Dark blue (panels) | `#182c3c`, 88% |

The newspaper command uses the same Chrome setup as artwork. It renders the game’s newspaper canvas directly to a 1050 × 1485 WebP. Copy the result to `source/img/games/drift/newspaper.webp` in games.trovster.com to update the gallery.
