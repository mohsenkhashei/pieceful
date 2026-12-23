# Pieceful

Milestone 4 is a jigsaw table built with Next.js, TypeScript and PixiJS WebGL. The gallery includes the original Amalfi Coast illustration and 31 photos. The pictures, scenes and tabletop are bundled locally. Reloading clears the session.

## Run locally

Use Node 22 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Filter by category, choose a picture, then select 50, 100, 200, 500 or 1,000 pieces. Choose Easy or Hard and a play mode. **Start puzzle** pours a fresh cut. The bottom-right **Gallery** button lets you browse. **Back to table** keeps the puzzle in progress until you start another one or reload.

## Pictures and attribution

Photos come from the [Wikimedia Commons API](https://commons.wikimedia.org/wiki/Special:ApiHelp/query%2Bimageinfo). [gallery.json](src/app/gallery.json) records the photographer, source file and license for each photo. Setup, peek and completion display the credits. Each cropped WebP, thumbnail and corresponding puzzle image is distributed under the license linked for that picture. The linked Commons file pages include original titles and attribution details.

To add a photo, crop it to 3∶2, export a 1536 × 1024 WebP and a matching 480 × 320 thumbnail in `public/gallery/`, then copy a photo entry in `src/app/gallery.json`. Set a unique title and file paths, an existing category, photographer, Commons source URL, license name and license URL. Rebuild and run the gallery test. Only the selected puzzle needs the full image during normal play.

## Table controls

Drag matching neighbours together, then move the group onto the matching outlines. Drag the table to pan. Pinch, scroll or double-tap to zoom.

- Overlap pieces to build a pile. Pick up the top piece first.
- **Trays** opens a list of named trays. Create one and drag pieces or groups into the green strip. Drag them out to use them. Closing a tray keeps its contents.
- **Edges** collects unplaced border pieces, including any groups attached to them. Use the arrows to page through a tray.
- Tap the bottom-left photo to peek at the complete picture for four seconds. Toggle the board outlines in **How to play**.
- Drag any placed piece out of the frame, even after completion. Drag a loose group to move it together, or hold a piece for 0.4 seconds before dragging to lift it on its own.
- In **Hard** mode, tap or right-click to rotate a piece or group clockwise. On touch, hold a piece and twist with a second finger. Only upright groups snap into the board.

## Atmosphere and completion

Open **Scenes and sound** at the top right to switch between Seaside, Rainfall, Forest and City lights. The locally bundled panoramas have animated overlays. The system reduced-motion setting disables the moving layers and shine. Web Audio generates the ambience, fit click and finish chime locally. Ambient sound starts off and effects start on. A fit also gives a short vibration on supported devices.

After the final snap, the picture settles and the results open. **View puzzle** returns to the table and **Complete!** reopens the results.

## Play modes

**Relax** hides the clock and points, including at completion. Peeks are unlimited.

**Challenge** shows elapsed time from the first pickup. Hidden tabs pause the clock. Each drop that moves or rotates a piece or group counts as one move. The live score is ten points per placed piece. Finishing adds three bonuses.

- **Efficiency** awards five points per piece multiplied by the ratio of piece count to moves, capped at five points per piece and rounded to the nearest integer.
- **No peek** awards two points per piece if you never opened the full picture during play. Opening the same picture in the gallery also counts as a peek.
- **Streak** awards three points for every move after the first in the longest run of moves that each set a new high for placed pieces. Lifting and replacing the same piece cannot extend a streak.

Time does not affect points. Scores last for the current table only. Accounts, saving and leaderboards come in later milestones.

## Test

```sh
npm test
npm run build
npm run test:browser
```

The Playwright suite needs Google Chrome with WebGL 2 and hardware acceleration. It starts or reuses the production server on port 3100. Restart any existing server after rebuilding. The suite decodes every picture and thumbnail, checks filters, modes and switching pictures, assembles all 50 pieces in Challenge, verifies the score with and without a peek, checks group placement, tray moves, lifting placed pieces, timed photo previews, rotation, pinch zoom, scene animation, sound switches and the finish screen, then runs a 1,000-piece benchmark. Screenshots go to `test-results/`.

Each benchmark drives continuous pointer or wheel events, warms up for half a second, then samples five seconds of animation frames with WebGL draw submissions. The console shows FPS, 95th percentile frame interval and intervals over 25 ms. The regression check requires over 55 FPS on the test machine. The goal is 60 FPS. Both viewport sizes use the host GPU. Physical Android performance requires separate device testing.

## Serve a production build

```sh
npm run build
npm start
```

Run the production server behind an HTTPS reverse proxy or use a Next.js host. No service credentials are required for this milestone.
