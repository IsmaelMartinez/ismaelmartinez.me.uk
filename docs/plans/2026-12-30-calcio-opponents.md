# CALCIO '90: the opponents

What the round on the ball and passing left: the other side bounced the ball between its players, the figures on the team sheet hardly showed, it never crossed, and the run got hard all at once.

**What was found.** Speed and defence were read by nothing in a match: with a rating of 1 or of 5, seeded matches came out goal for goal the same. And a CPU player decided what to do on the frame the ball reached him, so it was gone before anybody could be near him.

Measured with the scripted players against England, 300 matches a cell:

| | Before | Now |
| --- | --- | --- |
| Final: struck on within 0.35 s of coming (competent player) | 0.88 | 0.00 |
| Final: comes straight back to who gave it (competent player) | 0.32 | 0.02 |
| Final: passes to a spell on the ball | 2.24 | 0.64 |
| Crosses a match, England / Cameroon (d = 0.85) | 0.3 / not measured | 0.7 / 1.3 |

| Wins | Opener | Third | Semi | Final |
| --- | --- | --- | --- | --- |
| Beginner, before | 0.80 | 0.58 | 0.25 | 0.08 |
| Beginner, now | 0.77 | 0.48 | 0.30 | 0.14 |
| Competent, before | 0.98 | 0.99 | 0.86 | 0.72 |
| Competent, now | 0.99 | 0.97 | 0.94 | 0.68 |

- **The ratings count** (`ratings.ts`). Speed is legs, defence is the luck in a tackle and, for the CPU, how much its second man helps. Skill is also how soon a CPU player has a pass under control, how he goes round a man and how near his shots go to their mark.
- **The player is still never out-run nor out-tackled**, whoever plays whom, and no slide is a certainty: Italy's would have been in an opener.
- **A pass is brought under control** before it is given on, and seldom goes straight back; the kick goes to the man who was picked, where it used to look for one again. A shot may still be taken at once.
- **A man on the wing stays there and crosses** when there is somebody in the box, quick sides sooner than slow ones.
- **The run climbs in even steps**: the lean is 1, 0.85, 0.6, 0.5 and 0.25, where it was 1, 0.85, 0.7, 0.35 and 0.15. So a beginner's third match is harder than it was, and the semi and the final easier.

**Paid for in dribbling.** A CPU player who keeps the ball gets his shots away: in a plain final (no lean) it scored 1.1 goals where it had scored 0.6, and the best scripted player fell to 0.52 wins, under 7.2's floor of 0.55. So a CPU player goes round a man by 30 px and not by 46, which puts that at 0.58. It was 0.64 before the round, so the plain final is a little harder than it was.

**Tried and taken out: slower legs for the CPU.** They mended the final better, but against slower opponents running with the ball beats passing it: over 1,500 pairs at d = 0.65 a pass was worth 0.05 points a match and not 0.24. With the legs as they were it is 0.24 again.

**Goals straight from the kick-off are a little more common.** Over 3,000 kick-offs a cell, a beginner is a goal down within 400 ticks (under seven seconds) in 1.0 % of openers (0.8 % before), 2.9 % of third matches (2.5 %) and 10 % of finals (7 %). It comes from the first touch: a CPU player who keeps the ball no longer gives it away at once. Left as it is, since the beginner wins more finals than before all the same, and it is the first thing to look at if a final feels lost before it starts.

**Crossing costs a person what it did**: -0.03 points over the ladder on 1,800 pairs with the first version of this round, against -0.02 on 1,400 others before it. The gate read -0.07 on 600, so it plays 1,200, and leaves out the controls of matches in which nobody crossed, which are the same match.

What it leaves: a CPU side's skill can be seen in how it plays but hardly in the result (the same goal difference with a rating of 1 and of 5, within the noise), headers from crosses score seldom (one goal in six to twenty matches in a final), and nobody has played this on a phone yet.
