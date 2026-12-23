# Pieceful

Pieceful is a free jigsaw game you can play in your browser. Solve the daily puzzle over coffee or share a 1,000-piece table with a friend.

**[Play Pieceful](https://pieceful.muhsenkhasheii.workers.dev/)** · [How to play](docs/playing.md) · [Play together](#play-together) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/mohsenkhashei/pieceful/issues/new)

[![Amalfi Coast in progress, with 32 of 50 pieces placed on the wooden table overlooking the sea](docs/screenshots/amalfi-coast.webp)](https://pieceful.muhsenkhasheii.workers.dev/)

## Your first puzzle

1. [Open the game](https://pieceful.muhsenkhasheii.workers.dev/) and sign in with Google. Use a desktop or mobile browser with WebGL 2.
2. Pick a picture. For a short first game, try **Amalfi Coast → 50 → Easy · upright → Relax**.
3. Select **Start puzzle**, then **Edges** to gather the border. Drag matching pieces together or drop them onto their outlines. Tap the photo at the bottom left for a four-second peek.

The game saves your solo table in this browser. You can browse the **Gallery** and choose **Back to table**. Starting another solo puzzle replaces the current one and keeps your history.

## Choose how to play

| Mode | What to expect |
| --- | --- |
| **Relax** | No visible clock or score. Peek as often as you like. |
| **Challenge** | The clock starts on your first pickup. Earn points for placements and bonuses for efficient moves, consecutive placements and finishing without a peek. |
| **Together** | Two people share a private table in real time. Work on different sections and come back later. |

**Daily puzzle** appears under **All**. Everyone gets the same picture and cut for a given size that day. Finish in Relax or Challenge before midnight UTC to extend your streak.

| Pick a picture from the gallery | Sort the border into the Edges tray |
| --- | --- |
| ![Gallery with the daily puzzle and six category filters](docs/screenshots/gallery.webp) | ![Amalfi Coast with edge pieces collected in a tray above the board](docs/screenshots/edges.webp) |

## Play together

1. Choose a regular gallery picture, piece count and rotation. Select **Together → Start puzzle**. You can start solving immediately.
2. Open **Invite a friend** at the top left. Share the private link or QR code with one friend, then choose **Continue playing**.
3. Your friend signs in with a different Google account and selects **Join table**. The first person to accept gets the second seat, so keep the invite private.

Both players see live pickups, placements and named trays. Each can zoom, peek and change scenes independently. Either player can return through **Gallery → Shared tables**. Shared puzzles leave your solo save intact and do not submit scores.

## At the table

- **45 pictures** across Racing, Nature, Cities, Animals, Cozy and Cars. Choose 50, 100, 200, 500 or 1,000 pieces. Easy keeps them upright. Hard adds rotation.
- **Sorting and controls** include named trays, piles, movable groups, optional outlines, zoom and full screen. Phones open in Focus mode. Press **F** on desktop to hide the controls.
- **Eight window scenes** include rain, city lights and the aurora. Adjust ambient sound and effects separately. The game respects reduced motion.
- **My progress** shows your collection, best times, total play time, six awards, daily streaks and move history. The live game verifies solo finishes by replaying moves.

See the [player guide](docs/playing.md) for touch gestures, scoring, saves and awards. Public leaderboards and cross-device solo sync are available in [Firebase builds](docs/deployment.md#firebase), separate from the live game.

## Run locally

Use Node.js 22.19 or later in the 22.x series and npm.

```sh
git clone https://github.com/mohsenkhashei/pieceful.git
cd pieceful
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No credentials are needed. Guests can start three different pictures and replay them at any size. Puzzle Together requires the Google-enabled Cloudflare Worker.

## Contribute

Found a bug, have a picture to suggest, or want to improve touch controls? [Browse issues](https://github.com/mohsenkhashei/pieceful/issues) or [start a new one](https://github.com/mohsenkhashei/pieceful/issues/new). The [contributing guide](CONTRIBUTING.md) covers the codebase, tests, image requirements and pull requests.

Pieceful uses Next.js, React, TypeScript and PixiJS. The [deployment guide](docs/deployment.md) covers Cloudflare Workers, D1, Durable Objects and optional Firebase sync.

## Credits and privacy

Pieceful created the Amalfi Coast illustration. The other 44 pictures come from [Wikimedia Commons](https://commons.wikimedia.org/) and [Unsplash](https://unsplash.com/license). See the [gallery credits](src/app/gallery.json) and [scene credits](src/atmosphere/credits.json) for sources, authors and individual licenses, including the cropped images shown in these screenshots.

[Privacy policy](https://pieceful.muhsenkhasheii.workers.dev/privacy) · [Terms of use](https://pieceful.muhsenkhasheii.workers.dev/terms)
