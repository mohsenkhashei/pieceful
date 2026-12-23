# Contributing to Pieceful

[Play the game](https://pieceful.muhsenkhasheii.workers.dev/) · [Open issues](https://github.com/mohsenkhashei/pieceful/issues) · [Pull requests](https://github.com/mohsenkhashei/pieceful/pulls)

## Report a bug or propose a change

Search [existing issues](https://github.com/mohsenkhashei/pieceful/issues) first. If you find a match, add any new details there. Otherwise, [open an issue](https://github.com/mohsenkhashei/pieceful/issues/new).

- For a bug, include the browser, device, picture, size, rotation, mode, steps to reproduce, expected result and what happened. Mention whether you played online or locally.
- For a feature, describe what you wanted to do at the table and what got in the way.
- For a picture, include the source, creator and license. See [adding a picture](#adding-a-picture).
- Keep personal information, private invite links, QR codes and credentials out of screenshots and logs.

## Set up a development copy

1. [Fork Pieceful](https://github.com/mohsenkhashei/pieceful/fork) and clone your fork. Use Node.js 22.19 or newer in the 22.x series and npm.
2. Branch from `develop` and start the game from the repository root.

```sh
git switch develop
git switch -c improve-tray-controls
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The default build runs without credentials. Guests can play three different pictures and replay them at any size. For account tests, see [Firebase emulators](#firebase-emulators). For shared tables, see the [Worker setup](docs/deployment.md#cloudflare-workers-builds).

Before changing Next.js code, follow [AGENTS.md](AGENTS.md) and read the relevant guide in `node_modules/next/dist/docs/` for the installed version.

## Where to work

| Path | Responsibility |
| --- | --- |
| [src/app](src/app) | Gallery, setup, table controls, shared tables and progress screens |
| [src/engine](src/engine) | Puzzle cuts, snapping, PixiJS rendering, gestures, trays, scoring and co-op connections |
| [src/atmosphere](src/atmosphere) | Window scenes, animation and Web Audio |
| [src/saves](src/saves) | Local profiles, move history, daily streaks and Firebase sync |
| [worker](worker) and [drizzle](drizzle) | Authentication, verified moves, shared rooms, visitor reports and D1 migrations |
| [tests](tests) and [tests/browser](tests/browser) | Vitest checks and Playwright scenarios |

## Adding a picture

1. Choose a photo whose license allows cropping and redistribution. Existing sources include [Wikimedia Commons](https://commons.wikimedia.org/) and [Unsplash](https://unsplash.com/license).
2. Crop to 3∶2. Export a 1536 × 1024 WebP and a matching 480 × 320 thumbnail in [public/gallery](public/gallery). Use unique lowercase names such as `harbor.webp` and `harbor-small.webp`.
3. Copy an entry in [gallery.json](src/app/gallery.json). Set `title`, `category`, `src`, `thumb`, `author`, `source`, `license` and `licenseUrl`. Use an existing category. For Nature, set `detail` to Easy, Medium or Hard and keep that category in order of increasing detail. Racing entries include `series` and `taken`.
4. Check the thumbnail, full image and credits in setup, peek and results. Rebuild and run `npm run test:browser -- gallery.pw.ts`.

Keep old paths working. Move retired entries to [archive.json](src/app/archive.json) and keep their files so saved tables and collections can still open. Record panoramic scene credits separately in [credits.json](src/atmosphere/credits.json).

## Test your change

```sh
npm test
npm run build
npm run test:browser
```

Vitest covers puzzle rules, scores, saves, authentication and shared play. Playwright uses Google Chrome with WebGL 2 and hardware acceleration. It starts or reuses a production server at [localhost:3100](http://localhost:3100). Restart any existing server on that port after rebuilding. Screenshots go to `test-results/`.

To run just the gameplay tests, use `npm run test:browser -- game.pw.ts` after building. The full suite includes a 1,000-piece benchmark for dragging, panning and zooming at desktop and phone viewport sizes. It samples five seconds after a half-second warmup, reports FPS, 95th-percentile frame intervals and intervals over 25 ms, and checks for more than 55 FPS. Both viewports use the host GPU.

### Phone checks

1. Start **Golden Valley → 50 → Hard → Challenge**. In portrait, dismiss the landscape hint. Tap to turn a piece and drag to move it. Exit Focus to see the controls.
2. Open **Edges**. Pinch over a tray piece to zoom without moving it. Twist with two fingers to rotate it instead.
3. Rotate the device with the tray open. Check the zoom, change tray pages, close the tray and reload. Check the saved camera and **Fit table**.
4. Enable reduced motion. Check the still window and immediate zoom and rotation. Repeat with 1,000 pieces.

Use a trusted development origin for physical phones. Test as a guest unless the emulator ports are forwarded to that device.

### Firebase emulators

Install Java 21. Start the [Firebase emulators](https://firebase.google.com/docs/emulator-suite/connect_auth) in a separate terminal with `npm run emulators`. Set `NEXT_PUBLIC_FIREBASE_EMULATORS=1` in `.env.local` before starting Next.js or building.

Choose **My progress → Test sign-in → Add new account**. Use fictional details. Authentication runs on port 9099 and Realtime Database on port 9000, both on loopback. Restarting the emulators clears their data.

```sh
npm run build
NEXT_PUBLIC_FIREBASE_EMULATORS=1 npm run test:browser -- saves.pw.ts
```

The account tests cover guest import, offline sync, profile isolation, score rules, rankings and awards. To check sync manually, make a move, wait for **Synced**, then sign into the same test account in a private window. Remove the flag before building for a public host.

## Send a pull request

Push your branch to your fork and [open a pull request](https://github.com/mohsenkhashei/pieceful/compare) against `develop`. Use short bullets for the change, related issue and checks run. Include before-and-after screenshots for visual changes, with a phone view if relevant. Add a regression test for changed behavior. Leave credentials, local environment files and generated build output out of the commit.
