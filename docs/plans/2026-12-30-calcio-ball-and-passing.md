# CALCIO '90: the ball and passing

The owner: "start the next round on the ball and passing." The buttons stay as they were on the 1990 machine; what changed is what they do for somebody who is not good yet. Measured with the scripted players, 120 matches a cell, before and after:

| Match | Beginner's passes that arrive | Beginner wins | Competent player wins |
| --- | --- | --- | --- |
| Opener | 0.40 to 0.59 | 0.72 to 0.77 | 0.97 to 0.99 |
| Group | 0.38 to 0.52 | 0.51 to 0.58 | 0.99 to 0.98 |
| Semi | 0.39 to 0.55 | 0.30 to 0.28 | 0.92 to 0.93 |
| Final | 0.34 to 0.49 | 0.07 to 0.07 | 0.66 to 0.71 |

- **A pass finds a man.** The man in front is chosen as before. When there is nobody within 35 degrees of the stick, a person's pass goes to whoever is nearest to where it points, up to 75 degrees off and 260 px away.
- **The man it would find wears a ring of dots**, or a mark at the edge of the picture when he is out of it.
- **Your keeper is yours while he has the ball.** The stick turns him, C rolls it to the man with the dots (along the ground: thrown high it went over whoever ran to meet it), A and B kick long that way, turned in as far as it takes to stay on the pitch (a goal kick as well: aimed at a corner of the picture, either used to go out every time). He keeps it for two seconds instead of 1.2 and then clears it by himself. He never throws by himself: that was measured, and doubled the goals a beginner let in.
- **Standing on the ball is no refuge.** After 0.7 s without moving a man can be robbed from any side. In the opener somebody standing still kept it for 6 s in the middle case and now keeps it for 1.5.
- **The camera looks ahead of a runner.** The goal was in the picture for 23 of 100 of a beginner's shots and is for 37, with the picture swinging from side to side no more often than it did.
- **The ring fills with the strength of a held shot.** In the opener it starts more than half full, because a tap there is already hit that hard.
- **GOAL! leaves after 1.6 s** and gives the picture to the celebration.

And two things left over from the phone round: a page left in a pause at the final whistle goes on when it comes back, and a touch that the browser takes away is no press, whether or not the game had begun to read it. A shot held into a pause is not taken by coming back either.

Tried and taken out: no help for a shot after a pass completed while the other side is still lining up (`DEFENCE_SET`). Over 700 paired matches at d = 0.65 it took what passing is worth to a good player from 0.23 points a match to 0.16.

Left for a round on the opponents: they bounce the ball between them, their speed and defence ratings hardly show, crosses, and how steeply the run gets harder.
