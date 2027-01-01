/**
 * What the people in the stands do. Each of them is one of twelve that `scripts/grandprix/crowd.py` has taken in twenty poses,
 * and which pose it is now comes out of their seat's own number, the clock and how much goes on in front of them, all of it in
 * the shader (`crowd` in `materials.ts`): nobody is told anything, and nothing is kept. `mood.ts` says how much goes on, and
 * `aloft.ts` is what they hold up. A stand is made of blocks of some hundred and sixty (`BLOCK`), and each block has a programme
 * of its own: that is what gives a stand shapes to look at, where a thousand people each on their own are an even buzz.
 */
import { DRIVERS, TEAM_IDS } from '../teams';
import { AISLE, ROWS } from './seats';

/** The sheet, in its own dots: how many people, poses to each, pictures across, how wide and how tall a sitting one and a standing one are, and metres to a picture. After the people come as many pictures again as there is room for (`EXTRA`). */
export const SHEET = { people: 12, poses: 20, across: 32, wide: 128, low: 160, tall: 224, w: 4096, h: 1536, span: 1.1, high: 2.2 } as const;

/** The poses by number: ten sitting, then ten on their feet. */
export const POSE = { ahead: 0, left: 1, right: 2, own: 3, open: 4, shut: 5, rise: 6, chat: 7, fold: 8, call: 9, stand: 10, standLeft: 11, standRight: 12, half: 13, up: 14, upLeft: 15, upRight: 16, standOwn: 17, standOpen: 18, standShut: 19 } as const;
/** Those who do one thing only, counted on from there: eight sitting from 20 and eight on their feet from 30. */
export const EXTRA = { asleep: 20, drum: 21, beat: 22, horn: 23, grief: 24, bored: 25, read: 26, gasp: 27, down: 30, downon: 31, climb: 32, climbon: 33, tray: 34, trayon: 35, despair: 36, woe: 37 } as const;
const P = (name: keyof typeof POSE | keyof typeof EXTRA): string => `${name in POSE ? POSE[name as keyof typeof POSE] : EXTRA[name as keyof typeof EXTRA]}.0`;

/** How many places something goes on at, and how many waves there may be. */
export const HOTS = 4;
export const WAVES = 2;
/** What makes a whole stand start: in the third number of `shock` the seconds since, in the fourth which of these. */
export const SHOCK = { none: 0, gasp: 1, roar: 2, groan: 3, applause: 4, laugh: 5 } as const;

/** How much goes on at a place and to which side of whoever looks at the stand, for the seats and for the flags. */
export const NEAR = /* glsl */ `
  // hot: where on the map, how much, and how many metres it carries. wave: where one began, how far it has come, and how many join in; course: which way it goes and how far it can.
  // mood: how stirred they all are, and how much of a feast it is. party: where that began, how far the news of it has got, and the feast that goes round with the player. shock: where, seconds since, and which.
  uniform vec4 hot[${HOTS}]; uniform vec4 wave[${WAVES}]; uniform vec4 course[${WAVES}]; uniform vec2 mood; uniform vec4 party; uniform vec4 shock; uniform float clock;
  // What is there for them to see, on which side, and how much of a feast it is.
  vec3 near(vec2 p, vec2 right) {
    float most = 0.0, way = 0.0;
    for (int k = 0; k < ${HOTS}; k++) {
      vec2 to = hot[k].xy - p;
      float far_ = length(to), much = hot[k].z * max(0.0, 1.0 - far_ / hot[k].w);
      if (much > most) { most = much; way = dot(to, right) / max(far_, 1.0); }
    }
    float fest = mood.y * clamp((party.z - distance(p, party.xy)) / 15.0, 0.0, 1.0);
    return vec3(most, way, max(fest, party.w * clamp(1.4 - distance(p, hot[0].xy) / 100.0, 0.0, 1.0)));
  }
  // From nought to one in the seconds after they have heard who has won: what goes on from there on never goes back.
  float afterwards(vec2 p) { return clamp((party.z - distance(p, party.xy)) / 1200.0, 0.0, 1.0); }
  // Metres since a wave came by, less than nought where none has, and how many join in it there.
  vec2 waved(vec2 p) {
    vec2 it = vec2(-1.0, 0.0);
    for (int k = 0; k < ${WAVES}; k++) {
      vec2 to = p - wave[k].xy;
      float along = dot(to, course[k].xy), gone = wave[k].z - along;
      if (gone > 0.0 && gone < 11.0 && along > -9.0 && along < course[k].z && abs(dot(to, vec2(-course[k].y, course[k].x))) < 45.0) it = vec2(gone, wave[k].w);
    }
    return it;
  }
  // What has just happened as far as \`p\` knows, and for how long they have known. \`lot\` makes the edge of it ragged.
  vec2 shaken(vec2 p, float lot) {
    float far_ = distance(p, shock.xy), since = shock.z - far_ / 220.0;
    return far_ < 190.0 - 90.0 * lot && since > 0.0 ? vec2(shock.w, since) : vec2(0.0);
  }`;

