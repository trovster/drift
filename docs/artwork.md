# Drift artwork

```sh
node brand/make.mjs    # the logo and the icon, as SVG
npm run artwork        # those, the icons as PNG and the social card
```

`npm run artwork` starts its own dev server and needs Playwright's headless Chromium or Chrome (set `CHROME_BIN` to point elsewhere).

- **Logo** (`public/assets/ui/logo.svg`): a paper boat at the end of a dotted line of waves, over letters folded from one strip as in Whoosh. `brand/make.mjs` draws it.
- **Icons** (`public/assets/ui/`): the same boat and its ripples on puddle blue, from `brand/icon.svg`. They are square and full-bleed, because iOS and Android cut their own corners.
- **Social card** (`public/assets/img/og-image.jpg`): a paper boat on a puddle in the rain, with the ripples of a tap behind it. **It's a scene drawn for the card, not the game,** which doesn't exist yet. `brand/card.js` builds it with the shapes and colours in `brand/kit.js`. Once the game runs, take the card from the game instead and delete all three `brand/` files: `card.html`, `card.js` and `kit.js`. The tagline comes from `package.json`.

The loading screen and iOS launch images come with the first playable version.

## Colours

| | |
| --- | --- |
| Puddle blue (page, launch and theme colour) | `#256577` |
| Cream (lettering) | `#fff8e8` |
| Orange (main button, choices) | `#ffb95e` |
| Dark blue (panels) | `#182c3c`, 88% |
