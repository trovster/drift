![Drift: Make ripples.](public/assets/img/og-image.jpg)

# Drift

> **Make ripples.**

[![Play Drift](play-the-game.svg)](https://drift.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/paper-craft/drift/)

A relaxing paper-boat game, built with three.js. Choose a paper boat, watch it fold, and tap it to send it gliding round a big puddle in the rain, leaving ripples behind it. There's no goal, no score and no timer.

There are three boats and nine papers: lined, graph, newspaper and six colours. You can have up to three boats in the puddle at once.

| Boat | What it's like |
| --- | --- |
| Classic | The one everybody folds |
| Canoe | Long and thin, and glides a long way |
| Tub | A paper box. Short hops, and a good spin |

The boat goes away from your finger: tap its left side and it goes right. Its middle sends it the way it's pointing. It can't leave the puddle or get stuck, and if you leave it alone the breeze carries it about. Boats nudge each other when they meet.

| | Touch | Mouse | Keyboard |
| --- | --- | --- | --- |
| Push the boat | Tap it | Click it | ← ↑ ↓ → or WASD |
| Straight on | Tap its middle | Click its middle | Space |
| Make a ripple, just for show | Tap the water | Click the water | |
| Fold another boat | The + button | The + button | N |
| Switch boats | Tap another one, or the two arrows | Click another one, or the two arrows | E |
| Pause / take a screenshot | Buttons, top right | Buttons, top right | P or Escape / C |
| Mute | Button, top left | Button, top left | M |

The camera follows the boat you last touched or switched to, and the keys push that one. A fourth boat takes the place of the one you've left alone longest, which sinks. To take them all out, pause and choose **Clear the puddle**.

It's outside the same school as [Whoosh](https://github.com/trovster/whoosh), [Crumple Zone](https://github.com/trovster/crumple-zone) and [Flick](https://github.com/trovster/flick).

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`. `npm test` checks the taps, the boats, how they bump and the edge of the puddle, including half an hour afloat for every boat and for three together, left alone and tapped ten times a second. `npm run build` type-checks and builds `dist/`, including `sw.js`, which stores the game so that it plays offline.

Add these to the URL to jump to a view:

- `?boat=classic|canoe|tub` and `?paper=lined|graph|news|red|orange|yellow|green|blue|pink` choose for you.
- `?at=puddle` skips the folding.
- `?touch` shows the hints for touch, and `?stats` the frame rate, triangles and draw calls.

How it works:

- `src/sim/` has no graphics in it. `Boats.ts` is a table with one row for each boat: how it moves, and where each corner of the creased sheet ends up. `Afloat.ts` moves a boat, `Fleet.ts` looks after all of them and keeps them from overlapping, and `Puddle.ts` is the shape of the puddle and its shallows.
- `src/game/BoatView.ts` folds the sheet by moving every corner from the flat page to the boat, so the print stays where it belongs.
- `src/game/PuddleView.ts` draws the ripples, the raindrops and the sky in one shader. Ripples are only for show and never push the boat.
- `src/game/YardView.ts` builds the playground. The camera never turns, so there's nothing behind it.

Everything is drawn and every sound is made in code. The logo, icons, launch images and social card are described in [docs/artwork.md](docs/artwork.md).

A push to `main` tests, builds and deploys to GitHub Pages.

## Licences

[three.js](public/assets/licenses/three.txt) (MIT) and the [Outfit](public/assets/licenses/outfit.txt) typeface (SIL Open Font License).
