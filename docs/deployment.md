# Deploying Pieceful

[Project overview](../README.md) · [Local development and testing](../CONTRIBUTING.md) · [Player guide](playing.md)

Choose a build based on where players will save their games. The Worker and Firebase builds use different account systems. The Worker build does not load the Firebase client.

| Build | Command | Features |
| --- | --- | --- |
| [Local or guest](#guest-build) | `npm run build` | Browser saves, three distinct guest pictures and unlimited replays |
| [Firebase](#firebase) | `npm run build` with Firebase settings | Guest play, optional Google accounts, solo sync and public leaderboards |
| [Cloudflare Worker](#cloudflare-workers-builds) | `npm run build:worker` | Server verification, D1 history, owner reports and, with Google sign-in, two-player rooms |

## Cloudflare Workers Builds

The [build script](../scripts/worker.mjs) packages a Next.js static export in `dist/client` and the Worker in `dist/server`. Run `npm run ci` to test and build without publishing.

1. Create a D1 database named `pieceful` and a Worker named `pieceful`. Connect your GitHub repository to Workers Builds.
2. Select `develop` as the production branch, disable preview builds, use Node.js 22.19 or later and set the build variable `D1_DATABASE_ID` to the database UUID.
3. Set the build command to `npm run ci` and the deploy command to `npm run deploy:cloudflare`. Scope the build token to Workers Scripts and D1 edit permissions for the target account.
4. Choose [Google sign-in](#google-sign-in-for-all-players) or [owner-only access](#owner-only-deployment) and configure the runtime variables below. An unconfigured standalone Worker denies access.

**Deployment changes the remote database.** The [deploy script](../scripts/cloudflare.mjs) checks `WORKERS_CI_BRANCH`, generates `dist/wrangler.json`, applies [D1 migrations](../drizzle) to the remote database and publishes the Worker. Review migrations before merging to `develop`.

### Google sign-in for all players

Create a Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/clients) with an external audience and the exact HTTPS origin of the Worker under authorized JavaScript origins. Use the Google Identity Services popup with the default sign-in scopes. No client secret, billing account or redirect URI is needed by the Worker. Publish the Google sign-in app for external users.

Set `OWNER_EMAIL` to the owner's Gmail address and `GOOGLE_CLIENT_ID` to the web client ID in the Worker's production runtime variables. The Google configuration takes precedence over the owner key. Remove the old verifier after testing. Only the verified owner Gmail account can open Visitors and inherit the original private table. Other players use their Google subject identifier. Signed-out visitors can access the sign-in page, privacy policy and terms. Use **My progress → Sign out** to revoke the current session. Each D1 session record contains a hash of the random session token, the player identifier and the seven-day expiration. Expired sessions are removed during sign-in.

For Google brand verification, set the production runtime variable `GOOGLE_SITE_VERIFICATION` to the content value of the HTML tag from Search Console for the exact site URL. Keep it in place after verification so Google can recheck ownership.

### Puzzle Together

The Google-enabled Worker binds `ROOMS` to a SQLite Durable Object per shared table. D1 reserves the host and the first signed-in partner who accepts. The room orders moves, locks pickups and atomically saves the board and move log. Idle sockets can hibernate. Keep the SQLite migration in the Wrangler config when deploying on Workers Free. Quota exhaustion can interrupt play.

1. Pick a regular picture, size and rotation, then choose **Together → Start puzzle**. Play immediately. Use **Invite a friend** in the top left to share the link or QR code. Choose **Continue playing** to return to the same puzzle while your friend joins.
2. Join with a different Google account. Try dragging different pieces at once, sorting into trays and zooming independently. A third account should be refused.
3. Leave and return through **Gallery → Shared tables**. The last confirmed move should persist. Only one screen per account can control a given table at once. Co-op does not replace solo saves or submit leaderboard scores.

### Owner-only deployment

For a private Worker without a billing account, set the encrypted production runtime variable `OWNER_KEY_HASH`. Generate a random owner key locally using the commands below. Store the key file outside the repository. Only paste the final digest into the dashboard. Open the Worker over HTTPS and enter the key from the file. The browser stores a bearer token in a secure HttpOnly cookie for seven days. The token remains valid on the server until you rotate the verifier. To revoke access, repeat with a fresh key file and replace the production variable.

```sh
umask 077
mkdir -p ~/.config/pieceful
keyfile=~/.config/pieceful/owner-key.txt
( set -C; openssl rand -base64 32 | tr '+/' '-_' | tr -d '=' > "$keyfile" ) &&
node -e "const h=s=>require('node:crypto').createHash('sha256').update(s).digest('hex'); console.log(h(h(require('node:fs').readFileSync(process.argv[1],'utf8').trim())))" "$keyfile"
```

If you already use Cloudflare Access, configure an owner-only policy and set runtime secrets `ACCESS_TEAM` (team slug), `ACCESS_AUD` (application audience) and `OWNER_EMAIL`. Setting `ACCESS_TEAM` disables key login. Both modes deny access by default. Quota exhaustion can interrupt play or delay synchronization.

## Verified play and visits

**My progress → Moves** shows drops, rotations, edge collection and peeks for each session. Camera and pointer movements are excluded. IndexedDB queues moves during disconnections. The server assigns a game ID and seed, replays numbered moves and stores the first completion separately from the local save. Browser-only games from earlier builds stay local. Server times include breaks. Rapid sequences, repeated exact placements and implausibly fast finishes are flagged for review and excluded from verified scores. An automated player can imitate human play. Flags are signals for review.

**My progress → Visitors** is owner-only. It shows 30-day totals and up to 100 recent visits. Active time excludes hidden tabs and pauses after a minute without input. The report uses a player number, country when supplied, browser family, platform, device category, language and referral hostname. It omits raw IPs, raw user agents, email addresses and full referrer URLs. Global Privacy Control and Do Not Track suppress reporting. Older visits are removed on the next tracked visit. Player, game and move records are separate from visit retention.

## Guest build

Leave the Firebase variables and `NEXT_PUBLIC_LEDGER` unset. Run the production server behind an HTTPS reverse proxy or use a Next.js host.

```sh
npm run build
npm start
```

IndexedDB stores the picture, random cut, rotations, groups, layer order, placed pieces, named trays, tray page, camera, outline setting and timing and scoring data. Saves happen after drops, tray changes and settled camera moves. The timer also saves every five seconds during visible play. Leaving the page pauses the clock and makes a temporary recovery copy in local storage until the IndexedDB write finishes. Room and sound preferences stay on the device. Clearing site data removes local saves.

Guest-enabled Workers enforce the three-picture limit per guest cookie. A new cookie creates a new guest. The managed Site uses a separate D1 database, ChatGPT sign-in and release process.

## Firebase

Configure [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), add the host to authorized domains, create a Realtime Database and apply [database.rules.json](../database.rules.json) to the intended project. Each user may read and write only their own profile. Set these public web app values in the build environment or in `.env.local` before building.

```sh
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_DATABASE_URL=...
```

Keep service account credentials out of the browser and repository.

Build and serve as for the guest build. Keep the emulator flag off on public hosts. Use the [emulator instructions](../CONTRIBUTING.md#firebase-emulators) to test locally.

A new account copies your guest profile if the account has no saved table or history. Signing out returns to the separate guest table. Try a move, wait for **Synced**, then open the same URL in a private window and select the same account. Offline moves stay local until the connection returns. If two devices edit the same account, the newer table edit by device clock wins. Finish records merge by play ID. Reload to pick up a newer remote table.

Guests can read the rankings. Signing in syncs Challenge results, including those copied into a new account. Public board entries contain a Firebase user ID, score and elapsed milliseconds. The UI derives a nickname from the ID. Profiles remain private. Older saves without scores retain their personal best times. Rules check ownership, format, ranges and improvements. Scores and clocks are client-reported. Use trusted score verification before running a competitive event.
