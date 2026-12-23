# Pieceful

Pieceful is a jigsaw table built with Next.js, TypeScript and PixiJS WebGL. The gallery includes the original Amalfi Coast illustration and 44 photos. The pictures, scenes and tabletop are bundled locally. Your current table and progress save locally, with optional Firebase account sync.

## Run locally

Use Node 22 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Filter by category, choose a picture, then select 50, 100, 200, 500 or 1,000 pieces. Choose Easy or Hard and a play mode. **Start puzzle** pours a fresh cut. The bottom-right **Gallery** button lets you browse. **Back to table** keeps the puzzle in progress until you start another one.

## Saves and progress

Guest play needs no credentials. The app restores one active table per profile. Starting another puzzle replaces that table and keeps your history. **My progress** shows your finished pictures, sizes, total play time and fastest completion per picture, size, rotation difficulty and mode. Reassembling a solved cut keeps its original finish. The suggested next size is the smallest one you have yet to finish. All sizes stay available.

IndexedDB stores the picture, random cut, rotations, groups, layer order, placed pieces, named trays, tray page, camera, outline setting and timing and scoring data. Saves happen after drops, tray changes and settled camera moves. The timer also saves every five seconds during visible play. Leaving the page pauses the clock and makes a temporary recovery copy in local storage until the IndexedDB write finishes. Room and sound preferences stay on the device. Clearing site data removes local saves.

## Test accounts on localhost

