# Pieceful

Milestone 3 is a single-picture jigsaw table built with Next.js, TypeScript and PixiJS WebGL. The original Amalfi Coast illustration and oak surface are bundled locally. Reloading clears the session.

## Run locally

Use Node 22 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Drag matching neighbours together, then move the group onto the matching outlines. Drag the table to pan. Pinch, scroll or double-tap to zoom. The bottom-right button starts a new cut with 50, 100, 200, 500 or 1,000 pieces.

## Table controls

- Overlap pieces to build a pile. Pick up the top piece first.
- **Trays** opens a list of named trays. Create one and drag pieces or groups into the green strip. Drag them out to use them. Closing a tray keeps its contents.
- **Edges** collects unplaced border pieces, including any groups attached to them. Use the arrows to page through a tray.
- Tap the bottom-left photo to peek at the complete picture for four seconds. Toggle the board outlines in **How to play**.
- Drag any placed piece out of the frame, even after completion. Drag a loose group to move it together, or hold a piece for 0.4 seconds before dragging to lift it on its own.
- In **Hard** mode, tap or right-click to rotate a piece or group clockwise. On touch, hold a piece and twist with a second finger. Only upright groups snap into the board.

## Atmosphere and completion

Open **Scenes and sound** at the top right to switch between Seaside, Rainfall, Forest and City lights. The locally bundled panoramas have animated overlays. The system reduced-motion setting disables the moving layers and shine. Web Audio generates the ambience, fit click and finish chime locally. Ambient sound starts off and effects start on. A fit also gives a short vibration on supported devices.

The first pickup starts the clock. Hidden tabs pause it. Moving or rotating a piece or group counts once per drop. After the final snap, the picture settles and the results open. **View puzzle** returns to the table and **Complete!** reopens the results.

The provisional score gives 10 points per piece plus up to 5 points per piece for efficiency. The bonus is rounded to the nearest point after multiplying by the piece count divided by the greater of moves or piece count. Time has no effect on points.

## Test

```sh
npm test
npm run build
npm run test:browser
```

The Playwright suite needs Google Chrome with WebGL 2 and hardware acceleration. It starts or reuses the production server on port 3100. Restart any existing server after rebuilding. The suite assembles all 50 pieces, checks group placement, tray moves, lifting placed pieces, timed photo previews, rotation, pinch zoom, scene animation, sound switches and the finish screen, then runs a 1,000-piece benchmark. Screenshots go to `test-results/`.

Each benchmark drives continuous pointer or wheel events, warms up for half a second, then samples five seconds of animation frames with WebGL draw submissions. The console shows FPS, 95th percentile frame interval and intervals over 25 ms. The regression check requires over 55 FPS on the test machine. The goal is 60 FPS. Both viewport sizes use the host GPU. Physical Android performance requires separate device testing.

## Serve a production build

```sh
npm run build
npm start
```

Run the production server behind an HTTPS reverse proxy or use a Next.js host. No service credentials are required for this milestone.