/**
 * What somebody does: the pose, how far they lean over to a side (metres to a metre), how far off the ground they are, less than
 * nought for the share by which they are down in their knees, and how far their arms go with it.
 * `base` is how stirred everybody is and `came` what is there to be seen, `way` where, and `fest` how much of a feast it is;
 * `gone` the metres since a wave came by (less than nought: none has) and `joins` how many go with it, `jolt` what has just happened
 * (`SHOCK`) and `since` how long ago. `lot` is theirs for good, `group` belongs to the four that came together and `block` to all
 * who sit within `off` metres of the middle of theirs. `calm` is 1 from too far off to follow quick hands.
 * Plain numbers throughout, because `tests/games/grandprix-crowd.test.ts` runs these lines as well.
 */
export const ACTS = /* glsl */ `
  // From nought to one and back in a second's time or so, for each of them at a pace of their own.
  float turn(float t) { return t - floor(t); }
  float dice(float a, float b) { return turn(sin(a * 12.9898 + b * 78.233) * 43758.5453); }
  // How long a block does one thing, in seconds, and how likely it is to do anything together.
  float spell(float blockA) { return 6.0 + 8.0 * blockA; }
  float unity(float heat, float fest) { return min(0.92, 0.05 + 1.15 * fest + 1.1 * max(0.0, heat - 0.55)); }
  // One when a block does something together just now and nought when it does not, for those too far off to be told apart.
  float astir(float heat, float fest, float blockA, float blockB) {
    float q = clock / spell(blockA) + blockB * 37.0, n = floor(q), f = q - n;
    return step(dice(n, blockA * 91.0 + blockB * 13.0), unity(heat, fest)) * step(dice(n + 0.5, blockB * 57.0 + blockA * 29.0), 0.88) * min(1.0, min(f, 1.0 - f) * 5.0);
  }
  vec4 acts(float base, float came, float way, float fest, float gone, float joins, float jolt, float since, float lotA, float lotB, float lotC, float lotD, float groupA, float groupB, float blockA, float blockB, float off, float calm) {
    // Who gets up for little and who for hardly anything, and nobody is of the same mind all afternoon; nor is a block.
    float slow = clock * (0.05 + 0.09 * lotB) + lotC * 40.0;
    float heat = base + came + 0.08 * (1.0 - fest) * sin(clock * (0.07 + 0.06 * blockA) + blockB * 40.0);
    float s = heat - 0.20 - 0.66 * lotA + 0.07 * sin(slow * 2.0) + 0.05 * sin(slow * 5.3);
    // A roar has everybody up, and something gone wrong nearly all.
    float stay = jolt == 2.0 ? 3.0 + 3.0 * lotB : jolt == 1.0 || jolt == 3.0 ? (lotA < 0.8 ? 1.6 + 1.6 * lotB : 0.0) : 0.0;
    if (since < stay) s = max(s, since < 0.10 + 0.15 * lotC || since > stay - 0.2 ? 0.02 : jolt == 2.0 ? 0.55 - 0.1 * since : 0.05);
    // One thing after another, each for as long as they please: a few seconds on the seat, less on their feet.
    float up_ = step(0.0, s);
    float pace = (0.10 + 0.13 * lotB) * (1.0 + 0.9 * up_);
    float c = clock * pace + lotC * 61.0 + lotD * 17.0, n = floor(c), f = c - n;
    float now = dice(n, lotC * 91.0 + lotA * 13.0), then_ = dice(n + 0.5, lotD * 57.0 + lotB * 29.0);
    // Seconds from either end of it, where arms are on their way.
    float edge = min(f, 1.0 - f) / pace;
    // Hands that go to and fro, for a few claps at a time.
    float beat = clock * (1.9 + 0.9 * lotD) + lotC * 7.0, claps = step(0.45, turn(beat)) * (1.0 - calm) + calm + step(0.5, turn(clock * 0.21 + lotA * 9.0));
    float seen = step(0.10 + 0.12 * lotD, came) * step(0.28, abs(way)), side = step(0.0, way);
    float pose = ${P('ahead')}, lean = 0.0, lift = 0.0, arms = 0.0;
    // They sing and sway together where there is something to sing about, the whole four alike.
    float sway = sin(clock * (1.5 + 0.7 * groupA) + groupB * 6.28);
    if (s < 0.0) {
      if (now < 0.30) pose = ${P('ahead')};
      else if (now < 0.41) pose = ${P('left')};
      else if (now < 0.52) pose = ${P('right')};
      else if (now < 0.66) pose = edge < 0.13 ? ${P('shut')} : ${P('own')};
      else if (now < 0.77) pose = ${P('chat')};
      else if (now < 0.89) pose = ${P('fold')};
      else if (now < 0.94) pose = heat > 0.15 ? (edge < 0.13 ? ${P('shut')} : ${P('call')}) : ${P('fold')};
      // Up to stretch their legs for a moment, or to let somebody by.
      else pose = edge < 0.16 ? ${P('rise')} : ${P('stand')};
      if (then_ < heat * 1.1 - 0.16 || (jolt == 4.0 && since < 3.0 + 3.0 * lotB && lotD < 0.75)) pose = claps > 0.5 ? ${P('shut')} : ${P('open')};
      // Everybody's head goes with the cars.
      if (seen > 0.5 && now < 0.94) pose = side > 0.5 ? ${P('right')} : ${P('left')};
      if (s > -0.035) pose = ${P('rise')};
      lean = 0.018 * sin(slow * 9.0);
    } else {
      float eager = s + 0.75 * fest;
      pose = ${P('stand')};
      lean = 0.03 * sin(slow * 11.0);
      if (then_ < min(0.84, 0.16 + 1.1 * eager)) {
        float cycle = clock * (0.55 + 0.35 * lotD) + lotB * 5.0;
        // Arms in the air stay there and go to and fro.
        if (now < 0.26) { pose = lotD < 0.25 ? ${P('upLeft')} : lotD < 0.5 ? ${P('upRight')} : ${P('up')}; arms = 0.13 * sin(cycle * 6.283); }
        else if (now < 0.47) { pose = ${P('standOwn')}; lean = 0.09 * sway * min(1.0, edge * 2.0); }
        else if (now < 0.60) { pose = turn(cycle) < 0.4 ? ${P('half')} : ${P('up')}; lift = 0.05 * abs(sin(cycle * 3.142)); }
        else if (now < 0.86) pose = claps > 0.5 ? ${P('standShut')} : ${P('standOpen')};
        else { pose = ${P('up')}; lift = 0.09 * max(0.0, sin(beat * 6.283)); }
        if (edge < 0.15 && (now < 0.60 || now >= 0.86)) pose = ${P('half')};
      }
      if (jolt == 4.0 && since < 3.0 + 3.0 * lotB && lotD < 0.75) pose = claps > 0.5 ? ${P('standShut')} : ${P('standOpen')};
      if (seen > 0.5 && then_ > min(0.55, 0.8 * eager)) pose = side > 0.5 ? ${P('standRight')} : ${P('standLeft')};
      if (s < 0.035) { pose = ${P('rise')}; lift = 0.0; lean = 0.0; arms = 0.0; }
    }
    // What the block does, for the three in five who go along: it begins in the middle and runs outward, and nobody is quite in time.
    float long_ = spell(blockA), q_ = clock / long_ + blockB * 37.0, nth = floor(q_), late = off / 9.0 + 0.05 + 0.2 * lotB;
    float t = (q_ - nth) * long_ - late, left_ = long_ - 0.5 * lotD - t - late, ends = min(t, left_), along = unity(heat, fest) - dice(nth, blockA * 91.0 + blockB * 13.0);
    // Whoever begins or stops because of what goes on, and not because it is time, gets up and sits down like anybody else.
    ends = min(ends, along * 8.0);
    if (ends > 0.0 && jolt != 1.0 && jolt != 2.0 && jolt != 3.0 && turn(lotA * 7.3 + lotC * 5.1) < 0.62) {
      float what = dice(nth + 0.5, blockB * 57.0 + blockA * 29.0), did = pose, soon = clock - late;
      if (what < 0.27) {
        // Jumping: off the ground for the longer part of it and down in their knees for the rest, leaning at the top.
        float b = turn(soon * (1.75 + 0.45 * blockA)), air = b < 0.62 ? sin(b * 5.067) : 0.0;
        pose = lotD < 0.16 ? ${P('upLeft')} : lotD < 0.32 ? ${P('upRight')} : ${P('up')};
        lift = b < 0.62 ? 0.2 * air : -0.055 * sin((b - 0.62) * 8.267);
        lean = 0.05 * sway * air * air; arms = 0.07 * sway;
      } else if (what < 0.48) {
        // Swaying, with a scarf or with bare arms, all the one way and all the other.
        float w = sin(soon * (1.35 + 0.5 * blockA) + blockB * 6.28);
        pose = lotC < 0.45 ? ${P('standOwn')} : ${P('up')}; lean = 0.10 * w; arms = 0.15 * w; lift = 0.0;
      } else if (what < 0.62) {
        // Clapping, slowly and then faster and faster, and everything in the air at the end of it.
        pose = left_ < 1.22 ? ${P('up')} : left_ < 1.4 ? ${P('half')} : calm > 0.5 || turn(1.1 * t + 0.07 * t * t) > 0.42 ? ${P('standShut')} : ${P('standOpen')};
        lift = left_ < 1.22 ? 0.12 * abs(sin(left_ * 5.0)) : 0.0;
      } else if (what < 0.75) {
        // Arms out for a long breath, and up all at once.
        float b = turn(soon / (3.4 + 1.2 * blockA));
        pose = b < 0.58 ? ${P('half')} : ${P('up')};
        lift = b < 0.58 ? 0.0 : 0.16 * max(0.0, sin((b - 0.58) * 15.0)) * (1.0 - b);
      } else if (what < 0.88) {
        // A roar that dies away.
        ends = min(ends, 1.5 + 4.0 * lotC - t);
        if (ends > 0.0) { pose = ${P('up')}; arms = 0.1 * sin(soon * 5.0 + lotC * 6.0); lift = 0.0; }
      } else if (s > 0.0) {
        // And a rest, for which some sit down.
        pose = lotC < 0.42 ? (ends < 0.25 ? ${P('rise')} : lotD < 0.5 ? ${P('ahead')} : ${P('own')}) : ${P('stand')};
        lift = 0.0; arms = 0.0;
      }
      if (what < 0.88 && ends > 0.0) {
        if (s < 0.0 && ends < 0.22) { pose = ${P('rise')}; lift = 0.0; lean = 0.0; arms = 0.0; }
        else if (ends < 0.38 && pose >= ${P('up')} && pose <= ${P('standOwn')} && (did < ${P('half')} || did > ${P('standOwn')})) { pose = ${P('half')}; lift = 0.0; }
      }
    }
    // The wave: up, arms in the air, and down again, for whoever feels like it.
    if (gone > 0.0 && gone < 11.0 && lotD < joins) {
      float v = min(gone / 2.4, (11.0 - gone) / 4.2) - 0.25 * lotB;
      if (v > 0.12) { pose = v < 0.34 ? (s < 0.0 ? ${P('rise')} : ${P('stand')}) : v < 0.62 ? ${P('half')} : ${P('up')}; lift = 0.0; lean = 0.0; arms = 0.0; }
    }
    // Something has gone wrong down there: nobody moves for a second, some with their hands to their heads.
    if ((jolt == 1.0 || jolt == 3.0) && since < 1.5 + 1.5 * lotB && s >= 0.035) {
      pose = since < 0.22 + 0.2 * lotC && pose != ${P('stand')} ? ${P('half')} : lotD < 0.55 ? (lotC < 0.5 ? ${P('despair')} : ${P('woe')}) : seen > 0.5 ? (side > 0.5 ? ${P('standRight')} : ${P('standLeft')}) : ${P('stand')};
      lift = 0.0; lean = 0.0; arms = 0.0;
    }
    // And something to shout for: everybody's arms are up at once, and come down one after another.
    if (jolt == 2.0 && s >= 0.035 && since > 0.25 * lotC && since < 1.5 + 3.5 * lotB && lotC < 0.85) {
      pose = since < 0.25 * lotC + 0.2 || since > 1.35 + 3.5 * lotB ? ${P('half')} : lotD < 0.2 ? ${P('upLeft')} : lotD < 0.4 ? ${P('upRight')} : ${P('up')};
      arms = 0.08 * sin(clock * (4.0 + 2.0 * lotD) + lotA * 6.0); lift = lotA < 0.5 && since < 2.5 ? 0.14 * abs(sin(clock * (5.0 + lotD) + lotB * 6.0)) : 0.0; lean = 0.0;
    }
    if (calm > 0.5) lift = 0.0;
    return vec4(pose, lean, lift, arms);
  }`;

