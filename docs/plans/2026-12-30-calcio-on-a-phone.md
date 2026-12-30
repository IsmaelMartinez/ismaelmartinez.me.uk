# CALCIO '90 on a phone

The owner: "put the playability on the phone first." Six reviewers and a browser playing as five phones had found this:

| Phone | Picture before | Now |
| --- | --- | --- |
| 390 x 664, upright | 320 x 224, SHOOT and PASS cut by the fold | 389 x 461, players a third larger, everything on the screen |
| 375 x 553, upright | 320 x 224, no control on the screen at kick-off | 372 x 350 |
| 750 x 342, on its side | 320 x 224, its foot cut off | 427 x 299 |
| 667 x 331, on its side | 160 x 112 | 362 x 322 |
| 844 x 390, on its side | 427 x 299 in full screen | 533 x 373 |

What was done:

- **The match takes the shape of its box** (`tallPicture` in `render.ts`): a whole multiple still, but as wide and as tall a piece of the ground as fits, with the HUD in a strip along the top. The rules know nothing of it.
- **Start opens it over the whole screen** on a touch device, once a visit, so whoever closes it is taken at their word.
- **Two thumbs** (`thumbs.ts`): the left half of the cabinet is the stick and it follows the thumb; a button is had by a thumb beside it, and one rolled into the next presses the next; the page cannot scroll away in play.
- **A finger on the team grid opens that side**, and NO means no. Both used to be "go on".
- **Results wait for whoever is still pressing**: the whistle is left on the pitch, a result ignores presses for a moment, and the last picture of a run stands before the initials are asked for.
- **A run that is over reaches the board** however early the page is left.
- **A press held across the whistle no longer takes the first penalty**, and a game that is left pauses itself.

Left for the next round, all of it measured already: a pass with nobody in the stick's direction goes to nobody (about half of a beginner's), a man standing still on the ball is hardly ever tackled, one's own keeper cannot be used, the camera shows less ahead of a runner than behind him, and nothing shows how long a shot has been held.

Nobody has tried it on a real phone yet; all of this is Chromium pretending to be one.
