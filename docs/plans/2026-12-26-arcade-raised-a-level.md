# The arcade raised a level: seven cabinets, two passes (2026-12-26)

The owner's brief: take every game except the Grand Prix to a level where someone who does this for a living would be impressed; small faults count (one fake tree, fake water behind); treat the first finished version as a draft, have it criticised cold, and go round again. Critter Rescue was left out part way at his word, since he is on it himself. Art and motion only: no rule, seed, score, sound or string moved.

## What the owner said, and what it taught

Line Hold's first repaint gave stone, soil and grass an embossed grain. He called it "pretty awful": do better, or go back to the previous graphics and improve them. It went back, and was improved: the night field, the arcane towers, flat clean planes. The cold critique then found the same fault everywhere else it had been tried, so it came out of every cabinet. **The house style is clean flat shapes with a light side and a dark side. Texture is drawn as a few deliberate marks (a course line, a tuft, a leaf), never as noise laid over the lot.**

## By cabinet

- **Line Hold** (`art.ts`): all of its scenery, towers and marchers, out of `game.ts`. A stone colour for each order of tower, because neighbours in one grey fused. `enemySpot` spreads a column over the width of the road and starts it behind the arch; the rules still know only `progress`.
- **Tank Duel** (`vista.ts`, `backdrops.ts`, `soil.ts`): five new horizons, bedded soil, one big fossil a match, smoke that goes by shrinking.
- **Microcity** (`ground.ts`, `scene.ts`): one traced coastline (`traceCoast`) that cliffs, sand and foam all follow, square only where somebody has built up to it; hulls in the city's own projection; three shapes of ruin; pegs only round the hand that is placing.
- **Snake** (`creature.ts`, `scene.ts`): a head that reads from above, and a body with weight.
- **Cascade** (`scene.ts`): clean cut stone lit by the chain, roped falls, words above the stack rather than across it.
- **HOTFIX** (`render.ts`): rain that falls on the street rather than the screen, fire in lumps, a red edge for a knock instead of a red screen, a HUD as wide as its words.
- **CALCIO '90**: the title kerned by hand, the demo's prompt in the side panel, celebrations and nets.
- **PRIME TIME**: the host's sign on the back wall clear of the fight (behind the fight again when a boss's bar has the wall), a ring at the contestant's feet, paper-coloured money.

## Shared

`drawBlast` (`blast.ts`) is a pure picture of an explosion at an age; `drawPuff` (`puff.ts`) is the outlined cloud, tree crown and smoke; `createEffects` takes `sparks` and `floaterInk`; `relief.ts` holds the noise and pixel-bake helpers for soft washes of colour.

## Still weak

Microcity's toasts can stack over the south of the map. Two CALCIO players of one side still merge for a moment when they cross. HOTFIX's evening is a heavy blue. Nothing here has been seen on a real phone or a real GPU.

## The round after

The owner played it and named three things. The close-ups of CALCIO '90 were not good enough at either weight tried so far, Line Hold's marchers were stout people and not monsters, and Tank Duel's tanks looked like parts that did not join.

All three were drawn by hand in canvas calls, and that was the trouble: a figure of forty strokes has forty chances to come apart when it turns. They are modelled now, posed and photographed by `scripts/arcade/`. The tanks and the horde ship as picture sheets; the footballers ship as pixels that name their material, because their cabinet has to dress them in twelve kits and keep to the Mega Drive's colours.

Smaller things from the list of what was still weak: Microcity's notices stand in the sea and not across the south of the town, two men of one side who cross are drawn a step apart, and Cascade's score popups are over the ghost piece's outline. The bosses, the later studios, a full city and Line Hold's hover views were looked at and left as they were.
