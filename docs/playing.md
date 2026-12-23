# Playing Pieceful

[Open the game](https://pieceful.muhsenkhasheii.workers.dev/) · [Start a shared table](../README.md#play-together) · [Back to the project](../README.md)

For a first puzzle, choose **50 pieces**, **Easy · upright** and **Relax**. For a longer game, choose up to **1,000 pieces** and turn on **Hard · rotated**. The Easy, Medium and Hard labels in the Nature gallery describe image detail. You can still play any of those pictures with upright pieces.

The Racing collection features eight photos from the 2026 season across Formula 1, MotoGP, endurance racing and rally. Pick a photo to see the series, date and photographer.

## Controls

| Action | How to do it |
| --- | --- |
| Join pieces | Drag matching neighbors together. A loose group moves as one. Drop it near its outline to snap it into the board. |
| Separate a piece | Hold it for about 0.4 seconds before dragging. You can also lift a placed piece directly from the board, even after finishing. |
| Rotate in Hard mode | Tap or right-click to turn a piece or group clockwise. On touchscreens, hold it with one finger and twist with another. Only upright groups fit the board. |
| Pan and zoom | Drag empty wood to pan. Scroll, pinch, double-tap or use **+** and **−** to zoom. **Fit table** brings everything back into view. |
| Check the reference | Tap the photo at the bottom left for four seconds. Change **Show piece outlines** in **How to play**. |
| Hide controls | Use **Focus** or press **F**. Use **Esc** or the top-right **×** to return. The Challenge clock keeps running. **Full screen** is available on supported browsers. |

## Sort without losing pieces

- **Edges** collects unplaced border pieces, along with any groups attached to them. Use the arrows to page through the tray.
- **Trays** lets you create a named tray. Try a name like “Sky” or “Windows.” Drag pieces and groups into the green strip and pull them back out to play. Closing a tray keeps its contents.
- To make a pile, overlap loose pieces. Pick up the top piece first.

## Playing on a phone

Phones open puzzles in Focus mode. Turn the phone sideways for more space, or tap **Got it** to stay in portrait. Exit Focus to open a tray, change settings or visit the gallery. Open trays and the phone’s shared-table button remain available in Focus.

![Phone in landscape with the controls hidden and the Amalfi Coast puzzle spread across the table](screenshots/focus.webp)

## Scenes and sound

Select the current scene at the top right to open **Scenes and sound**. Choose Seaside, Rainfall, Forest, City lights, Spring walk, Alpine snow, Aurora or Night bloom.

![Scene picker showing eight window views and separate switches for ambient sound and sound effects](screenshots/scenes.webp)

Ambient sound starts off. Sound effects start on, with a click when pieces fit and a chime at completion. Supported devices also vibrate briefly. The browser generates audio locally. Enable reduced motion on your device to stop moving scenery, animated drops, shine and dialog transitions.

## Challenge scoring

The on-screen clock starts on the first pickup and pauses when the tab is hidden. Moving or rotating a piece or group counts as one move per drop. You earn **10 points per placed piece**, plus three bonuses when you finish.

| Bonus | Calculation |
| --- | --- |
| Efficiency | Five points per piece multiplied by pieces divided by moves. Cap the multiplier at 1 and round the bonus to the nearest point. |
| No peek | Two points per piece if you never preview the picture. Opening the same picture in the gallery during play also counts as a peek. |
| Streak | Three points for each move after the first in your longest run of consecutive moves that each set a new high for placed pieces. Lifting and replacing a piece cannot extend the streak. |

For example, finishing 50 pieces in 60 moves with no peeks and a best streak of 8 earns **829 points** (500 + 208 + 100 + 21).

**Relax** hides the clock and points, including at completion. Both solo modes count for the daily puzzle. Finish before midnight UTC to earn that day’s credit. Replays count once per day. Yesterday’s unfinished puzzle keeps its original date, so finishing it today adds it to your collection without extending the streak.

## Saves and progress

Pieceful automatically saves one solo table per profile in the current browser, including groups, rotations, trays, camera, outlines and timing. Return on the same browser and device to resume. **Starting a new solo puzzle replaces the current table.** Clearing site data removes local saves and any unsent moves.

When you finish, choose **View puzzle** to admire the picture, **Complete!** to reopen the results or **New puzzle** to browse. Reassembling the same cut keeps the original finish.

Open **My progress** to check your totals and suggested next size. All sizes stay available.

- **Collection** shows finished pictures and the sizes you have solved.
- **Best times** separates records by picture, size, rotation and mode.
- **Moves** lists drops, rotations, edge collection and peeks by session. Panning and zooming stay out of the log.
- **Awards** shows your current and longest daily streaks and these six achievements.

| Award | How to earn it |
| --- | --- |
| First fit | Finish a puzzle. |
| Morning ritual | Finish a daily puzzle on its UTC day. |
| Three in a row | Finish daily puzzles on three consecutive UTC days. |
| From memory | Finish a Challenge without a peek. |
| A new angle | Finish a puzzle with rotation enabled. |
| Patience | Finish at least 500 pieces in one puzzle. |

## Online play

The [live game](https://pieceful.muhsenkhasheii.workers.dev/) requires Google sign-in. It records moves and verifies solo finishes on the server. Server times include breaks, so they can differ from the visible clock. If you lose your connection during solo play, the browser queues moves. Reconnect to confirm them. Check **My progress → Moves** for the result. Finishes flagged for review are unranked.

[Shared tables](../README.md#play-together) save the last confirmed board online. Either player can continue while the other is away. Only one screen per account can control a given shared table at once. Your partner sees your play and tray names, but your Google profile stays private.

**Leaderboard offline** is expected on the live Worker and on local builds without Firebase. On [Firebase builds](deployment.md#firebase), guests can see the top five and signed-in players can see their rank and share results under a nickname. Regular boards rank by points, then time. Daily boards rank by time, then points. An on-time daily Challenge enters both. Each board keeps one best result per player for that picture, size and rotation.

On a shared device, use **My progress → Sign out** when you finish. See the [privacy policy](https://pieceful.muhsenkhasheii.workers.dev/privacy) for what the game stores.
