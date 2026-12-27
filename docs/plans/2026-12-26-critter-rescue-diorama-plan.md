# Critter Rescue as a hand-made miniature (2026-12-26)

The owner asked for this one cabinet to be drawn at the level of somebody who does
it for a living. The 2026-12-24 facelift had made it bright, but with everything
drawn in canvas calls: flat shapes, one texture, and a backdrop that repeated.

## What it is now

A miniature you could pick up: four landscapes modelled in metres and seen from a
hilltop, ground with real relief, and critters with fur, boots and tools. It is
pre-rendered, the way the genre did it in the nineties, and lit and composed in the
browser so that digging still works a cell at a time.

It is art only. No rule, level, score, input, string or seed moved.

## How it is made

`scripts/critters/` renders everything (not in CI). It needs
`pip install bpy numpy scipy pillow`, and the trees come from `species.py` beside them.

| Script | Makes |
| --- | --- |
| `crowd.py <out>` | every frame of every critter pose |
| `ground.py <out> <act>` | rock, the surface strip and the underside strip, with their light |
| `land.py <out> <act>` | the panorama, its water mask, and the spots that move |
| `props.py <out> crate steel hazard plank sails door{0..3} plants{0..3} wall{0..3}` | doors, plants, crates, steel, planks, cave walls, mill sails |
| `air.py <out>` | skies, clouds and the blast, in numpy alone |
| `pack.py <crowd> <ground> <land> <props> <air>` | all of `src/games/lemmings/assets/`, `sheet.ts` and `marks.ts` |

`SS` is pixels to a level unit and `SAMPLES` the light samples: 2 and 10 for a
preview, 4 and 24 or more for what ships. Run no more than two landscapes at once,
as four together ran out of 15 GB of memory.

## Decisions worth keeping

- **The canvas is always 1280 x 800**, four pixels to a level unit, whatever the
  screen (`ratio` in `setupHiDpiCanvas`), so that the art is never scaled twice.
- **Panoramas are 480 units wide and a level sees 320 of them** (`VIEWS` in
  `scene.ts`), so an act's levels do not share one picture. It needs an entry for
  the longest act's every level: a missing one drew nothing at all.
- **The ground is composed at run time** from the rendered sheets. The edge light
  comes from blurring which cells are solid, so a fresh hole is lit like an
  authored edge, and only the cells round a change are redrawn.
- **The surface underfoot is the brightest band of the ground** and the backdrop
  keeps off that value: the near snowfield is blue for this reason.
- **The sun's path on the bay is painted, not rendered** (`glitter` in `pack.py`).
  Two attempts with a lamp gave a solid bar of light.
- Until the pictures arrive, or if they never do, the level is drawn in flat
  colour and can be played.
