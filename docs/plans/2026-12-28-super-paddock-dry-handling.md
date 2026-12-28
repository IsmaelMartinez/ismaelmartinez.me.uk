# Super Paddock: a dry road that holds

Built 2026-12-28. The owner's words, in short: the car slides a lot, it cannot be controlled well with the keyboard, and a dry road drives as if it were wet. The controls themselves are right. The present feel can stay for the rain; the dry should be stiffer. Pit stops were another session's work and are left alone.

## What was wrong

A key is all or nothing, so with arrow keys every bend is taken at the limit. The car was measured there by pressing a key for 1.2 seconds at a held speed and letting it go, on a flat road.

| | Dry, before | Wet | Dry, now |
| --- | --- | --- | --- |
| Turns beyond what it settles at (30 to 75 m/s) | up to 114% | up to 315% | up to 23% |
| Whips back the other way on release | up to 0.77 rad/s | up to 0.62 rad/s | up to 0.25 rad/s |
| Worst slide, full gas, 25 to 80 m/s | 3 to 7° | 7 to 9° | 1.3 to 1.6° |
| Worst slide, side to side with stabs at the brake | 9 to 11° | 10 to 12° | 1.5 to 2.4° |
| Time to turn in (nine tenths), 45 m/s, full gas | 0.14 s | 0.13 s | 0.18 s |

Dry and wet had the same fault, so they felt alike. There were two causes, both in `stepBody`:

- **Nothing settled the car short of a slide.** The front wheels trail along with the car's own movement, which keeps a key's worth of steering at any speed but takes away the front axle's share of the damping. What damping the code added began only once the rear tyres were past their peak, which is after the player has felt it.
- **The rear axle had hardly more to give than the front.** It had 9% in hand, and full throttle out of a slow corner used more than that, so gas and a held key were a slide by themselves.

## What was changed

`FIRM` in `src/games/grandprix/car.ts`, all of it on a dry road only:

- `rear` (0.13): the rear axle holds that much more of its share. Cornering speed stays, because the front axle sets it.
- `settle` (5 per second): turning that is not the turning of the car's path is taken out all the time, not only in a slide.
- `grass` (0.35): dry grass and gravel keep about a third of both. A trip across it is still a slide of 25 to 70°, but a shallower one: over the laps below it halves the walls hit and takes out the last of the spins. It does not make a trip shorter. One of ten seconds or more is under a third as common as it was (15 in 64 laps, not 52), because the car leaves the road less often, and the longest is still over 20 seconds.

What did not move is proved bit for bit against the old file: whole laps in the wet with the help on and off, and driving and braking in a straight line in the dry. `lateralGrip`, `brakeForce` and `speedProfile` are untouched, so rivals, medals and qualifying times are measured as before.

## People at a keyboard

`keyboardDriver` in `tests/games/grandprix-policies.ts` drives as a person does: 0.16 to 0.25 seconds late, in presses of 70 to 110 ms, never lifting for a slide. The driver the tests already had changes its mind thirty times a second, which hid all of this: it laps as quickly as it did, to within a percent or so. Four such people over all sixteen circuits, dry:

| | Before | Now |
| --- | --- | --- |
| Lap, against the car's perfect one | 1.61 | 1.20 |
| Time off the road | 30.8% | 8.8% |
| Time on the road sliding more than 4° | 13.3% | 0.7% |
| Spins a lap | 0.7 | 0 |
| Walls hit a lap | 6.5 | 0.6 |

Two of them in three-lap dry races from the back of the grid, at five circuits: before, last in every race, rookies included. Now they win every one against rookies, finish between 6th and 16th against pros, and between 14th and 16th against aces. The rivals' level goes on following the player from there (`form.ts`).

These are the second set of figures. The first had the driver see the road late with its hands but not with its feet, which a review of #549 caught. The spikes below, and what `grass` does for walls and spins above, were measured with that first driver.

## Tried and left out

| Spike | Why not |
| --- | --- |
| Winding the steering on faster (9 or 13 a second, not 6.4) | Fewer trips off in the corners, but ordinary 100 ms taps strayed one and a half to two times as far on a straight at 9, and two to three times at 13. |
| A wheel that starts slowly and speeds up while held | The same bargain in another form. |
| Slower steering | Later into the bend, and the slide stays. |
| No steering past the tyre's peak on a full key | No difference that could be measured. |
| Power costing the rear tyres less | Nothing left for it to mend once the rear axle holds more. |
| Braking costing the front tyres less in a turn | No difference: the trips off did not come from braking. |
| Tyres that peak sooner | Small on top of the other two. |
| `settle` at 7 to 12 | Hardly better to drive, and it held the nose against a tyre wall that a knock should turn it away from. |

## What others do

Read in their source, not at second hand:

- [Advanced Gamepad Assist](https://github.com/adam10603/AC-Advanced-Gamepad-Assist) for Assetto Corsa and [VDrift](https://github.com/VDrift/vdrift) turn a held key into a share of the front tyre's best slip rather than an angle, which this game already did. The first also damps the car's turning at all times, and its author names a wobble on letting go as what happens without that.
- [TORCS](https://github.com/fmirus/torcs-1.3.7) and [Speed Dreams](https://github.com/argos-research/speed-dreams) wind the wheel on at 1.25 to 2.6 a second and let it back faster. This game's 6.4 to 3.5 is quicker than those, so slow keys were not the trouble.
- [Godot Easy Vehicle Physics](https://github.com/DAShoe1/Godot-Easy-Vehicle-Physics) has its steadying aids strong on tarmac and off on dirt and grass, the split used here.

Pirelli puts the change to rain tyres at 110 to 120% of a dry lap (a search extract; the page could not be opened from here). The perfect laps here are 112 to 119% in the wet, so grip in the rain was right already.

## How to check it again

`tests/games/grandprix-handling.test.ts`: "a key held and let go" measures the press, the release and the abuse, and pins where the car goes in the rain; "in ordinary hands" laps four circuits as somebody at a keyboard. Sixteen of those tests fail on the car as it was, and taking out any one of the three parts, or letting them into the rain, fails some.

The people are a model and not a player. If the car now feels too tame, lower `settle` first, then `rear`; if the rain should be kinder too, that is a separate decision, because these same people spin about ten times a lap in it.