Use Node 22 and Java 21. Run the [Firebase emulators](https://firebase.google.com/docs/emulator-suite/connect_auth) in one terminal.

```sh
npm run emulators
```

Set `NEXT_PUBLIC_FIREBASE_EMULATORS=1` in `.env.local` before starting Next.js or building. Open **My progress → Test sign-in → Add new account**. Use fictional details. The demo project uses Authentication on port 9099 and Realtime Database on port 9000, both on loopback. Its account list and remote data are temporary. Restarting the emulators clears them.

A new account copies your guest profile if it has no saved table. Signing out returns to the separate guest table. Try a move, wait for **Synced**, then open the same URL in a private window and select that test account. Offline moves stay local until the connection returns. If two devices edit the same account, the newer table edit by device clock wins. Finish records merge by play ID. Reload to pick up a newer remote table.

## Pictures and attribution

The six car photos come from [Unsplash](https://unsplash.com/license). The other photos come from the [Wikimedia Commons API](https://commons.wikimedia.org/wiki/Special:ApiHelp/query%2Bimageinfo). [gallery.json](src/app/gallery.json) records the photographer, source file and license for each photo. Setup, peek and completion display the credits. Each cropped WebP, thumbnail and corresponding puzzle image is distributed under the license linked for that picture. The linked Commons file pages include original titles and attribution details.

To add a photo, crop it to 3∶2, export a 1536 × 1024 WebP and a matching 480 × 320 thumbnail in `public/gallery/`, then copy a photo entry in `src/app/gallery.json`. Set a unique title and file paths, an existing category, photographer, source URL, license name and license URL. Use a unique lowercase filename with letters, digits and hyphens. Nature photos include a `detail` rating of Easy, Medium or Hard, independent of piece rotation. Keep them in increasing order of visual complexity. Move retired pictures to [archive.json](src/app/archive.json) and keep their files so earlier saves and collections still open. Rebuild and run the gallery test. Only the selected puzzle needs the full image during normal play.

The Racing collection includes eight hand-picked 2026 Formula 1, MotoGP, endurance and rally photos. The date and series appear in setup. The four new panoramas are also from 2026. [Scene credits](src/atmosphere/credits.json) list the source, creator, capture date and license. Scene photos are cropped for panoramic display and retain their respective licenses.

## Table controls

Drag matching neighbours together, then move the group onto the matching outlines. Drag the table to pan. Pinch, scroll or double-tap to zoom.

- **Focus mode** or F expands the puzzle and hides the window, clock and controls. Phones open puzzles in Focus mode. In portrait, rotate for a wider view or tap **Got it** to keep playing upright. Use Esc or the top-right X to return. Active trays and the phone's shared-table button remain usable. The Challenge timer keeps running.
- Overlap pieces to build a pile. Pick up the top piece first.
- **Trays** opens a list of named trays. Create one and drag pieces or groups into the green strip. Drag them out to use them. Closing a tray keeps its contents.
- **Edges** collects unplaced border pieces, including any groups attached to them. Use the arrows to page through a tray.
- Tap the bottom-left photo to peek at the complete picture for four seconds. Toggle the board outlines in **How to play**.
- Drag any placed piece out of the frame, even after completion. Drag a loose group to move it together, or hold a piece for 0.4 seconds before dragging to lift it on its own.
- In **Hard** mode, tap or right-click to rotate a piece or group clockwise. On touch, hold a piece and twist with a second finger. Only upright groups snap into the board.

## Phone checks before deployment

1. Start **Golden Valley → 50 → Hard → Challenge**. Tap a piece to turn it, then drag it. Check that it settles on release and that the controls return to full opacity.
2. Tap **Edges**. Spread two fingers starting over a tray piece. The table should zoom with the piece still in its slot. Twist around a piece to turn it instead.
3. Rotate the phone with the tray open. Check the zoom level, page through the tray and close it. Reload to check the saved camera. **Fit table** recenters the puzzle.
4. Enable Reduce Motion in the device settings. Check the still window, immediate zoom and piece rotation. Test again with 1,000 pieces.

Use a trusted local development origin for physical phone tests. The Firebase demo connects to the browser device's loopback address. Use guest mode for network testing unless both emulator ports are forwarded to that device.

## Atmosphere and completion

Open **Scenes and sound** at the top right to switch between Seaside, Rainfall, Forest, City lights, Spring walk, Alpine snow, Aurora and Night bloom. The locally bundled panoramas have animated overlays. The system reduced-motion setting disables the moving layers, shine, animated drops and dialog transitions. During normal play the lower controls soften after five seconds and dim while a piece is held. Web Audio generates the ambience, fit click and finish chime locally. Ambient sound starts off and effects start on. A fit also gives a short vibration on supported devices.

After the final snap, the picture settles and the results open. **View puzzle** returns to the table and **Complete!** reopens the results.

## Play modes

**Relax** hides the clock and points, including at completion. Peeks are unlimited.

**Challenge** shows elapsed time from the first pickup. Hidden tabs pause the clock. Each drop that moves or rotates a piece or group counts as one move. The live score is ten points per placed piece. Finishing adds three bonuses.

- **Efficiency** awards five points per piece multiplied by the ratio of piece count to moves, capped at five points per piece and rounded to the nearest integer.
- **No peek** awards two points per piece if you never opened the full picture during play. Opening the same picture in the gallery also counts as a peek.
- **Streak** awards three points for every move after the first in the longest run of moves that each set a new high for placed pieces. Lifting and replacing the same piece cannot extend a streak.

## Daily puzzles and leaderboards

Choose **Daily puzzle** in the All gallery. The UTC day determines the picture and cut for everyone on this build. Choose any size and rotation. Both modes count toward the streak when finished by midnight UTC. Replays count once per day. Loading yesterday's table keeps its original date. **My progress → Awards** shows your current and best streaks plus six achievements.

Choose **Challenge** in setup to see the top five and your own rank. Regular boards rank by points, then fastest time. Daily boards rank by time, then points. Each combination of picture, size and rotation has its own board. On-time daily Challenges enter both boards. A player keeps one best result on each. Finish in Challenge to compare times with other players. With the emulators running, try the same daily settings using another fictional account in a private browser window.

Guests can read the rankings. Signing in syncs Challenge results, including those copied into a new account. Public board entries contain a Firebase user ID, score and elapsed milliseconds. The UI derives a nickname from the ID. Profiles remain private. Older saves without scores retain their personal best times. Rules check ownership, format, ranges and improvements. Scores and clocks are client-reported. Use trusted score verification before running a competitive event.

## Test

```sh
npm test
npm run build
npm run test:browser
```

With the emulators running and the build configured for local test accounts, run `NEXT_PUBLIC_FIREBASE_EMULATORS=1 npm run test:browser` to include the account tests. The daily test finishes the same puzzle under two accounts and checks time comparison, rankings and awards. The sync test copies guest progress, takes a browser offline, checks the synced table in a second browser and verifies sign-out. Other tests cover reloading after a group join, reopening a named tray, closing and reopening a tab, timer restoration and counting a completed puzzle once.

The Playwright suite needs Google Chrome with WebGL 2 and hardware acceleration. It starts or reuses the production server on port 3100. Restart any existing server after rebuilding. The suite decodes every picture and thumbnail, checks the UTC rollover, filters, modes and switching pictures, assembles all 50 pieces in Challenge, verifies the score with and without a peek, checks group placement, tray moves, lifting placed pieces, timed photo previews, rotation, pinch zoom, scene animation, sound switches and the finish screen, then runs a 1,000-piece benchmark. Screenshots go to `test-results/`.

Each benchmark drives continuous pointer or wheel events, warms up for half a second, then samples five seconds of animation frames with WebGL draw submissions. The console shows FPS, 95th percentile frame interval and intervals over 25 ms. The regression check requires over 55 FPS on the test machine. The goal is 60 FPS. Both viewport sizes use the host GPU. Physical Android performance requires separate device testing.

## Verified play and visits

The Worker build uses D1. The existing private Site requires ChatGPT sign-in. Standalone Cloudflare hosting supports Google sign-in with separate private tables, or owner-only access. Guests on guest-enabled builds may start three different pictures, then replay those pictures at any size. The server enforces this per guest cookie. Clearing cookies creates a new guest. Development without the Worker uses a browser-only limit.

**My progress → Moves** shows drops, rotations, edge collection and peeks for each session. Camera and pointer movements are excluded. IndexedDB queues moves during disconnections. The server assigns a game ID and seed, replays numbered moves and stores the first completion separately from the local save. Browser-only games from earlier builds stay local. Server times include breaks. Rapid sequences, repeated exact placements and implausibly fast finishes are flagged for review and excluded from verified scores. An automated player can imitate human play. Flags are signals for review.

**My progress → Visitors** is owner-only. It shows 30-day totals and up to 100 recent visits. Active time excludes hidden tabs and pauses after a minute without input. The report uses a player number, country when supplied, browser family, platform, device category, language and referral hostname. It omits raw IPs, raw user agents, email addresses and full referrer URLs. Global Privacy Control and Do Not Track suppress reporting. Older visits are removed on the next tracked visit. Player, game and move records are separate from visit retention.

## Cloudflare Workers Builds

Use the free plan with a D1 database named `pieceful`. Connect the GitHub repository to the `pieceful` Worker. Set the production branch to `develop`, disable preview branches, select Node 22.19 or newer, and set `D1_DATABASE_ID` as a build variable. Use `npm run ci` as the build command and `npm run deploy:cloudflare` as the deploy command. The build runs the tests, exports the UI and bundles the Worker. The deploy command checks the branch, applies D1 migrations, then publishes. Use a build token scoped to this account with Workers Scripts and D1 edit permissions.

### Puzzle Together

The Google-enabled Worker binds `ROOMS` to a SQLite Durable Object per shared table. D1 reserves the host and the first signed-in partner who accepts. The room orders moves, locks pickups and atomically saves the board and move log. Idle sockets can hibernate. Keep the SQLite migration in the Wrangler config when deploying on Workers Free. Quota exhaustion can interrupt play.

1. Pick a regular picture, size and rotation, then choose **Together → Start puzzle**. Play immediately. Use **Invite a friend** in the top left to share the link or QR code. Choose **Continue playing** to return to the same puzzle while your friend joins.
2. Join with a different Google account. Try dragging different pieces at once, sorting into trays and zooming independently. A third account should be refused.
3. Leave and return through **Gallery → Shared tables**. The last confirmed move should persist. Only one screen per account can control a given table at once. Co-op does not replace solo saves or submit leaderboard scores.

### Google sign-in for all players

Create a Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/clients) with an external audience and the exact HTTPS origin of the Worker under authorized JavaScript origins. Use the Google Identity Services popup with the default sign-in scopes. No client secret, billing account or redirect URI is needed by the Worker. Publish the Google sign-in app for external users.

Set `OWNER_EMAIL` to the owner's Gmail address and `GOOGLE_CLIENT_ID` to the web client ID in the Worker's production runtime variables. The Google configuration takes precedence over the owner key. Remove the old verifier after testing. Only the verified owner Gmail account can open Visitors and inherit the original private table. Other players use their Google subject identifier. Signed-out visitors see only the sign-in page. Use **My progress → Sign out** to revoke the current session. D1 stores only a hash of the random session token, the player identifier and the seven-day expiration. Expired sessions are removed during sign-in.

For Google brand verification, set the production runtime variable `GOOGLE_SITE_VERIFICATION` to the content value of the HTML tag from Search Console for the exact site URL. Keep it in place after verification so Google can recheck ownership.

### Owner-only deployment

For a private Worker without a billing account, set the encrypted production runtime variable `OWNER_KEY_HASH`. Generate a random owner key locally using the commands below. Store the key file outside the repository. Only paste the final digest into the dashboard. Open the Worker over HTTPS and enter the key from the file. The browser stores a bearer token in a secure HttpOnly cookie for seven days. The token remains valid on the server until you rotate the verifier. To revoke access, repeat with a fresh key file and replace the production variable.

```sh
umask 077
mkdir -p ~/.config/pieceful
keyfile=~/.config/pieceful/owner-key.txt
( set -C; openssl rand -base64 32 | tr '+/' '-_' | tr -d '=' > "$keyfile" ) &&
node -e "const h=s=>require('node:crypto').createHash('sha256').update(s).digest('hex'); console.log(h(h(require('node:fs').readFileSync(process.argv[1],'utf8').trim())))" "$keyfile"
```

If you already use Cloudflare Access, configure an owner-only policy and set runtime secrets `ACCESS_TEAM` (team slug), `ACCESS_AUD` (application audience) and `OWNER_EMAIL`. Setting `ACCESS_TEAM` disables key login. Both modes deny access by default. Keep the worker and database on free plans. Quota exhaustion can interrupt play or delay synchronization. The managed Site uses a separate D1 database, identity provider and release process.

## Serve a local or Firebase build

```sh
npm run build
npm start
```

Run the production server behind an HTTPS reverse proxy or use a Next.js host. For guest-only hosting, leave all Firebase settings unset. Keep the emulator flag off on public hosts. To enable real accounts later, configure [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), add the host to authorized domains, create a Realtime Database and apply [database.rules.json](database.rules.json) to the intended project. Each user may read and write only their own profile. Set these public web app values before building.

```sh
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_DATABASE_URL=...
```

Keep service account credentials out of the browser and repository.
