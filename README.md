# Pieceful

Milestone 2 is a single-picture jigsaw table built with Next.js, TypeScript and PixiJS WebGL. The original Amalfi Coast illustration and oak surface are bundled locally. Reloading clears the session.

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
- **Peek** shows the complete picture for four seconds. The photo in the corner opens a larger reference. Toggle the board outlines in **How to play**.
- **Undo** or Ctrl/Cmd+Z reverses up to 50 moves, rotations, placements or sorting actions.
- In **Hard** mode, tap or right-click to rotate a piece or group clockwise. On touch, hold a piece and twist with a second finger. Only upright groups lock into the board.

## Test

```sh
npm test
npm run build
npm run test:browser
```

The Playwright suite needs Google Chrome with WebGL 2 and hardware acceleration. It starts or reuses the production server on port 3100. Restart any existing server after rebuilding. The suite assembles all 50 pieces, checks group placement, tray moves, undo, Peek, rotation and pinch zoom, then runs a 1,000-piece benchmark. Screenshots go to `test-results/`.

Each benchmark drives continuous pointer or wheel events, warms up for half a second, then samples five seconds of animation frames with WebGL draw submissions. The console shows FPS, 95th percentile frame interval and intervals over 25 ms. The regression check requires over 55 FPS on the test machine. The goal is 60 FPS. Both viewport sizes use the host GPU. Physical Android performance requires separate device testing.

## Serve a production build

```sh
npm run build
npm start
```

Run the production server behind an HTTPS reverse proxy or use a Next.js host. No service credentials are required for this milestone.