// ---- blocks, clubs and gangways --------------------------------------------------

/** Rows to a block; along it a block goes from one gangway to the next. */
export const BLOCK = 8;
/** One block in this many belongs to a club: in its team's colours, with flags, a banner and three drums. */
const CLUBS = 0.2;
/** Those who have a club, as in the order of the drivers: everybody's team is the one they had when they were last asked. */
const FANS = DRIVERS.map((d, k) => ({ driver: d.id, team: TEAM_IDS[k >> 1] }));
export const TEAMS_CHEERED = FANS.length >> 1;

/** The dice of the shader (`draw` in `materials.ts`), four of them. */
export function draw(x: number, y: number): [number, number, number, number] {
  const f = (v: number): number => v - Math.floor(v);
  let [a, b, c] = [f(x * 0.1031), f(y * 0.103), f(x * 0.0973)];
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  [a, b, c] = [a + d, b + d, c + d];
  return [f((a + b) * c), f((a + c) * b), f((b + c) * a), f((c + a) * b)];
}
/** The numbers of a block, the same for whoever sits in it and for whatever is held up there: `row` with its stand's number in it. */
export const BLOCKS = /* glsl */ `
  vec4 blockOf(vec2 id) { float row = mod(id.y, ${ROWS}.0), of = floor(id.y / ${ROWS}.0); return draw(vec2(floor(id.x / ${AISLE}.0) * 1.3 + of * 3.7 + 17.0, floor(row / ${BLOCK}.0) * 5.1 + of * 0.91 + 23.0)); }
  // Which team a block shouts for, from nought, or less than that.
  float clubOf(vec4 block) { return block.z < ${CLUBS.toFixed(2)} ? floor(block.w * ${TEAMS_CHEERED}.0) : -1.0; }`;
/** The same for whoever builds the stands. Close to where it changes the card may see it the other way, so nobody is there. */
export function clubAt(u: number, row: number): number {
  const of = Math.floor(row / ROWS);
  const [, , z, w] = draw(Math.floor(u / AISLE) * 1.3 + of * 3.7 + 17, Math.floor((row - of * ROWS) / BLOCK) * 5.1 + of * 0.91 + 23);
  const [k, in_] = [Math.floor(w * TEAMS_CHEERED), (w * TEAMS_CHEERED) % 1];
  return z < CLUBS - 0.01 && in_ > 0.03 && in_ < 0.97 ? k : -1;
}
