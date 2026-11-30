# Calm 2048

A calm, minimal take on 2048 for Android: soft sage-to-slate tiles, light and dark themes, and fluid sliding animations.

## Rules
- **Home screen:** enter your name and tap Start game. Continue resumes a game in progress, and New game starts over. When a game ends, choose Restart, Share or Home.
- **Appearance:** Auto (default) follows your phone's light/dark setting. Light or Dark on the home screen overrides it and is remembered.
- **Share:** after a game, Share builds a highlights image (score, best tile, moves, time and your final board) and opens Android's share sheet, so you can send it to WhatsApp, Instagram or anywhere else.
- Swipe to slide all tiles. Two equal tiles that touch merge into one.
- **Score:** every merge adds the value of the new tile (2+2 → +4, 1024+1024 → +2048). Spawned tiles add nothing.
- **Best and last game:** your high score and the score of your most recent finished game are shown on the home screen.
- **Resume:** your game is saved after every move and when you leave. Go Home or close the app mid-game, and the home screen shows **Continue** with the score and time so far.
- **Time:** a stopwatch runs during play. It pauses on the home screen, when the app is closed or in the background, and when the game ends.
- **Spawns:** after every move that changes the board, one tile appears in a random empty cell. It is 2 (80 %), 4 (15 %) or 8 (5 %), never larger. The original 2048 uses 2 (90 %) and 4 (10 %) with no 8s; this keeps a rare 8 for variety.
- **No cap:** reaching 2048 shows a short "keep going" message, and you can keep merging (4096, 8192, …) until no moves are left.

## Get the APK
Each push to `main` makes GitHub Actions build the APK. There are two places to get it:
- **Releases → `latest` → `calm-2048.apk`**. This is the easiest: open the page on your phone and tap the file.
- **Actions → latest run → Artifacts → `calm-2048-apk`**. This is a zip containing the APK.

To install, open the APK on your phone and allow "Install unknown apps" for your browser or file manager when Android asks.

## Develop
```bash
npm install
npm test        # game-logic unit tests (node:test)
npm run serve   # play at http://localhost:5173 (arrow keys / WASD / swipe)
npm run icons   # regenerate assets/ icon + splash PNGs
```

- `www/game.js` holds the pure game logic.
- `www/app.js` handles rendering, animation and input.
- `www/theme.js` handles Auto/Light/Dark, `www/share.js` draws the highlights card and shares it, and `www/native.js` calls the Capacitor plugins.
- `www/style.css` holds the theme.
- `.github/workflows/build-apk.yml` wraps `www/` with Capacitor and builds the APK.
