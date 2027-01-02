# Testing Super Paddock

How the racing game at `/fun/grandprix/` (code in `src/games/grandprix/`) is tested, for whoever picks it up next. What each part must go on doing is in `AGENTS.md`; why it is built as it is, in [ADR 007](adr/007-super-paddock.md).

There are four ways of looking, and each finds what the others cannot:

1. **Tests** say that the rules hold. They run in CI.
2. **Careers driven by scripted hands** say how hard it is to win.
3. **Tools in a browser** say how the picture, the screens and the cost of a frame have changed.
4. **Playing it** finds what nobody thought of. Most of the worst faults were found by the owner in the first minutes.

## 1. Tests

```bash
npx vitest run tests/games/grandprix-fight.test.ts
```

There are about a hundred files, one to a subject (`grandprix-pitstop`, `-podium`, `-frames`, ...), and most need no browser: the rules are plain TypeScript, and the picture's sums (bones, cameras, the shaders' own lines) are worked out in numbers.

To run all of them, three side by side, which took from ten minutes to half an hour on four cores:

```bash
ls tests/games/grandprix*.test.ts | xargs -P 3 -I{} npx vitest run {} --testTimeout 240000 --hookTimeout 90000
```

- On a busy machine the long ones (`drill`, `racing`, `wayin`) run out of time. Run such a file again by itself before believing that it failed.
- Vitest hides `console.log` of a test that passes. Write figures to a file.
- A new slow file gets a line in `tests/balance.ts`.
- See a new test fail with the mend taken out, or it proves nothing.
- Times of a visit to the pits (`PERFECT`, `WAY` in `medals.ts`) follow every change to handling or to a lane; `grandprix-drill.test.ts` prints the new ones.

The drivers are in `tests/games/grandprix-policies.ts`:

- `lineDriver` follows the racing line. It is for proving that something can be done at all.
- `keyboardDriver` is late and presses keys as fingers do. It is for judging handling and difficulty.

Before a pull request, the same as CI does:

```bash
npm run lint && npm run build && npm run check-links && VERCEL_ENV=preview npx astro build --outDir dist-preview && npm run typecheck && npx vitest run tests/build
```

An old `dist-preview/` makes `tests/build` fail, so build both.

## 2. How hard it is

`scripts/grandprix/careers.js` drives whole careers with no browser, the level carried from race to race as the game does it:

```bash
node scripts/grandprix/careers.js
```

One season of quick hands on medium, in about half a minute. And the measurement to judge a level by, before and after a change (192 races, about three minutes):

```bash
node scripts/grandprix/careers.js hands=sharp seasons=3 seeds=11,12,15,16
```

Hard is `level=ace`. With `seeds=3,41,977,5003` and three seasons the tidy driver won 6% there, quick hands 1% and a thumb none; on medium they won 19%, 14% and 14%. With `toll=damage` a column says how many races something broke in.

In what it prints, `pro` is medium, "last two" is how often they came 15th or 16th, "leads held" is races won out of those led as the last lap began, and "level at the end" is the rivals' pace in each career's last race. Its header lists the hands (quick, late, a thumb, tidy, a learner, a beginner), the levels, wear and damage, laps and qualifying. It repeats the steps of `settle()` and `season()` in `game.ts`, so a change to how a level is carried there has to be made in it too. In the rain it drives with the braking and the stability help on, neither of which a new player has.

- One race proves nothing, and nor does one season: titles are won in the second and third. Take whole careers of three seasons, several seeds, before and after.
- Use late hands and a thumb as well as the tidy driver. A change may help one and ruin it for another.
- What medium was set to on 2027-01-01, in races won over three seasons without qualifying, three laps, no wear: quick hands 19 in a hundred (6, 20 and 31 by season), a thumb 15. Before round 14 it was 18 and 8.
- With a few careers of each kind, a few in a hundred either way is chance, and so is one title more or less.
- Everything that makes a rival quicker also makes up for a better car. If nobody wins titles any more, look at `GIVEN` and `IN_HAND` in `form.ts` first.

## 3. In a browser

