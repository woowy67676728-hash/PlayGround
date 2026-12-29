# Maki Wrap 🍣

A cozy 2D browser game: **fill it, roll it, wrap it, pull the tab, unwrap it, and eat every bite.**

## How to play

1. **Fill** — Pick from 12 illustrated fillings, hit *Surprise me*, or type **any filling you can think of** (it joins the pantry with its own emoji and colour). There is no limit on how many you pack in.
2. **Roll** — Press and drag across the bamboo mat to roll the sheet tight, or press *Roll it for me*.
3. **Wrap** — Drag the film handle all the way across the roll to seal it in plastic. The red **PULL** tab is attached once it is sealed.
4. **Unwrap & eat** — Drag the red tab to the left to peel the plastic off, then click (or tap) each of the 6 pieces to eat it. Clear the plate for your order-up receipt.

Everything is drawn with SVG, CSS and vanilla JavaScript — no build step, no external runtime dependencies. Sound effects are synthesized with the Web Audio API and can be muted from the header. Works with mouse, touch and keyboard (Tab + Enter/Space on pieces), and scores/roll counts are kept in `localStorage`.

## Run locally

Open `index.html` directly, or serve the folder with any static server:

```bash
python3 -m http.server 3000
# then open http://localhost:3000
```

## Files

- `index.html` — app shell, header, stage, panel and result dialog
- `styles.css` — responsive layout and visual design (desktop, tablet, phone, landscape phone)
- `game.js` — ingredients, SVG scene drawing, drag interactions, audio, confetti and game flow
- `assets/fonts/` — self-hosted Fredoka & Nunito (SIL Open Font License, licence files included)

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/woowy67676728-hash/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/woowy67676728-hash/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/woowy67676728-hash/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/woowy67676728-hash/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/woowy67676728-hash/PlayGround).
- 🛠️ [Check build runs](https://github.com/woowy67676728-hash/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/woowy67676728-hash/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/woowy67676728-hash).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
<!-- omgithub:readme:end -->
