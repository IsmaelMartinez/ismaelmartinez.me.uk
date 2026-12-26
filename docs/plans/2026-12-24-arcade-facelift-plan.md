# Arcade facelift: brighter, and richer in small detail

The owner's brief, 2026-12-24: every game gets a facelift, the small details
matter, it should look brighter and carry more detail, with a plan for each
game and then rounds of playing, judging and improving.

## What playing all nine showed

Every live cabinet was played in a real browser under the stepped, seeded clock
(real keys and clicks) and photographed through a run.

- **Eight of the nine are set at night.** Tank Duel, Critter Rescue, Cascade,
  Microcity and Line Hold share one navy starfield; Snake is a near-black
  checkerboard; PRIME TIME and HOTFIX are charcoal and slate. Only CALCIO '90
  is bright. Seen side by side they read as one dark game.
- **The scenes are empty.** Large flat fills, very small actors, and little that
  moves unless the player moves it.
- **The first thing a player saw was a black box.** An 80% black blurred scrim
  hid the cabinet's own art on every start and result screen, and in Tank Duel
  and Critter Rescue the Play button was cut off by the frame, on desktop too.

## Rules for the round

1. Art only. No rule, balance number, score, input, string or seed-dependent
   draw changes. Decorative randomness comes from `hash01`, never `Math.random`,
   so a seeded run plays out exactly as it did.
2. Bright by default. Daylight and saturated colour are the norm; a dark scene
   has to earn it.
3. Readability first. Whatever the player must see (their own character, a
   threat, a shell, the piece in hand) stands out from the richer background.
4. Something is always alive: clouds, water, flags, grass, a crowd.
   Decorative motion stops under `prefers-reduced-motion`.
5. Static content is baked (`createStaticLayer`), so detail costs nothing per
   frame. The shared engine helpers stay the required channel.
6. Played, not just looked at: at least three rounds of play, photograph,
   criticise, fix, on a desktop and a phone frame.

## Shared chrome

The scrim becomes a light veil and the words sit on their own card
(`arcade.css`), so the scene shows on every start and result screen. Each
cabinet makes sure its start button is on screen without scrolling.

## Per cabinet

### Tank Duel
Night sky, one flat dark hillside for five arenas, tanks 25 px wide.
- A place and a time of day per arena: summer hills, a red desert canyon, a
  sunset mesa, snowy ridges, a stormy bunker coast.
- Layered distant scenery, sun and clouds that drift with the wind (wind the
  player can see), and soil in section: turf, strata, stones, buried things.
- Scorched crater rims, tanks with wheels, tracks, hatch and exhaust, fuller
  explosions, muzzle flash and smoke, per-weapon shells.

### Snake
A near-black board with one small snake on it.
- A sunlit garden: mown two-tone lawn, flowers, clover, a hedge or fence edge.
- The five arena rungs each look like a new part of the garden.
- A snake with a pattern, a tapered tail, eyes that look at the apple, a
  tongue, and a bulge as an apple goes down. Butterflies overhead.

### Cascade
A dark well with dead space under two small panels.
- A waterfall scene behind the well, changing with each band of three levels,
  as the tune already does.
- A different surface per piece colour, lit frame, landing dust, a sweep on a
  cleared row, a splash that grows with the chain, and the empty column used.

### Microcity
A grid of near-black tiles in a black void; the city is a small dark patch.
- Daylight: grass, sandy shores, moving water with boats, an edge to the land.
- Seasons that follow the month counter.
- Buildings with roofs, windows, gardens and signs that differ by level and
  tile; traffic, birds, cloud shadows. Emoji stand-ins replaced with drawings.

### CALCIO '90
The best of them, but plain: players without detail, empty surrounds.
- Within its framebuffer, palette ladder and bitmap font: better player
  sprites, a stadium round the pitch (boards, dugouts, photographers, flags),
  a crowd that reacts, goal nets that move, worn turf, ball shadow.
- Flags on the team grid and a title screen worth the name.

### PRIME TIME
Good figures on a charcoal floor.
- Lit television studios: bright glossy floors, a different set per studio,
  spotlights, audience and cameras round the walls, signs that work.
- More confetti, sparks and prizes; the figures keep their generated sprites.

### Critter Rescue
The same night sky on all 25 levels; critters are 15 px blobs.
- A daylight world per act: meadow, desert, ice, and a castle at sunset.
- Terrain with grass, roots, fossils and gems; a hatch and an exit with
  character; critters with faces, hair and a tool in hand for each skill.

### HOTFIX
Rich in content, but slate on slate, and the player is hard to find.
- Sun: warm stone, coloured roofs, long shadows, blue harbour.
- Two halves that look like two places; trees, awnings, terraces, laundry,
  boats, shop signs; cars and people with more character; a clear player.

### Line Hold
A dark field in a void, with small towers and tiny marchers.
- A sunlit valley with a river, fields, a mill and distant hills.
- Towers that visibly grow with each level, marchers with a walk and gear, a
  keep that shows its damage, a portal that wakes up as a wave comes.

## Second round, 2026-12-25: every cabinet played again

Each cabinet was played afresh on the merged build, with seeds the first round had not used, at desktop and phone width. Tank Duel, Microcity and Critter Rescue needed nothing. The other six each had one thing that only shows in play:

- **Snake:** the points for an apple were printed over the snake's own face, at the moment the next turn is chosen. They now land beside the head, across the way it is going.
- **Cascade:** the pools stayed lit from the last chain through a plain clear that followed it, so they claimed a multiplier that was not there. A plain clear puts them out.
- **CALCIO '90:** full time listed three goals a side whatever the score. The row now counts the rest (`+1`).
- **PRIME TIME:** kills land together and their sums printed on top of each other. A new one goes above a fresh one.
- **HOTFIX:** a good shift spends more than half its length after dark, under a flat purple wash that greyed the town. The evening is lighter and multiplied over the street, so the colours stay.
- **Line Hold:** late waves walked as one heap. Marchers keep to three files and are drawn nearest last. The road is one tile wide, so a wave of twenty is still a crowd.

Scores, seeds and outcomes were compared before and after with the same scripted play and did not move.

## Third round, 2026-12-25: the owner's verdict

- **Line Hold went back.** The owner found the previous style much better, so its art, page and tests are the pre-facelift ones, and the second round's marcher files went with it. The section above is kept as a record, not as something still to do.
- **CALCIO '90:** the large figures (title, penalties, celebrations, winners) had small heads, wide blocks for bodies and short legs. They are redrawn on one shared skeleton six heads tall. The players on the pitch were good and are untouched.
- **PRIME TIME:** every figure was built from shaded ellipses and looked inflated. The sprite rig now draws straight-edged planes in flat tones with an ink outline, and the audience is drawn in whole pixels to match.
- **HOTFIX:** the ground between the buildings was mostly blank. It has wheel tracks, lane arrows, bus stops, paid bays, drains, cracks, tactile paving, chalk, leaves, picnics, mosaics and dock numbers; the cars have trim and luggage; people have dogs, shopping, phones and coffee; and there are pigeons, ducks, butterflies, blown leaves and a cable car.
