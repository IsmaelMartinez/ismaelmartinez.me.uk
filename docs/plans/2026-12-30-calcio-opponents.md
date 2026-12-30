# CALCIO '90: the opponents

What the round on the ball and passing left: the other side bounced the ball between its players, the figures on the team sheet hardly showed, it never crossed, and the run got hard all at once.

**What was found.** Speed and defence were read by nothing in a match: with a rating of 1 or of 5, seeded matches came out goal for goal the same. And a CPU player decided what to do on the frame the ball reached him, so it was gone before anybody could be near him.

Measured with the scripted players against England, 300 matches a cell:

| | Before | Now |
| --- | --- | --- |
| Final: struck on within 0.35 s of coming (competent player) | 0.88 | 0.00 |
| Final: given straight back to who gave it | 0.32 | 0.06 |
| Final: passes to a spell on the ball | 2.24 | 0.65 |
| Crosses a match, England / Cameroon (d = 0.85) | 0.3 / not measured | 0.7 / 1.5 |

| Wins | Opener | Third | Semi | Final |
| --- | --- | --- | --- | --- |
| Beginner, before | 0.80 | 0.58 | 0.25 | 0.08 |
| Beginner, now | 0.74 | 0.46 | 0.33 | 0.13 |
| Competent, before | 0.98 | 0.99 | 0.86 | 0.72 |
| Competent, now | 1.00 | 0.96 | 0.93 | 0.70 |

- **The ratings count** (`ratings.ts`). Speed is legs, defence is the luck in a tackle and, for the CPU, how much its second man helps. Skill is also how soon a CPU player has a pass under control, how he goes round a man and how near his shots go to their mark.
- **The player is still never out-run nor out-tackled**, whoever plays whom, and no slide is a certainty: Italy's would have been in an opener.
- **A pass is brought under control** before it is given on, and seldom goes straight back. A shot may still be taken at once.
- **A man on the wing stays there and crosses** when there is somebody in the box, quick sides sooner than slow ones.
- **The run climbs in even steps**: the lean is 1, 0.85, 0.6, 0.5 and 0.25, where it was 1, 0.85, 0.7, 0.35 and 0.15. So a beginner's third match is harder than it was, and the semi and the final easier.

What it leaves: a CPU side's skill can be seen in how it plays but hardly in the result (-1.22 goals a match with a rating of 1 and -1.28 with 5, within the noise), headers from crosses score seldom (about one goal in seven matches), and nobody has played this on a phone yet.
