# ADR 006: Two Casks and I Don't Know Why, how it is made and how it was improved

Date: 2027-01-01

## Status

Accepted

## Context

Chapter one of a point-and-click adventure was built between 2026-12-28 and 2027-01-01 (`src/games/casks/`), first from a written plan and then in twenty rounds of playing it and mending what was found. What it is and how far it has got is in [the plan](../plans/2026-12-28-two-casks-chapter-one.md). The rules for each part of the code are in `AGENTS.md`. This records the choices a second chapter would start from, and what the rounds taught about working this way.

## Decision

**The rules know nothing of the page.** Everything a player can do is answered with a list of beats, each a line or a change, which the game plays one at a time and a test plays all at once. That is what lets a test finish the chapter from hundreds of random wanderings.

**A line waits for a click**, always. Timed lines went too fast for the owner, and no single time suits three languages.

**Nobody can get stuck.** Nothing a puzzle needs can run out, the weather goes round in one circle, and a hint is always there, worked out from where the player is.

**The pictures are drawn by code, in hard-edged pixels**, with no curves or gradients. Every person with a name has a drawing of their own. Smoother shortcuts were sent back each time.

**The music and the sounds are recordings** with open licences (CC BY 4.0 and CC0). The synthesised ones were the part the owner liked least. The credit under the game is a condition of the music's licence.

**Jokes are written in each language and never translated.** The private ones are for the owner to supply, and are left empty until then.

**It is public as work in progress** (2027-01-01, the owner's decision the same day this was written; until then it was on previews only). It stands last on the arcade's floor under a ribbon that says so, outside the unlock chain, and it keeps no score.

## What the rounds taught

- **Good marks from testers do not mean that it works.** The testers were AI agents, and they gave it eight or nine out of ten and finished it every time. The owner then got stuck at dinner, because pressing Paco with the plate in hand did nothing. The testers knew which verb was wanted and never tried the obvious thing. So for every step there is now a test that the obvious ways of doing it work (`casks-obvious.test.ts`), and a new puzzle needs the same.
- **Mend the kind of fault and not the one fault.** The plate led to every item and every step being checked, and a line that was untrue once led to `casks-anyhow.test.ts`, which looks for such lines over two hundred wanderings.
- **Try it with a real pointer, on a phone as well.** The first mend for the plate passed its tests and still missed Paco's face, because he is drawn higher when he sits. Where a thing is drawn and where it is pressed have to come from one number.
- **Sound needs ears.** Levels, clicks and fades can be measured, but the owner heard the crackle in the pub, and no measurement had called it a fault. It came from a sound made of many small sharp noises. Nobody has listened to the final version yet.
- **The owner's short remarks were worth more than a round of testing.** Rounds are good at finishing and polishing. They did not find the biggest faults: the stiff people, the synthesised music, the missing hints and the plate.
- **More is not always better.** The later rounds did most good by cutting: shorter goodbyes, a shorter middle and fewer repeated lines.

## Consequences

- A second chapter can reuse the rules, the drawing, the sound and the tests, and needs mostly places, people and lines.
- Each joke costs three times the writing, and somebody who speaks the language should read it.
- Random wanderings find dead ends and untrue lines. They cannot say whether it is funny or clear, so play by somebody who did not help to make it is still needed before the ribbon comes off.

## Still open

All of it is the owner's to decide or do:

- whether the pub still crackles;
- the private jokes;
- a play by somebody new to it;
- when the "Work in progress" ribbon comes off;
- a chapter two, of which nothing is written.