None of these is in CI. They need `playwright-core`, if it is not there already (`npm i --no-save playwright-core`, but not where `node_modules` is a link to another checkout's), and a Chromium (`/opt/pw-browsers/chromium` unless `CHROMIUM=` says otherwise). They draw in software, so a circuit takes half a minute to load. Each says in its header how to start it.

On a machine with a graphics card, put `CARD=metal` (a Mac) or `CARD=vulkan` (Linux) before `film.js` or `framecost.js`, and they draw on that, still without a window. It is quicker, and it shows faults that software hides: black dots on the crew's overalls came from a shader that took a root of less than nought, and only a real card left them.

| Tool | Says |
| --- | --- |
| `drive.js` | whether the whole game runs in Chromium, WebKit (what Safari is made of) or Firefox: title, race and results through the real screens, how long the frames took, and every error |
| `film.js` | pictures on one sheet: a pit stop at the moments asked for, or a stretch of road frame by frame with a figure for flicker, and `BAD DOTS` where a shader gave no number |
| `framecost.js` | draws, triangles, memory and the page's own time for a frame, on the grid, at speed, in a stop and on the podium |
| `hudcover.js` | how much of the picture the instruments cover, and what is cut off |
| `menuspots.js` | whether the buttons and words of every menu are where they should be |
| `sights.js` | with `STALE=1`, whether the phone's lists of what can be seen still know the circuits |
| `loadcost.js` | what making a circuit ready costs |
| `portraits.js` | the small pictures of the cars, made again after a change to one |

All in `scripts/grandprix/`. The first three start their own server and take another checkout of the repository as a last argument, to put before beside now:

```bash
git worktree add ../before origin/main
```

```bash
node scripts/grandprix/film.js '{"circuit":"monza","quality":"low","size":[844,390],"from":1200,"speed":80,"frames":5}' /tmp/film ../before
```

```bash
node scripts/grandprix/framecost.js monza ../before
```

A pit stop with a broken nose:

```bash
node scripts/grandprix/film.js '{"circuit":"montmelo","broken":{"frontWing":0},"moments":[{"in":40},{"stop":0.5},{"stop":2},{"stop":4},{"left":0.6},{"out":1}]}' /tmp/film
```

A race in Safari's engine, on a phone's screen, to the results:

```bash
node scripts/grandprix/drive.js /tmp/drive '{"browser":"webkit","circuit":"monza","laps":1,"size":[390,844],"dpr":2,"touch":true,"flag":true}'
```

WebKit and Firefox come with `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright-core install webkit firefox`. Without that variable it throws out every other browser in Playwright's folder, whoever put it there.

The others want a server started first. Each has a port of its own in its header. To start one, use it and stop it:

```bash
node node_modules/vite/bin/vite.js --config scripts/grandprix/hudcover/vite.config.mjs --port 5198 --strictPort & SERVER=$!
sleep 3; kill -0 $SERVER && node scripts/grandprix/hudcover.js http://localhost:5198/ /tmp/hud; kill $SERVER
```

That one takes two or three minutes, three sizes at a time, and says little until the end. `kill -0` asks whether the server is really up: `--strictPort` stops it where the port is taken, and the tool would then look at whatever else answers there. Start the server this way and not with `npx vite`: killing `npx` leaves the server running, and the next tool then looks at the old game without a word.

Two identical films differ by about 0.01 in their flicker, so a difference of a tenth is one. Remove the checkout when done: `git worktree remove ../before`.

Traps met more than once:

- **A tool may be looking at another copy of the game.** If a port is taken, Vite goes to the next one or stops, and the old server goes on answering. Use `--strictPort` and read what it says.
- **Flicker is not always a fault.** Film the same stretch at twice the sharpness and brought down again (`"dpr":2,"finer":2`). If that flickers as much, it is real detail going by, and nothing is to be mended. So it was with what was left at Monaco and Adelaide on `high`.
- **Flicker cannot be seen in a still.** Take consecutive frames at speed, the same place before and after. Most of it comes from things thinner than a dot, and most of it only on `low`.
- **Times on a shared machine say nothing within a fifth**, and double when it is busy. Draws, triangles and bytes come out the same every time, so judge by those, and compare times by turns in one run.
- **A faster frame may be an empty one.** Keep a picture beside each figure.
- **Software drawing is not a graphics card.** It shows what is drawn, and not how fast a phone draws it.

## 4. Playing it

- On the site's own page, `npm run dev` and `/en/fun/grandprix/`.
- As a folder of plain files, which is also how it is shared for trying out before a release:

```bash
npx vite build --config scripts/grandprix/standalone/vite.config.mjs --outDir /tmp/paddock --emptyOutDir
```

- Through the real screens by machine: `initGrandPrix(root, strings, pilot)` takes a driver in place of the keyboard.

Always look at: 844x390 and 390x844 as a phone on `low`, and 1280x720; dry and wet; a circuit in a town (Monaco) and one among trees (Spa); a season begun on an older save; and each option switched off, since off has to mean off.

What has gone wrong before, and is worth a look after any large change:

| Look at | Because once |
| --- | --- |
| Both mirrors, with a car on each side | left and right were swapped |
| The car from outside, in films too | nobody was driving it |
| Driving into the pits at Monaco and Montmeló | the way in went under a fence |
| A season with tyre wear and damage off | tyres still wore |
| A wing change from start to finish | the crew stood still and then threw it on |
| The phone's screen in the middle of a race | messages lay over the road |
| The results on the smallest phone | the last lines were under the buttons |

## Working through a round

What worked, for anything larger than a mend:

1. Keep a build of the version before, to compare with.
2. Give each subject its own branch and its own files.
3. Join them, and run every test.
4. Have it reviewed by somebody who did not make it, from three sides: the picture, the phone, the racing. They measure against the version before. This found something real every time.
5. Mend, run everything again, merge, and look at the live page.

## Never tried

A real phone, Safari itself (its engine has been, on a Mac), a gamepad, and listening to the sound. A few minutes of any of these is worth more than another round of the above.
