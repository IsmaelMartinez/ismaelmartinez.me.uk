/**
 * The surfaces. All of them are three.js's own physically based materials with
 * a few lines spliced in, so light, shadow and reflection stay consistent and
 * only the pattern of each surface is ours.
 */
import * as THREE from 'three';
import { flagSheet, flown, homeOf } from './aloft';
import { ACTS, BLOCK, BLOCKS, EXTRA, NEAR, SHEET, TEAMS_CHEERED } from './crowd';
import { createMood, moodOf, type Mood } from './mood';
import { AISLE, BANK as GRASS, GAP, PITCH, ROWS, SHEET as ROOFING, STEPS, TALL } from './seats';
import { LAID } from '../pits';
export { LAID };
import { audience } from './stands';
import type { ShineUniforms } from './shine';
import type { Assets } from './assets';
import type { CircuitDef } from '../circuits';
import { BOX, boxAt, LANE_HALF, MIDDLE, SWING } from '../pits';
import { TEAM_IDS, TEAMS } from '../teams';
import { DRYING, GIRTH, MEANDER, PUDDLE, RIPPLES } from '../track';
import { BALD, type Trackside } from '../trackside';
import type { SkyRig } from './sky';
import { RELIEF, THICKEST } from './skyline';
import { RAILS } from './barriers';
import { LAMPLIGHT } from './build';
import { lacquered, noTube, SHADED, type Lacquer, type Tube } from './finish';
import { painted as handed } from './slim';
import { squashShot } from './squash';

/** The world-space sheet the ground reads: red gravel, green tarmac, blue sunlight. */
export interface GroundMap {
  texture: THREE.Texture;
  /** x0, z0, 1/width, 1/depth. */
  box: THREE.Vector4;
  /** What grows or is built there: root of the colour, and how much of it shows. */
  cover: THREE.Texture;
  coverBox: THREE.Vector4;
  /** Height of the ground as drawn, and of the water by it, one texel to a corner of its mesh. */
  shore: THREE.DataTexture;
  /** x0, z0, texels to a metre. */
  shoreBox: THREE.Vector4;
  /** How far out from a quay, in towns (`harbour.ts`), and the box it covers. */
  quay: { value: THREE.Texture | null };
  quayBox: { value: THREE.Vector4 };
}

/** Distances on a road that is not the circuit are counted from here, so that no grid is painted on it. */
export const FAR_OFF = 4000;

let build = 0;

/** A number as GLSL wants it. */
const f1 = (v: number): string => v.toFixed(3);
/** Old tarmac where nobody drives, gritty. */
const LOOSE = 'tar = mix(tar, vec3(0.128, 0.118, 0.102) * tone, loose * (0.22 + 0.45 * smoothstep(0.35, 0.65, mid)));';
/** Diamonds of the wire mesh to a repeat of its uv, which is two metres. */
const CELLS = 16;
/** How much of a stretch `f` wide round `x` lies under wires one apart: exact, so that however wide it is the wires only ever run together. */
const MESH = /* glsl */ `
      float laid(float x) { return floor(x) * 0.19 + min(fract(x), 0.19); }
      float wire(float x, float f) { return (laid(x + f * 0.5) - laid(x - f * 0.5)) / f; }`;
const WHEELS = 'float wheels(float off, float wide) { return 1.0 - smoothstep(wide * 0.75, wide * 1.15, abs(abs(off) - 0.86)); }';
/** How much of a pixel, p to either side of a, is between two edges. */
const BAR = 'float bar(float a, float lo, float hi, float p) { return clamp((min(a + p, hi) - max(a - p, lo)) / (2.0 * p), 0.0, 1.0); }';
/**
 * Where one day's paving met the next: a joint right across the road every forty to seventy metres, with tar run along it, which is what goes by under
 * the car and says how fast that is. Never thinner than a pixel, only fainter, and of one tone with the road where it would be a line of dots.
 */
const JOINTS = /* glsl */ `
        if (vRoad.x < ${FAR_OFF - 1000}.0) {
          float jAt = vRoad.x / 54.0, jId = floor(jAt), jPx = fwidth(vRoad.x) * 0.5 + 0.004;
          float jOff = (jAt - jId - 0.5) * 54.0 - 14.0 * (hash(vec2(jId, 5.3)) - 0.5);
          float jFar = 1.0 - smoothstep(3.0, 10.0, jPx);
          tar *= 1.0 + jFar * PATCHED * (mix(hash(vec2(jId, 6.1)), hash(vec2(jId + 1.0, 6.1)), clamp(0.5 + 0.5 * jOff / jPx, 0.0, 1.0)) - 0.5);
          tar *= 1.0 - jFar * (0.14 * bar(jOff, -0.45, 0.45, jPx) + 0.3 * bar(jOff, -0.06, 0.06, jPx));
          #ifndef LITE
          // And here and there a piece cut out square and filled, darker than what it lies in and tarred round its edges.
          float hAt = vRoad.x / 83.0, hId = floor(hAt), hPx = fwidth(d) * 0.5 + 0.004;
          float hOff = (hAt - hId - 0.5) * 83.0 - 40.0 * (hash(vec2(hId, 2.3)) - 0.5), hSide = d - (hash(vec2(hId, 9.7)) - 0.5) * half_ * 1.3;
          float hLong = 0.7 + 1.6 * hash(vec2(hId, 3.9)), hWide = 0.4 + 0.5 * hash(vec2(hId, 7.1));
          float hAll = bar(hOff, -hLong, hLong, jPx) * bar(hSide, -hWide, hWide, hPx), hIn = bar(hOff, 0.05 - hLong, hLong - 0.05, jPx) * bar(hSide, 0.05 - hWide, hWide - 0.05, hPx);
          tar *= 1.0 - jFar * step(hash(vec2(hId, 4.7)), 0.55) * (0.45 * (hAll - hIn) + 0.2 * hIn);
          #endif
        }`;
/** The line and the places before it, `s0` metres from it: never thinner than a pixel, only fainter, or from far off they are a scatter of dots. */
export const GRID = /* glsl */ `
        float gs = fs * 0.5 + 0.004, gd = fwidth(d) * 0.5 + 0.004;
        float start = bar(s0, -0.6, 0.6, gs);
        float check = mix(step(0.5, fract(floor(d / 0.6) * 0.5 + floor((s0 + 0.6) / 0.6) * 0.5)), 0.5, smoothstep(0.15, 0.45, max(gs, gd)));
        float slot = 0.0;
        if (s0 < -5.0 && s0 > -152.0) {
          // Counted from half way between two of them, so that all of one is worked out with the same numbers.
          float back = -s0 - 6.5 + 4.25, k = floor(back / 8.5), at = back - k * 8.5 - 4.25;
          float dx = abs(d - (mod(k, 2.0) < 0.5 ? -0.42 : 0.42) * half_);
          slot = max(bar(dx, -1.25, 1.25, gd) * bar(at, 0.0, 0.16, gs), bar(dx, 1.09, 1.25, gd) * bar(at, 0.0, 1.6, gs)) * step(k, 16.0);
        }`;

/** How near a mirror the sheen of a wet road ever comes, and no nearer: only the water that a car can feel is a whole one. */
export const SHEEN = 0.5;
/** How much of what comes off still water is lost in it, and how much of the horizon's colour its edge and its rings give back. */
/** A phone has no reflections, and its puddle is mostly this dark, which any deeper reads as paint. */
export const DEEP = { full: 0.42, lite: 0.38 };
/** How much of the sky's colour a car's own light gives: to what is painted, by its colour, and to anything however black. */
export const SIDE = { paint: 1, black: 0.028 };
export const GLEAM = 0.3;
/** What the dried line is painted, near and far off: far off it loses the sky's glare as it pales and must be paler to show at all, and near to that would be whiter than any dry road. */
export const DRIED = { near: 0.27, far: 0.46 };
/** Where in a puddle's depth the pale edge of the sky lies, and how wide at the least, both as a share of the deepest. */
export const RIM = { at: 0.26, wide: 0.22 };
/** One of `track.ts`'s waves, in its own words. */
const sine = (k: number, across: string, from: number): string => `sin(floor(${k} / turn + 0.5) * turn * vRoad.x${across} + ${from.toFixed(1)})`;
/**
 * `driedAt` and `waterAt` of `track.ts` over again, for every dot of a wet road: `dry` is how far the line has dried here and `puddle` how deep the water stands.
 * The finer waves go where they are finer than a dot, or far off the edges would crawl.
 */
export const WATER = /* glsl */ `
        float turn = 6.2831853 / lap;
        float rip = 0.0, dry = 0.0, puddle = 0.0;
        float fineness = 1.0 - smoothstep(0.35, 1.1, fwidth(vRoad.x));
        float aside = abs(d - vRoad.z);
        // Only where there may be water, or a line to dry: the road is most of the picture, and a phone pays for every dot of it.
        if (vPool.x > 0.0 || (dried > 0.0 && aside < ${(DRYING.wet + 0.6).toFixed(1)})) {
${RIPPLES.map(([k, across, from, size], i) => `          rip += ${size} * ${sine(k, ` + ${across.toFixed(2)} * d`, from)}${i > 1 ? ' * fineness' : ''};`).join('\n')}
          float inTrack = max(0.0, 1.0 - ((aside - ${DRYING.track}) / ${DRYING.tyre}) * ((aside - ${DRYING.track}) / ${DRYING.tyre}));
          float warmth = 0.75 + ${DRYING.heat} * vMore.x - ${DRYING.hollow} * max(vPool.x, 0.0);
          dry = (1.0 - smoothstep(${DRYING.clear.toFixed(1)}, ${DRYING.wet.toFixed(1)}, aside + ${DRYING.ragged} * rip)) * min(${DRYING.most}, dried * warmth * (0.6 + 0.8 * inTrack));
          float across = (d - vPool.y + ${MEANDER[2]} * ${sine(MEANDER[0], '', MEANDER[1])}) / (${PUDDLE.half} * (1.0 + ${GIRTH[2]} * ${sine(GIRTH[0], '', GIRTH[1])}));
          puddle = wet_ * clamp(${PUDDLE.fill} * vPool.x - across * across + ${PUDDLE.crinkle} * rip - ${f1(PUDDLE.dries)} * dry, 0.0, 1.0) * clamp(${PUDDLE.thin} * vPool.x, 0.0, 1.0);
        }`;
/**
 * The water on a wet road: the sheen, and the puddles the car can feel, in the same places (`waterAt`). A puddle is to be
 * steered round, so it is marked for itself and not by its reflections, which a phone has none of: a darker body, a little of the
 * pale sky here and there round its edge, and the rings of the rain on it. Where the line has dried it is paler and matt. `gleam` is how much of the sky's colour that comes to.
 */
export const PUDDLES = /* glsl */ `${WATER}
        float pool = ${SHEEN} * smoothstep(0.40, 0.62, wide * 0.55 + mid * 0.45 + edge * 0.12 - rubber * 0.10) * wet_ * (1.0 - dry);
        float soft = fwidth(puddle) * 0.5;
        float low = max(0.0, 0.08 - soft);
        // The bank is wide, and broken by the grain of the road, or the water is a shape cut out and stuck on.
        float deep = smoothstep(low, 0.8 + soft, puddle * (0.4 + 1.2 * mid));
        pool = max(pool, deep);
        tar *= 1.0 - wet_ * (0.45 + 0.25 * deep) * (1.0 - 0.8 * dry) * (1.0 - 0.75 * isPaint);
        // Dry tarmac is a warmer grey than wet, even where the rubber lies black, and beside the rest that is what says a line is coming. It dries in patches, by the road's grain.
        tar = mix(tar, mix(${DRIED.near}, ${DRIED.far}, smoothstep(8.0, 45.0, vViewPosition.z)) * vec3(1.0, 0.96, 0.9) * tone, wet_ * dry * clamp(0.4 + 1.1 * mid, 0.6, 1.0) * (1.0 - deep) * (1.0 - isPaint));
        // The edge is where the water is shallow, so it is wide where the bank is gentle and narrow where it is steep. Never finer than a dot, only fainter
        // for being widened, or a puddle far off would crawl; and broken, or a pale line on a road is taken for paint.
        float rimWide = max(${RIM.wide}, soft * 2.0);
        float gleam = (1.0 - smoothstep(0.0, rimWide, abs(puddle - ${RIM.at}))) * sqrt(${RIM.wide} / rimWide) * smoothstep(0.2, 0.45, vPool.x) * (0.1 + 1.5 * smoothstep(0.42, 0.64, mid + 0.3 * (fine - 0.5))) * wet_;
        // At speed it is for seeing from far off: under the nose, where it goes a yard and more between pictures, it would only flash.
        gleam *= 1.0 - smoothstep(0.25, 0.7, pace) * (1.0 - smoothstep(9.0, 24.0, vViewPosition.z));
        // A drop to every other square or so, each in its own time; gone before a ring is finer than a dot, and at a speed (pace, metres a picture) at which
        // one is somewhere else in the next picture, where they would do nothing but flash.
        vec2 drop = vec2(vW.x * 0.8 + vW.z * 0.6, vW.z * 0.8 - vW.x * 0.6) / 0.6;
        float ringWide = fwidth(drop.x) + fwidth(drop.y);
        if (deep > 0.0) {
          vec2 id = mod(floor(drop), 61.0);
          float lot = hash(id), age = fract(time * 1.4 + lot * 13.0);
          float round_ = length(fract(drop) - 0.5 - (vec2(fract(lot * 7.3), fract(lot * 3.1)) - 0.5) * 0.5);
          float ring = (1.0 - smoothstep(0.015, 0.03 + ringWide, abs(round_ - 0.03 - age * 0.22))) * (1.0 - age) * step(lot, 0.45);
          gleam += 0.8 * ring * deep * (1.0 - smoothstep(0.05, 0.16, ringWide)) * (1.0 - smoothstep(0.25, 0.7, pace)) * (1.0 - isPaint);
        }
        gleam *= ${GLEAM};`;
/** `u` is metres from the line, `o` beyond the wall, `x` and `z` the nearest box's own, ahead of its middle and beyond it; pu and po half a pixel of each. */
const PLACED = /* glsl */ `
    float o = vPool.y, u = vRoad.x - ${FAR_OFF}.0;
    vec2 pitPx = fwidth(vec2(u, o));
    float pu = max(pitPx.x * 0.5, 0.004), po = max(pitPx.y * 0.5, 0.004);
    float rank = clamp(floor((${f1(boxAt(1))} - u) / 25.0 + 0.5), 0.0, 7.0);
    float x = u - ${f1(boxAt(1))} + 25.0 * rank, z = o - ${f1(BOX)};
    // The box ahead, which one turns in to, and the one behind, which one has left.
    float ahead = floor((${f1(boxAt(1))} - u) / 25.0), xa = u - ${f1(boxAt(1))} + 25.0 * ahead, xb = xa + 25.0;
    float in_ = step(0.0, ahead) * step(ahead, 7.0), out_ = step(-1.0, ahead) * step(ahead, 6.0);`;
/**
 * Concrete in slabs with a drain along it, the rubber of every car that has pulled in and spun away, and oil under the
 * engines, on top of what a road is. `LANE` stands for the lane itself, which is a road like any other.
 */
const IN_PITS = /* glsl */ `
    float lot = hash(vec2(rank, 4.7)), lot2 = hash(vec2(rank, 9.1));
    // Slabs only where the boxes are: before them and after it is old tarmac, gritty where nobody drives.
    float slabbed = (1.0 - LANE) * smoothstep(-119.0 - pu, -119.0 + pu, u) * (1.0 - smoothstep(107.0 - pu, 107.0 + pu, u));
    float loose = (1.0 - LANE) * (1.0 - slabbed);
    ${LOOSE}
    float sunk = 0.0;
    if (slabbed > 0.0) {
      vec2 slab = vec2(floor((x + 4.6) / 5.0 + 5.0 * rank), step(10.77, o));
      #if FLOOR == 1
      // Tarmac laid in lengths and laid again: paler than the lane's, a tarred seam where two of them meet.
      float strip2 = (o - 7.9) + 0.05 * (mid - 0.5), run2 = u / 31.0 + 0.4, lay2 = hash(vec2(floor(run2), step(0.0, strip2) + 11.0));
      vec3 poured = vec3(0.098, 0.094, 0.088) * slabTint * (0.60 + 0.52 * fine + 0.44 * (mid - 0.5) + 0.5 * (wide - 0.5)) * (0.82 + 0.4 * lay2);
      float tarred = max(1.0 - smoothstep(0.035, 0.06 + po, abs(strip2)), 1.0 - smoothstep(0.035, 0.06 + pu, abs((fract(run2) - 0.5) * 31.0)));
      poured *= 1.0 - 0.55 * tarred * min(1.0, 0.06 / max(pu, po)) * smoothstep(0.32, 0.5, mid + 0.2 * fine);
      #elif FLOOR == 2
      // Concrete brushed across while it was wet, in long pours.
      float brush = texture2D(detail, vec2(u * 0.9, o * 0.035)).r;
      vec3 poured = vec3(0.172, 0.166, 0.156) * slabTint * (0.62 + 0.24 * fine + 0.26 * brush + 0.30 * (mid - 0.5) + 0.34 * (wide - 0.5)) * (1.0 + 0.16 * (hash(vec2(floor((x + 4.6) / 5.0 + 5.0 * rank), 3.0)) - 0.5));
      #else
      vec3 poured = vec3(0.176, 0.168, 0.153) * slabTint * (0.66 + 0.40 * fine + 0.36 * (mid - 0.5) + 0.44 * (wide - 0.5)) * (1.0 + 0.24 * (hash(slab + 0.5) - 0.5));
      #endif
      // Clouded by years of whatever has been spilt on it and washed about.
      poured *= 1.0 - 0.26 * smoothstep(0.46, 0.66, mid * 0.55 + wide * 0.45) - 0.14 * smoothstep(0.52, 0.60, texture2D(detail, vW.zx * 0.19).r);
      // Somebody dug here and closed it with tar.
      float dig = u / 19.0 + 0.3, digId = floor(dig), digLot = hash(vec2(digId, 6.0));
      vec2 hole = abs(vec2((dig - digId - 0.5) * 19.0 + (digLot - 0.5) * 6.0, o - ${f1(BOX)} - 2.6 * (hash(vec2(digId, 2.0)) - 0.5))) - vec2(1.0 + 1.5 * hash(vec2(digId, 3.0)), 0.45 + 0.5 * hash(vec2(digId, 8.0)));
      float rim = max(hole.x, hole.y) + 0.05 * (mid - 0.5), rimPx = max(pu, po);
      poured = mix(poured, tar * 1.12, step(digLot, DUG) * (1.0 - smoothstep(-rimPx, rimPx, rim)));
      poured *= 1.0 - 0.5 * step(digLot, DUG) * (1.0 - smoothstep(0.02, 0.035 + rimPx, abs(rim))) * min(1.0, 0.05 / rimPx);
      // A corner has gone here and there, and dirt sits along the joints.
      poured *= 1.0 - 0.18 * JOINTED * (1.0 - smoothstep(0.0, 0.5, JOINT)) * smoothstep(0.42, 0.62, mid);
      // The drain between the boxes and the garages, dished.
      float dish = abs(o - 10.77);
      sunk = 1.0 - smoothstep(0.13, 0.17 + po, dish);
      poured *= 1.0 - (0.30 + 0.22 * (1.0 - smoothstep(0.0, 0.13, dish))) * sunk;
      poured = mix(poured, vec3(0.045, 0.043, 0.042) * 0.85, sunk * bar(mod(x + 5.6, 12.5), 0.0, 0.6, pu));
      // What is swept out of the garages stays along their foot.
      poured *= 1.0 - 0.34 * smoothstep(11.5, 12.4, o) * (0.5 + mid);
      #if FLOOR == 2
      // The band along the doors that nobody but the team goes over.
      poured = mix(poured, band_ * (0.7 + 0.5 * fine), bar(o, 11.28, 11.62, po) * (0.45 + 0.4 * smoothstep(0.34, 0.6, mid)));
      #endif
      tar = mix(tar, poured, slabbed);
    }
    // In to the box ahead and out from the one behind, by the same bend as the cars take (laneOffset).
    vec2 bend = clamp((${f1(SWING[0])} - vec2(-xa, xb)) / ${f1(SWING[0] - SWING[1])}, 0.0, 1.0);
    bend = ${f1(MIDDLE)} + ${f1(BOX - MIDDLE)} * bend * bend * (3.0 - 2.0 * bend);
    float tw = 0.16 + po;
    float strip_ = texture2D(detail, vec2(u * 0.011, o * 0.7)).r;
    // One pair of marks after another, each a little off the last and broken up as it wears: in, heavier where the brakes bite, and out.
    float many = 0.0;
    for (int q = 0; q < 3; q++) {
      vec2 h = vec2(hash(vec2(ahead, float(q) + 1.3)), hash(vec2(ahead + 1.0, float(q) + 7.9)));
      float torn = 0.35 + 1.1 * texture2D(detail, vec2(u * 0.017 + h.x * 7.0, o * 0.9 + h.y)).r;
      many = max(many, in_ * smoothstep(-24.0 + 9.0 * h.x, -11.0, xa) * (1.0 - smoothstep(-2.0 + h.x, 0.6 + h.x, xa)) * wheels(o - bend.x + 0.9 * (h.x - 0.5), tw) * (0.30 + 0.30 * h.x + 0.30 * smoothstep(-9.0, -4.0, xa)) * torn);
      many = max(many, out_ * (1.0 - smoothstep(9.0, 15.0 + 9.0 * h.y, xb)) * wheels(o - bend.y + 0.8 * (h.y - 0.5), tw) * (0.26 + 0.40 * h.y) * torn);
    }
    // Away again, wheels spinning: black from about where the rear ones stood, and gone within three lengths of the car. Neither wheel lets go
    // when the other does, nor all at once: each mark begins narrow and torn.
    float sway = 0.10 * sin(x * 0.8 + 6.0 * lot) * smoothstep(0.0, 5.0, x);
    float left_ = o - (x > 0.0 ? bend.y : ${f1(BOX)});
    float spun = 0.0;
    for (int q = 0; q < 2; q++) {
      float over_ = q == 0 ? sway : 0.26 * (lot - 0.5) - sway;
      float far_ = q == 0 ? 6.5 + 4.5 * lot2 : 5.0 + 5.0 * lot;
      float ragged_ = texture2D(detail, vec2(u * 0.05 + float(q) * 0.37, o * 1.9)).r - 0.5;
      float since = x + 1.72 - 0.5 * float(q) - (left_ + over_ > 0.0 ? 0.35 * lot : 0.35 * lot2) + 1.5 * ragged_;
      spun = max(spun, (q == 0 ? 1.0 : 0.62) * smoothstep(0.0, 0.8, since) * (1.0 - smoothstep(far_ * 0.45, far_, x)) * wheels(left_ + over_, (tw + 0.03) * (0.68 + 0.32 * smoothstep(0.0, 1.6, since))));
    }
    used = clamp(many * 1.45 + spun * (0.46 + 0.5 * strip_), 0.0, 0.86);
    // Worn paler in front of the player's own, or what it lays there itself could not be told from what lies there.
    used *= 1.0 - 0.82 * (1.0 - step(0.5, abs(rank - own))) * smoothstep(-3.0, -1.0, x) * (1.0 - smoothstep(9.0, 13.0, x));
    tar = mix(tar, vec3(0.020, 0.020, 0.021) * (0.7 + 0.6 * fine), used * 0.94);
    // Under the engine, where it stands and drips, and spots of it about.
    vec2 spill = vec2(x + 0.75 + 0.5 * (lot - 0.5), z + 0.3 * (lot2 - 0.5));
    float pan = length(spill / vec2(0.95, 0.52)) + 1.1 * (mid - 0.5) + 0.5 * (fine - 0.5);
    float film = 0.75 * (1.0 - smoothstep(0.45, 1.05, pan));
    film = max(film, 0.6 * smoothstep(0.60, 0.68, texture2D(detail, vW.xz * 0.55 + rank * 0.37).b) * (1.0 - smoothstep(0.8, 3.4, length(vec2(x + 0.4, z * 1.2)))));
    tar *= 1.0 - 0.62 * film;
    // What the tubes in a garage throw out of its door, one warm pool to a bay and dark between two of them.
    float bay = (${f1(boxAt(1) + 12.5)} - u) / 12.5 + 0.5, nth = floor(bay);
    if (nth >= 0.0 && nth <= 15.0) {
      float out2 = max(0.0, 12.4 - o), across = abs(fract(bay) - 0.5) * 12.5;
      float spread = 5.0 + 0.10 * out2;
      float lamp = lampOut[int(nth)] * exp(-out2 * 0.34) * smoothstep(6.6, 9.4, o) * (1.0 - smoothstep(spread - 0.5 - 0.35 * out2, spread + 0.5, across));
      tar *= 1.0 + lamp * vec3(1.06, 0.98, 0.80);
    }
`;
/** Metres to the nearest joint between two slabs. */
const JOINT = '((0.5 - abs(fract((x + 4.6) / 5.0) - 0.5)) * 5.0)';
/**
 * The paint of the boxes and of the lane, laid by hand every year over what was left of the last: thin, and gone where wheels go
 * (`gone`, from 0 to 1). Close to, it is worked out and not read off the sheet, so that its edges stay sharp.
 */
const PAINTED = /* glsl */ `
    float zz = abs(z);
    // The far side of the frame, the bar before the nose and the corners: the near side is the lane's own broken line, or two run along together.
    float white = max(bar(z, 1.48, 1.62, po) * bar(x, -3.1, 2.9, pu), bar(x, 2.76, 2.9, pu) * bar(z, -1.62, 1.62, po));
    white = max(white, bar(-z, 1.48, 1.62, po) * max(bar(x, 2.2, 2.9, pu), bar(x, -3.1, -2.4, pu)));
    // Tape where the front wheels stop, a tick at the rear axle, and the team's colour before it, after it and out in the lane.
    float tape = max(bar(x, 1.80, 1.92, pu) * bar(zz, 0.50, 1.24, po), bar(zz, 1.13, 1.24, po) * bar(x, 1.05, 1.92, pu));
    float tick = bar(x, -1.56, -1.44, pu) * bar(zz, 1.12, 1.46, po);
    float own = bar(x, 3.05, 3.6, pu) * bar(zz, -1.0, 1.55, po) + bar(x, -5.9, -4.4, pu) * bar(zz, -1.0, 1.62, po);
    for (int q = 0; q < 3; q++) own += bar(x, -7.7 - 2.0 * float(q), -6.5 - 2.0 * float(q), pu) * bar(z, -1.8 - 0.62 * float(q), -1.5 - 0.62 * float(q), po);
    float two = bar(x, 3.6, 3.85, pu) * bar(zz, -1.0, 1.55, po) + bar(x, -4.4, -4.1, pu) * bar(zz, -1.0, 1.62, po);
    vec3 inked = pitPaint[int(rank)] * own + pitTrim[int(rank)] * two + vec3(0.56, 0.56, 0.54) * white + vec3(0.66, 0.17, 0.015) * tape + vec3(0.62, 0.43, 0.02) * tick;
    float all_ = own + two + white + tape + tick;
    inked /= max(all_, 0.001);
    float ink = clamp(all_, 0.0, 1.0) * (0.62 + 0.38 * smoothstep(0.30, 0.52, fine)) * (1.0 - 0.80 * gone) * (0.80 + 0.2 * cloud);
    // The lane's two edges, the far one broken where one turns in, and whole between.
    float whole = 1.0 - step(${f1(MIDDLE)}, o) * in_ * bar(xa, -17.0, -4.0, pu) * (1.0 - bar(mod(xa + 17.0, 5.0), 0.0, 3.0, pu));
    float line = bar(abs(o - ${f1(MIDDLE)}), ${f1(LANE_HALF - 0.3)}, ${f1(LANE_HALF - 0.12)}, po) * whole * (1.0 - 0.6 * gone) * 0.92;
    tar = mix(tar, vec3(0.62, 0.62, 0.60) * (0.78 + 0.22 * smoothstep(0.3, 0.6, fine)), line);
    tar = mix(tar, inked, ink * 0.94);
    float isPaint = max(line, ink);
`;

/** How much brighter the ground is right under an open garage: nothing to be seen of it by day, and far more than the sky's when it is getting dark. */
export const lampOutOf = (def: Pick<CircuitDef, 'sky' | 'wet'>): number => (def.wet ? 0.9 : { day: 0, gold: 0.3, soft: 0.35, rain: 0.9, dusk: 1.7 }[def.sky]);

export interface Surfaces {
  road: THREE.Material;
  /** The lane and the boxes, between `LAID.from` and `LAID.to`. */
  pits: THREE.Material;
  /** Paints the sheet that `pits` reads, from the shapes it is laid on: their places tell the pattern where in the world it is. `open` says of a garage by its middle whether light comes out of its door. Done with, they are let go of. */
  paintPits(renderer: THREE.WebGLRenderer, parts: THREE.BufferGeometry[], open?: (u: number) => boolean, own?: number): void;
  /** Once that sheet has been fetched back and is ready to be read: nothing is shown before. */
  laid(): Promise<void>;
  kerb: THREE.Material;
  ground: THREE.Material;
  wall: THREE.Material;
  props: THREE.Material;
  /** The same for what is drawn many at once. With one material for both, three looks its shader up again each time it goes from one to the other. */
  propsMany: THREE.Material;
  /** Steel barriers (`barriers.ts`): a flat strip whose uv is metres along and up. */
  rail: THREE.Material;
  boards: THREE.MeshStandardMaterial;
  /** Boards with the pit lane's signs on them. */
  signs: THREE.Material;
  crowd: THREE.Material;
  /** What they hold up (`crowd.ts`). */
  flags: THREE.Material;
  /** How much goes on in front of the stands. */
  mood: Mood;
  facade: THREE.Material;
  fence: THREE.Material;
  tufts: THREE.Material;
  sward: THREE.Material;
  /** Middle and half width of the patch of ground `sward` stands on. */
  focus: THREE.Vector4;
  water: THREE.Material;
  far: THREE.Material;
  /** Car materials: lit through the same baked shade as the road, and masked out of the motion blur when they are the player's. */
  car<T extends THREE.Material>(m: T, fin: boolean, still: boolean): T;
  /** Where the lamps of a tunnel are, for the cars' paint (`tubeOf` in `finish.ts`). */
  tube: Tube;
  /** For the road's shader: how far a wet line has dried (`Session.dried`), and the length of the lap, by which its waves come round. */
  dried: { value: number };
  lap: { value: number };
  /** What the wet road reflects, filled in by `shine.ts`. */
  shine: ShineUniforms;
  /** Shared by every material that moves: seconds. */
  time: { value: number };
  /** How far the camera has come since the last frame, in metres: what is too fine to be seen at that speed runs together. */
  went: { value: THREE.Vector3 };
  /** The same as a length, evened out over a few pictures, or one late picture would be seen in the paint. */
  pace: { value: number };
  /** The same for open water. */
  pond: ShineUniforms;
  dress<T extends THREE.Material>(m: T, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void): T;
  dispose(): void;
}

/**
 * At the edge of a triangle a sample stands outside it, where a colour, a finish or a normal carried on past its corners comes out negative or many times
 * too strong, and one such pixel is a spark that bloom makes a blot of. These are read inside.
 * (No looking back in a pattern, here or anywhere in the game: a Safari older than 16.4 will not begin on a file with one in it.)
 */
export const inside = (code: string): string => code
  .replace(/#include <((?:color|normal)_pars_(?:vertex|fragment))>/g, (_, chunk: 'color_pars_vertex') => THREE.ShaderChunk[chunk])
  .replace(/(?:centroid )?varying (?=vec[34] vColor;|vec3 vNormal;|vec2 vFin;|float vMake;)/g, 'centroid varying ');

/** The shadows go round with the car, so out at the edge of them they come and go by degrees and not along a line. */
const rimmed = (shadows: string): string => shadows
  .replaceAll('return mix( 1.0, shadow, shadowIntensity );', 'vec2 rim = abs(shadowCoord.xy - 0.5) * 2.0;\nreturn mix(1.0, shadow, shadowIntensity * (1.0 - smoothstep(0.72, 1.0, max(rim.x, rim.y))));');

export function createSurfaces(assets: Assets, def: CircuitDef, local: Trackside, sky: SkyRig, map: GroundMap, salt: boolean, boards: THREE.Texture, signs: THREE.Texture, lite = false, hills = false): Surfaces {
  const id = ++build;
  const time = { value: 0 };
  const dried = { value: 0 };
  const lap = { value: 1 };
  const went = { value: new THREE.Vector3() };
  const pace = { value: 0 };
  const shine: ShineUniforms = { shineMap: { value: null }, shineMat: { value: new THREE.Matrix4() }, shinePlane: { value: new THREE.Vector4(0, 1, 0, 0) }, shineOn: { value: 0 } };
  const pond: ShineUniforms = { shineMap: { value: null }, shineMat: { value: new THREE.Matrix4() }, shinePlane: { value: new THREE.Vector4(0, 1, 0, 0) }, shineOn: { value: 0 } };
  const vec3 = (c: { r: number; g: number; b: number }): string => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
  const sunDir = `vec3(${sky.sun.x.toFixed(5)}, ${sky.sun.y.toFixed(5)}, ${sky.sun.z.toFixed(5)})`;
  const made = new Set<THREE.Material>();

  /**
   * Haze that glows towards the sun, on every material. `extra` splices the
   * pattern in. The cache key carries the build number because the haze is
   * written into the source, and three.js caches programs by it.
   */
  const dress: Surfaces['dress'] = (m, extra) => {
    m.onBeforeCompile = s => {
      extra?.(s);
      // Lifted off the surface towards the sun, whichever way its normal was drawn: the back of a board or a sheet of leaves was pushed into its own shadow, and crawled with it.
      s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('vec4 shadowWorldPosition;', `shadowWorldNormal *= dot(shadowWorldNormal, ${sunDir}) < 0.0 ? -1.0 : 1.0;\nvec4 shadowWorldPosition;`));
      s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', rimmed(THREE.ShaderChunk.shadowmap_pars_fragment));
      s.vertexShader = inside(s.vertexShader);
      s.fragmentShader = inside(s.fragmentShader);
      s.fragmentShader = s.fragmentShader.replace(
        '#include <fog_fragment>',
        /* glsl */ `
          // And nothing gives back less than no light.
          gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 60.0);
        #ifdef USE_FOG
          vec3 hazeDir = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
          float hazeSun = pow(max(dot(hazeDir, ${sunDir}), 0.0), 6.0);
          float hazeDeep = fogDensity * vFogDepth + pow(fogDensity * vFogDepth * 0.7, 2.0);
          float hazeAmt = ${hills && m.name !== 'water' ? `${THICKEST.toFixed(2)} * (1.0 - exp(-hazeDeep / ${THICKEST.toFixed(2)}))` : '1.0 - exp(-hazeDeep)'};
          #ifdef HILLS
          // The haze lies low: a hill comes up out of it.
          hazeAmt *= 1.0 - ${(hills ? RELIEF : 0.45).toFixed(2)} * smoothstep(0.004, 0.06, hazeDir.y);
          #endif
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * 0.92 + ${vec3(sky.sunColor)} * hazeSun * ${(sky.mood.power * 0.055).toFixed(3)}, hazeAmt);
        #endif`
      );
      // What cannot be made out on a small picture at speed is left out of the road and the ground.
      if (lite) s.fragmentShader = `#define LITE\n${s.fragmentShader}`;
    };
    const tag = extra ? extra.toString().length : 0;
    m.customProgramCacheKey = () => `gp${id}-${tag}-${m.name}`;
    made.add(m);
    // The cars come and go on the same circuit, and would be held on to here with their paint.
    m.addEventListener('dispose', () => made.delete(m));
    return m;
  };

  const shared = {
    detail: { value: assets.ground },
    detailN: { value: assets.groundN },
    gmap: { value: map.texture },
    gbox: { value: map.box },
    time
  };
  const wet = def.wet ? 1 : 0;
  /** The same for three numbers in a row. */
  const rgb = (v: readonly number[]): string => `vec3(${v.map(q => q.toFixed(4)).join(', ')})`;
  const banks = { shore: { value: map.shore }, shoreBox: { value: map.shoreBox }, quay: map.quay, quayBox: map.quayBox };
  /** The height of the ground under a place, exactly as its two triangles have it, its slope, and the level of the water there. */
  const BANK = /* glsl */ `
    uniform highp sampler2D shore; uniform vec4 shoreBox; uniform sampler2D quay; uniform vec4 quayBox;
    vec4 bankAt(vec2 p) {
      vec2 g = (p - shoreBox.xy) * shoreBox.z; ivec2 c = ivec2(floor(g)); vec2 f = g - floor(g);
      if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c + 1, textureSize(shore, 0)))) return vec4(-99.0, 0.0, 0.0, -9999.0);
      vec2 a = texelFetch(shore, c, 0).rg; float b = texelFetch(shore, c + ivec2(1, 0), 0).r, d = texelFetch(shore, c + ivec2(0, 1), 0).r, e = texelFetch(shore, c + ivec2(1, 1), 0).r;
      bool first = f.x + f.y < 1.0;
      vec2 s = first ? vec2(b - a.r, d - a.r) : vec2(e - d, e - b);
      return vec4(first ? a.r + dot(s, f) : e - dot(s, 1.0 - f), s * shoreBox.z, a.g);
    }`;

  /** World position for the fragment stage, and the sheet lookups the ground shares. */
  const worldPos = (s: THREE.WebGLProgramParametersWithUniforms, attrs = '', body = ''): void => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${attrs}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvW = (modelMatrix * wp).xyz;\n${body}`);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <common>',
      /* glsl */ `#include <common>
      varying vec3 vW;
      uniform sampler2D detail; uniform sampler2D detailN; uniform sampler2D gmap; uniform vec4 gbox; uniform float time;
      vec3 sheet(vec2 p) { return texture2D(gmap, (p - gbox.xy) * gbox.zw).rgb; }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`
    );
  };
  /** Shade from the baked sheet, on the sun's part of the light only. */
  const shaded = (s: THREE.WebGLProgramParametersWithUniforms, amount = 'gShade'): void => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
       reflectedLight.directDiffuse *= ${amount}; reflectedLight.directSpecular *= ${amount};
       reflectedLight.indirectDiffuse *= mix(0.76, 1.0, ${amount}) * gDark; reflectedLight.indirectSpecular *= mix(0.6, 1.0, ${amount}) * gDark;`
    );
  };

  /** What stands above a wet surface shows in it. The shader says how deep the water is (`pool`), where there is paint (`isPaint`) and what is under a roof (`indoors`). */
  const mirrored = (s: THREE.WebGLProgramParametersWithUniforms): void => {
    if (!wet) return;
    Object.assign(s.uniforms, shine);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D shineMap; uniform mat4 shineMat; uniform vec4 shinePlane; uniform float shineOn;').replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      // The world upside down in the water. A film of it on rough tarmac only smears what it shows,
      // and always up and down; standing water is a mirror with rings on it.
      float level = abs(dot(shinePlane.xyz, vW) + shinePlane.w);
      // Rough tarmac throws a little of the whole sky back whatever stands in front of it, and paint more of its own white.
      float shows = shineOn * mix(0.86, 1.0, pool) * (1.0 - 0.45 * isPaint) * (1.0 - smoothstep(0.5, 2.6, level)) * (1.0 - indoors);
      float graze = pow(1.0 - clamp(dot(normalize(vViewPosition), nonPerturbedNormal), 0.0, 1.0), 5.0);
      // In the car's own mirrors there is no such picture, and the bare sky in its place is snow on the road: what stands along the horizon has most
      // of it. A phone has none of it anywhere, and there the gleam of the sky is all that says the road is wet.
      outgoingLight -= reflectedLight.indirectSpecular * (1.0 - shineOn) * mix(${lite ? '0.25, 0.42' : '0.45, 0.80'}, graze) * (1.0 - indoors);
      if (shows > 0.0) {
        vec4 sp = shineMat * vec4(vW, 1.0);
        vec2 at = sp.xy / sp.w;
        vec3 bent = (vec4(normal - nonPerturbedNormal, 0.0) * viewMatrix).xyz;
        at += vec2(bent.x + bent.z, bent.y - bent.x + bent.z) * mix(0.05, 0.16, pool);
        float smear = mix(0.055, 0.006, pool);
        float lod = mix(3.2, 0.4, pool);
        float j = hash(gl_FragCoord.xy * 0.37) - 0.5;
        vec3 up = vec3(0.0);
        for (int k = -2; k <= 2; k++) up += min(textureLod(shineMap, clamp(at + vec2(0.0, (float(k) + j) * smear * 0.5), 0.002, 0.998), lod).rgb, vec3(12.0)) * (k == 0 ? 0.28 : abs(k) == 1 ? 0.22 : 0.14);
        float gloss = (0.02 + 0.98 * graze) * mix(0.62, 0.95, pool);
        outgoingLight += (up * gloss - reflectedLight.indirectSpecular) * shows;
      }
      #include <opaque_fragment>`
    );
  };

  /** The grain of it, and the rings on what stands on it. */
  const NORMAL = /* glsl */ `
        #ifndef LITE
        vec3 tn = texture2D(detailN, vW.xz * 0.62).rgb * 2.0 - 1.0;
        float near = 1.0 / (1.0 + vViewPosition.z * vViewPosition.z * 0.004);
        normal = normalize(normal + (viewMatrix * vec4(tn.x, 0.0, tn.y, 0.0)).xyz * near * 0.55 * (1.0 - pool));
        #endif
        #if ${wet}
          float r1 = texture2D(detail, vW.xz * 0.9 + vec2(time * 0.31, -time * 0.47)).r - 0.5;
          float r2 = texture2D(detail, vW.zx * 0.7 + vec2(-time * 0.39, time * 0.23)).r - 0.5;
          normal = normalize(normal + (viewMatrix * vec4(r1, 0.0, r2, 0.0)).xyz * 0.045 * pool);
        #endif`;
  /** The tarmac of any road, `away` metres off: `tar`, and what the rest goes by. */
  const tarmac = (away: string): string => /* glsl */ `
        float fine = texture2D(detail, vW.xz * 0.42).r;
        float mid = texture2D(detail, vW.zx * 0.083).r;
        float wide = texture2D(detail, vW.xz * 0.0113).r;
        float tone = 0.83 + ${f1(0.24 + 0.2 * local.coarse)} * (fine - 0.5) + ${f1(0.24 + 0.24 * local.age)} * (mid - 0.5) + ${f1(0.34 + 0.34 * local.age)} * (wide - 0.5);
        float lane = floor(d / 3.7 + 10.0);
        // The passes of the paver differ a little, and run into one another over a hand's breadth.
        float seam = smoothstep(0.86, 1.0, fract(d / 3.7 + 10.0));
        tone *= 1.0 + 0.05 * (mix(hash(vec2(lane, 3.0)), hash(vec2(lane + 1.0, 3.0)), seam) - 0.5);
        // The stones themselves, seen only from the driver's distance.
        float close = 1.0 / (1.0 + ${away} * ${away} * 0.006);
        float grain = texture2D(detail, vW.xz * 2.3).b;
        tone *= 1.0 + close * ${f1(0.72 + 0.26 * local.coarse)} * (grain - 0.42);
        vec3 tar = mix(${rgb([0.081, 0.077, 0.075].map((v, k) => v * local.tar[k]))}, ${rgb([0.090, 0.087, 0.086].map((v, k) => v * local.tar[k]))}, mix(hash(vec2(lane, 9.0)), hash(vec2(lane + 1.0, 9.0)), seam)) * tone;
        #ifndef LITE
        // Repairs. Now and then a length was laid again from edge to edge, in another year's stone, and met the old road at a tarred joint;
        // more often somebody dug a trench along it, and closed it with a bead of tar that has since broken up.
        float laidPx = fwidth(vRoad.x) + 0.02;
        // Ragged for whoever is near enough to see by how much: further on it came out as a row of teeth.
        float ragged = ((mid - 0.5) * 0.5 + (fine - 0.5) * 0.16) * (1.0 - smoothstep(0.04, 0.22, laidPx));
        laidPx += fwidth(ragged);
        float laidAt = vRoad.x / 260.0, laidId = floor(laidAt), laidIn = (laidAt - laidId) * 260.0 + ragged;
        float laidTo = 70.0 + 120.0 * hash(vec2(laidId, 1.7)), laid = step(hash(vec2(laidId, ${(3.1 + def.name.length * 7.7 + def.name.charCodeAt(1) * 0.61).toFixed(2)})), ${f1(0.06 + 0.6 * local.age)});
        float relaid = laid * smoothstep(20.0 - laidPx, 20.0 + laidPx, laidIn) * (1.0 - smoothstep(laidTo - laidPx, laidTo + laidPx, laidIn));
        tar *= 1.0 - ${f1(0.10 + 0.22 * local.age)} * relaid * (0.7 + 0.6 * mid);
        float weld = laid * (1.0 - smoothstep(0.03, 0.07 + laidPx, min(abs(laidIn - 20.0), abs(laidIn - laidTo)))) * mix(smoothstep(0.30, 0.52, fine + 0.15 * mid), 0.8, smoothstep(0.04, 0.22, laidPx)) * min(1.0, 0.09 / laidPx);
        float dugAt = vRoad.x / 118.0 + 0.4, dugId = floor(dugAt), dugIn = (dugAt - dugId) * 118.0;
        float dugLot = hash(vec2(dugId, ${(3.1 + def.name.length * 7.7 + def.name.charCodeAt(1) * 0.61).toFixed(2)} + 5.0)), dugTo = 24.0 + 60.0 * hash(vec2(dugId, 4.1));
        float dugOff = abs(d - (hash(vec2(dugId, 8.3)) - 0.5) * half_ * 1.5 - ragged * 0.12) - (0.20 + 0.16 * hash(vec2(dugId, 2.9)));
        float dugPx = fwidth(d) + 0.006;
        // It wears away at both ends: cut off square, its two seams look like the marks of a car that vanished.
        float dug = step(dugLot, ${f1(0.04 + 0.46 * local.age)}) * smoothstep(10.0, 19.0, dugIn + 5.0 * mid) * (1.0 - smoothstep(dugTo - 9.0, dugTo, dugIn + 5.0 * mid));
        tar *= 1.0 - 0.22 * dug * (1.0 - smoothstep(-dugPx, dugPx, dugOff));
        weld = max(weld, 0.5 * dug * (1.0 - smoothstep(0.01, 0.03 + dugPx, abs(dugOff))) * smoothstep(0.34, 0.56, mid * 0.5 + fine * 0.5) * min(1.0, 0.04 / dugPx));
        tar *= 1.0 - 0.45 * weld;
        // Cracks, thin and rare.
        float crack = abs(texture2D(detail, vW.xz * 0.031 + 0.4).g - 0.5);
        tar *= 1.0 - ${f1(0.42 * local.age)} * (1.0 - smoothstep(0.0, 0.006, crack)) * smoothstep(0.50, 0.66, wide) * (1.0 - smoothstep(20.0, 60.0, ${away}));
        // Longitudinal joints between the paver's passes.
        float joint = abs(fract(d / 3.7 + 0.5) - 0.5) * 3.7;
        tar *= 1.0 - 0.16 * (1.0 - smoothstep(0.010, 0.040, joint)) * smoothstep(0.46, 0.62, texture2D(detail, vec2(vRoad.x * 0.011, lane * 0.37)).r) * (1.0 - smoothstep(12.0, 60.0, ${away}));
        #endif
        // Rubber on the racing line: a stain that is wide where cars brake and narrow along a straight, with two darker wheel tracks in it.
        float off = d - vRoad.z;
        float reach = mix(1.5, 2.5, vMore.x), stain = exp(-off * off / (reach * reach));
        float track_ = (abs(off) - 0.84) / 0.34, tracks = exp(-track_ * track_);
        float rubber = clamp(stain * 0.62 + tracks * mix(0.42, 0.34, vMore.x), 0.0, 1.0) * (0.10 + 0.90 * smoothstep(0.0, 0.85, vMore.x)) * (0.8 + 0.4 * mid);
        #ifndef LITE
        rubber *= 0.72 + 0.56 * texture2D(detail, vec2(vRoad.x * 0.006, d * 0.55)).r;
        #endif
        // Where nobody drives it is paler with dust, and what the tyres shed lies in a broken line of crumbs where they stop going.
        float swept = smoothstep(2.2, 4.6, abs(off)), crumbs = (abs(off) - 3.1 - 0.9 * (wide - 0.5)) / 0.42;
        tar *= 1.0 + swept * (0.07 + 0.13 * vMore.x) * (0.5 + mid);
        tar *= (1.0 - 0.80 * min(rubber, 0.95)) * (1.0 - 0.42 * vMore.x * exp(-crumbs * crumbs) * smoothstep(0.50, 0.62, fine * 0.6 + mid * 0.4) * (0.35 + 0.65 * close));
        // Dust drifts to the edges.
        float edge = smoothstep(half_ - 2.2, half_, abs(d));
        tar = mix(tar, ${rgb([0.17, 0.145, 0.108].map((v, k) => v * 0.45 + local.grit[0][k] * 0.4))} * tone, edge * 0.30 * (0.35 + 1.3 * mid * wide));`;

  const road = dress(new THREE.MeshStandardMaterial({ name: 'road', roughness: 0.85, metalness: 0 }), s => {
    worldPos(s, 'attribute vec4 aRoad; attribute vec2 aMore; attribute vec2 aPool; varying vec4 vRoad; varying vec2 vMore; varying vec2 vPool;', 'vRoad = aRoad; vMore = aMore; vPool = aPool;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
      varying vec4 vRoad; varying vec2 vMore; varying vec2 vPool; uniform float pace; uniform float dried; uniform float lap;
      ${BAR}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        // vRoad: distance round the lap, offset, racing line, half width. vMore: rubber, and the light there is: up to one of the sky's, and past it under a roof, so that there is no dark line where one turns into the other.
        float d = vRoad.y, half_ = vRoad.w;
        float indoors = max(vMore.y - 1.0, 0.0);
        float gDark = min(vMore.y, 1.0) - 0.84 * indoors;
        vec3 sh = sheet(vW.xz);
        float gShade = sh.b;
        ${tarmac('vViewPosition.z')}
        #define PATCHED ${f1(0.06 + 0.10 * local.age)}
        ${JOINTS}
        if (vPool.x < -1.5) { float loose = 1.0; ${LOOSE} }
        // Painted lines.
        float px = max(fwidth(d), 0.001) * 0.75;
        float line = smoothstep(half_ - 0.30 - px, half_ - 0.30 + px, abs(d)) * (1.0 - smoothstep(half_ - 0.12 - px, half_ - 0.12 + px, abs(d)));
        float worn = 0.78 + 0.22 * smoothstep(0.3, 0.6, fine);
        // Rolled over at every apex, there is little of it left there.
        // From further off than its flakes can be told apart it is only fainter.
        line *= 1.0 - (0.25 + 0.6 * mix(0.5, smoothstep(0.35, 0.6, fine * 0.5 + mid * 0.5), 1.0 - smoothstep(0.012, 0.05, px))) * min(1.0, stain * 1.6) * vMore.x;
        float s0 = vRoad.x;
        float fs = max(fwidth(s0), 0.001);
        ${GRID}
        vec3 paint = vec3(0.62, 0.62, 0.60) * worn;
        tar = mix(tar, paint, line * step(fs, 6.0) * 0.92);
        tar = mix(tar, vec3(0.6) * check + 0.02, start);
        tar = mix(tar, paint, slot * 0.9);
        float isPaint = max(line, max(start, slot));
        #define wet_ ${wet}.0
        ${PUDDLES}
        diffuseColor.rgb = tar;`
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = tar * vec3(1.55, 1.24, 0.82) * indoors * (0.66 + 0.34 * cos((vRoad.x - 4.0) * 0.62832)) * (0.55 + 0.45 * abs(d) / half_);')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.90 - 0.15 * rubber - 0.12 * isPaint, mix(0.30, 0.055, pool) - 0.03 * deep, ${wet}.0 * (1.0 - dry));`)
      .replace(
        '#include <normal_fragment_maps>',
        NORMAL
      );
    shaded(s);
    mirrored(s);
    Object.assign(s.uniforms, { pace, dried, lap });
    // A dried line has next to nothing of the world upside down in it.
    s.fragmentShader = s.fragmentShader.replace('float shows = shineOn *', 'float shows = (1.0 - 0.9 * dry) * shineOn *');
    // After the reflection, or on `high` the sky in the water would wash out the mark: still water is darker to look into than the film round it.
    if (wet) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight *= 1.0 - ${lite ? DEEP.lite : DEEP.full} * deep * (1.0 - isPaint);\n      outgoingLight += ${vec3(sky.horizon)} * gleam * (1.0 - 0.6 * smoothstep(0.2, 0.6, dot(normal, normalize(vViewPosition))));\n      #include <opaque_fragment>`);
  });

  // ---- the pits' ground ------------------------------------------------------------
  const paints = (which: 'base' | 'second'): THREE.Vector3[] => TEAM_IDS.map(k => {
    const c = new THREE.Color(which === 'second' && TEAMS[k].second === TEAMS[k].base ? TEAMS[k].accent : TEAMS[k][which]);
    // Paint on the ground is never as white as a car's, and black would not be seen there at all.
    return new THREE.Vector3(...c.toArray().map(v => Math.min(0.62, Math.max(0.012, v * 0.9))));
  });
  const colours = { pitPaint: { value: paints('base') }, pitTrim: { value: paints('second') } };
  /** What lies before the garages, for the shaders: which of three, how much of a joint its slabs have, and how often it has been dug up. */
  const floor = { tar: '#define FLOOR 1\n#define JOINTED 0.0\n#define DUG 0.85', brushed: '#define FLOOR 2\n#define JOINTED 0.45\n#define DUG 0.15', slabs: '#define FLOOR 0\n#define JOINTED 1.0\n#define DUG 0.6' }[def.lane.floor ?? 'slabs'];
  const laid: { value: THREE.Texture | null } = { value: null };
  let laying: Promise<void> = Promise.resolve();
  let over = false;
  /** What it does with light: how rough it is, or in the rain how deep the water on it. */
  const DRY = '0.90 - 0.20 * rubber - 0.12 * isPaint - 0.28 * used - 0.42 * film';
  const paintPits: Surfaces['paintPits'] = (renderer, parts, open, own = -9) => {
    const [w, h] = [LAID.wide, lite ? LAID.low : LAID.tall];
    const film = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    const band = new THREE.Color(def.lane.board).multiplyScalar(0.8);
    // Black would not be seen as paint.
    if (band.r + band.g + band.b < 0.15) band.setRGB(0.3, 0.29, 0.27);
    const look = new THREE.ShaderMaterial({
      name: 'laid', side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      uniforms: { detail: shared.detail, ...colours, slabTint: { value: new THREE.Vector3(...def.lane.slab) }, band_: { value: band }, lampOut: { value: Array.from({ length: 16 }, (_, k) => (open?.(boxAt(1) + 12.5 - k * 12.5) ? lampOutOf(def) : 0)) }, own: { value: own } },
      vertexShader: /* glsl */ `
        attribute vec4 aRoad; attribute vec2 aMore; attribute vec2 aPool; varying vec4 vRoad; varying vec2 vMore; varying vec2 vPool; varying vec3 vW;
        void main() {
          vRoad = aRoad; vMore = aMore; vPool = aPool; vW = position;
          gl_Position = vec4((aRoad.x - ${f1(FAR_OFF + LAID.from)}) / ${f1((LAID.to - LAID.from) / 2)} - 1.0, (aPool.y - ${f1(LAID.near)}) / ${f1((LAID.far - LAID.near) / 2)} - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vRoad; varying vec2 vMore; varying vec2 vPool; varying vec3 vW;
        uniform sampler2D detail; uniform vec3 slabTint; uniform vec3 band_; uniform float lampOut[16]; uniform float own; uniform vec3 pitPaint[8]; uniform vec3 pitTrim[8];
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        ${BAR}
        ${WHEELS}
        #define LANE step(-1.5, vPool.x)
        #define JOINT ${JOINT}
        ${floor}
        void main() {
          float d = vRoad.y, half_ = vRoad.w;
          // From far enough off that no stone is seen: those are for whoever looks at it to add.
          ${tarmac('60.0')}
          float used = 0.0;
          ${PLACED}
          ${IN_PITS}
          float pool = ${wet}.0 * smoothstep(0.40, 0.62, wide * 0.55 + mid * 0.45 + edge * 0.12 - rubber * 0.10);
          // Concrete drinks more of it, and what the drain is for stands in the drain.
          pool = max(pool * (1.0 - 0.45 * slabbed), ${wet}.0 * sunk);
          ${lite ? `
          tar *= 1.0 - JOINTED * slabbed * 0.62 * (1.0 - smoothstep(0.008, 0.016 + pu, JOINT)) * min(1.0, 0.016 / pu);
          float gone = used, cloud = 1.0 - smoothstep(0.52, 0.66, mid);
          ${PAINTED}
          tar *= 1.0 - ${wet}.0 * 0.45 * (1.0 - 0.75 * isPaint);
          pool *= 1.0 - 0.7 * isPaint;` : 'float isPaint = 0.0;'}
          gl_FragColor = vec4(sqrt(clamp(tar, 0.0, 1.0)), ${wet ? 'pool' : DRY});
        }`
    });
    const scene = new THREE.Scene();
    // One over the other in the order given, whichever way the pits lie: without a depth it would go by where their middles are.
    parts.forEach((g, k) => {
      const m = new THREE.Mesh(g, look);
      m.frustumCulled = false;
      m.renderOrder = k;
      scene.add(m);
    });
    const was = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.enabled };
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0, 1);
    renderer.setRenderTarget(film);
    renderer.clear();
    renderer.render(scene, new THREE.Camera());
    // Read back so that it can be packed as the other sheets are, and lies on the card once.
    // It is asked for and not waited for, or the page would stand still until the card had painted it.
    const read = squashShot(renderer, film, 0, () => over).then(async small => {
      if (small || over) return small;
      const px = new Uint8ClampedArray(w * h * 4);
      await renderer.readRenderTargetPixelsAsync(film, 0, 0, w, h, px);
      const whole = new THREE.Texture(new ImageData(px, w, h) as unknown as HTMLImageElement);
      whole.flipY = false;
      return whole;
    });
    renderer.setRenderTarget(was.target);
    renderer.setClearColor(was.color, was.alpha);
    renderer.shadowMap.enabled = was.shadow;
    look.dispose();
    for (const g of parts) g.dispose();
    laying = read.then(sheet => {
      if (!sheet) return;
      if (over) return sheet.dispose();
      sheet.minFilter = THREE.LinearMipmapLinearFilter;
      sheet.anisotropy = lite ? 4 : 8;
      sheet.needsUpdate = true;
      laid.value = handed(sheet);
      // A card that was taken away meanwhile gives nothing back; the circuit is loaded again then.
    }, () => {}).finally(() => film.dispose());
  };
  /** The lane and the boxes as they are drawn: off that sheet, with what is only seen from close by laid over it, and at `low` nothing at all. */
  const pits = dress(new THREE.MeshStandardMaterial({ name: 'pits', roughness: 0.85, metalness: 0 }), s => {
    worldPos(s, 'attribute vec4 aRoad; attribute vec2 aPool; varying vec4 vRoad; varying vec2 vPool;', 'vRoad = aRoad; vPool = aPool;');
    Object.assign(s.uniforms, colours, { laid });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
      varying vec4 vRoad; varying vec2 vPool; uniform sampler2D laid; uniform vec3 pitPaint[8]; uniform vec3 pitTrim[8];
      ${BAR}
      #define JOINT ${JOINT}
      ${floor}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        float indoors = 0.0, gDark = 1.0;
        float gShade = sheet(vW.xz).b;
        vec4 down = texture2D(laid, vec2((vRoad.x - ${f1(FAR_OFF + LAID.from)}) / ${f1(LAID.to - LAID.from)}, (vPool.y - ${f1(LAID.near)}) / ${f1(LAID.far - LAID.near)}));
        vec3 tar = down.rgb * down.rgb;
        #ifdef LITE
        float isPaint = 0.0;
        #else
        ${PLACED}
        // Black with rubber or oil, there is no paint left.
        float gone = 1.0 - smoothstep(0.030, 0.075, dot(tar, vec3(0.3333))), cloud = 1.0;
        float close = 1.0 / (1.0 + vViewPosition.z * vViewPosition.z * 0.006);
        float fine = texture2D(detail, vW.xz * 0.42).r;
        float grain = texture2D(detail, vW.xz * 2.3).b;
        tar *= 1.0 + close * (grain - 0.42);
        float slabbed = step(${f1(MIDDLE + LANE_HALF)}, o) * step(-119.0, u) * step(u, 107.0);
        tar *= 1.0 - JOINTED * slabbed * 0.62 * (1.0 - smoothstep(0.008, 0.016 + pu, JOINT)) * min(1.0, 0.016 / pu);
        // A grating over the drain every so often, whose bars are only to be told apart from close by.
        tar *= 1.0 + slabbed * bar(abs(o - 10.77), -1.0, 0.13, po) * bar(mod(x + 5.6, 12.5), 0.0, 0.6, pu) * (1.0 - smoothstep(0.01, 0.04, pu)) * (1.6 * smoothstep(0.25, 0.40, abs(fract(u / 0.075) - 0.5)) - 0.65);
        ${PAINTED}
        #endif
        float pool = ${wet ? 'down.a * (1.0 - 0.7 * isPaint)' : '0.0'};
        ${wet ? '#ifndef LITE\n        tar *= 1.0 - 0.45 * (1.0 - 0.75 * isPaint);\n        #endif' : ''}
        diffuseColor.rgb = tar;`
      )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${wet ? 'mix(0.30, 0.055, pool)' : 'down.a - 0.12 * isPaint'};`)
      .replace('#include <normal_fragment_maps>', NORMAL);
    shaded(s);
    mirrored(s);
  });

  const kerb = dress(new THREE.MeshStandardMaterial({ name: 'kerb', roughness: 0.6 }), s => {
    worldPos(s, 'attribute vec4 aRoad; varying vec4 vRoad;', 'vRoad = aRoad;');
    const [a, b] = def.kerb.map(c => vec3(new THREE.Color(c)));
    Object.assign(s.uniforms, { pace });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRoad; uniform float pace;').replace(
      '#include <map_fragment>',
      /* glsl */ `
      float gDark = 1.0;
      float gShade = sheet(vW.xz).b;
      float w = fract(vRoad.x / ${f1(local.kerb.block * 2)});
      float f = max(fwidth(vRoad.x / ${f1(local.kerb.block * 2)}), 0.0005);
      float band = clamp((abs(w - 0.5) - 0.25) / f + 0.5, 0.0, 1.0);
      // Two colours while a block stays for four pictures or more, and none by the time it would be gone after two: seen for one picture alone the whole kerb would flash.
      band = mix(band, 0.5, max(smoothstep(0.25, 0.7, f), smoothstep(0.25, 0.5, pace / ${f1(local.kerb.block)})));
      float grime = texture2D(detail, vW.xz * 0.31).r;
      vec3 c = mix(${a}, ${b}, band);
      // Tyres drag their rubber along the front of it and never reach the back; the paint has gone from the ribs they ride.
      float streaks = texture2D(detail, vec2(vRoad.x * 0.016, vRoad.y * 0.9)).r;
      float chips = texture2D(detail, vW.zx * 0.83).b;
      // Years of sun and wheels: bare concrete shows where it has flaked, and the rest has gone pale.
      vec3 bare = ${rgb([0.20, 0.19, 0.18].map((v, k) => v * (0.6 + 0.4 * local.tar[k])))};
      c = mix(c, mix(bare, vec3(dot(c, vec3(0.33))), 0.4), ${f1(0.34 * (1 - local.kerb.paint))});
      c = mix(c, bare, smoothstep(0.42, 0.53, chips * 0.6 + streaks * 0.2 + grime * 0.2 - ${f1(0.19 * local.kerb.paint)}) * 0.8) * (0.55 + 0.6 * grime);
      c = mix(c, vec3(0.045), (1.0 - smoothstep(0.05, 0.75, vRoad.y)) * smoothstep(0.36, 0.62, streaks) * 0.62);
      // Cast in short ribs across the way of the wheels, and dark where its back edge meets the grass.
      float ribPx = fwidth(vRoad.x) * 3.0, rib = sin(vRoad.x * 12.566) * (1.0 - smoothstep(0.15, 0.6, ribPx)) * smoothstep(0.02, 0.12, vRoad.y) * (1.0 - smoothstep(1.0, 1.12, vRoad.y));
      c *= 1.0 + 0.10 * rib;
      c *= 1.0 - 0.55 * smoothstep(1.08, 1.20, vRoad.y);
      float pool = ${wet}.0 * smoothstep(0.5, 0.7, grime) * 0.6, isPaint = 0.55, indoors = 0.0;
      diffuseColor.rgb = c * ${wet ? '0.56' : '0.9'};`
    )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${wet ? 'mix(0.26, 0.10, pool)' : '0.62 - 0.1 * rib'};`)
      .replace('#include <normal_fragment_maps>', 'vec3 way = normalize(dFdx(vW) * dFdx(vRoad.x) + dFdy(vW) * dFdy(vRoad.x) + 1e-6);\nnormal = normalize(normal + (viewMatrix * vec4(way, 0.0)).xyz * cos(vRoad.x * 12.566) * 0.20 * (1.0 - smoothstep(0.15, 0.6, ribPx)) * smoothstep(0.02, 0.12, vRoad.y));');
    mirrored(s);
    shaded(s);
  });

  const g = def.grass;
  const ground = dress(new THREE.MeshStandardMaterial({ name: 'ground', roughness: 0.96 }), s => {
    worldPos(s, 'attribute vec4 aSide; varying vec4 vSide;', 'vSide = aSide;');
    Object.assign(s.uniforms, { cover: { value: map.cover }, cbox: { value: map.coverBox } }, banks);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSide;\nuniform sampler2D cover; uniform vec4 cbox; uniform highp sampler2D shore; uniform vec4 shoreBox;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        float gDark = 1.0;
        vec3 sh = sheet(vW.xz);
        float gShade = sh.b;
        // vSide, on the verge alone: how much it is run over, centimetres out from the tarmac, whether there is a kerb, and centimetres to the wall. The land has none of it.
        float verge = step(5.0, vSide.w), out_ = vSide.y * 0.01, outPx = fwidth(vSide.y) * 0.01 + 0.002, kerbed = vSide.z * 0.01;
        #ifdef LITE
        vec3 once = texture2D(detail, vW.xz * 0.40).rgb;
        float blade = once.g, stones = once.b;
        #else
        float blade = texture2D(detail, vW.xz * 0.36).g;
        float stones = texture2D(detail, vW.xz * 0.5).b;
        #endif
        float tuft = texture2D(detail, vW.zx * 0.071 + 0.3).g;
        float field = texture2D(detail, vW.xz * 0.0091).g;
        float far = smoothstep(30.0, 260.0, vViewPosition.z);
        float near2 = 1.0 / (1.0 + vViewPosition.z * vViewPosition.z * 0.004);
        #ifndef LITE
        float fineBlade = texture2D(detail, vW.zx * 1.7).g;
        blade = mix(blade, blade * 0.5 + fineBlade * 0.62, near2);
        stones = mix(stones, stones * 0.45 + texture2D(detail, vW.zx * 1.9).b * 0.75, near2);
        #endif
        float l = 0.30 + mix(1.12 * blade, 0.56, far) + 0.5 * (tuft - 0.5) + 0.7 * (field - 0.5);
        float patch_ = texture2D(detail, vW.zx * 0.0237 + 0.17).g;
        vec3 turf = mix(vec3(0.050, 0.066, 0.020), vec3(0.122, 0.128, 0.046), clamp(field * 0.7 + tuft * 0.35 + patch_ * 0.5 - 0.30, 0.0, 1.0)) * vec3(${g.map(v => v.toFixed(3)).join(', ')});
        // Straw where it dries out first, and earth where it has worn through; single bents catch the light.
        turf = mix(turf, vec3(0.190, 0.158, 0.082), smoothstep(0.50, 0.78, tuft * 0.45 + patch_ * 0.65) * 0.62);
        float worn_ = patch_ * 0.6 + mix(blade, 0.5, far) * 0.45 + ${(def.bare * 0.17 - 0.05).toFixed(3)};
        turf = mix(turf, ${rgb(def.soil)}, smoothstep(0.60, 0.72, worn_) * ${(0.25 + def.bare * 0.75).toFixed(3)});
        #ifndef LITE
        turf *= 1.0 + 0.9 * near2 * smoothstep(0.62, 0.85, fineBlade);
        #endif
        // Mown in bands the width of the machine, the shorter grass by the road paler than the rest.
        turf *= 1.0 + verge * ${f1(0.075 * local.kept)} * (smoothstep(-0.25, 0.25, sin(out_ * 1.571)) * 2.0 - 1.0) * (1.0 - smoothstep(0.25, 0.9, outPx));
        vec3 col = turf * l;
        // Woods, fields, yards: the edge between them frayed so that it never looks like a map.
        vec4 cv = texture2D(cover, (vW.xz + (vec2(tuft, field) - 0.5) * 9.0 - cbox.xy) * cbox.zw);
        col = mix(col, cv.rgb * cv.rgb * (0.62 + 0.75 * blade * (1.0 - far) + 0.36 * far + 0.5 * (tuft - 0.5)), cv.a);
        // Gravel: every stone close to, then only the tone of the bed. Coarse grain further off, seen along the ground, looks like planks.
        float granular = 1.0 / (1.0 + vViewPosition.z * vViewPosition.z * 0.0055);
        #ifndef LITE
        float pebble = mix(stones, texture2D(detail, vW.xz * 1.1 + 0.37).b, 0.5);
        #else
        float pebble = stones;
        #endif
        vec3 grit = mix(${rgb(local.grit[0])}, ${rgb(local.grit[1])}, smoothstep(0.35, 0.65, patch_)) * (0.80 + 0.36 * field);
        grit *= 1.0 + (0.05 + 1.80 * granular) * (pebble - 0.42);
        grit = mix(grit, grit * vec3(0.62, 0.58, 0.55), smoothstep(0.56, 0.72, tuft * 0.5 + blade * 0.5) * 0.7 * granular);
        // Raked along the road, and never quite straight.
        grit *= 1.0 + 0.12 * verge * sin((out_ + (field - 0.5) * 1.5) * 15.7) * (1.0 - smoothstep(0.025, 0.11, outPx));
        float gv = smoothstep(0.34, 0.60, sh.r + (tuft - 0.5) * 0.35 + (blade - 0.5) * 0.2);
        // What tyres have worn away: a hand of bare earth along the tarmac, more where cars run wide, and a strip behind the kerbs with the grass coming back into it in tongues.
        float ragged = (tuft - 0.5) * 1.5 + (blade - 0.5) * 0.7, from = 1.15 * kerbed;
        float wide_ = ${f1(BALD.edge - 0.24 * local.kept)} + ${f1(BALD.worn)} * vSide.x * 0.01;
        float bald = verge * (1.0 - smoothstep(wide_ - 0.25, wide_ + 0.25 + outPx, out_ - from + ragged)) * ${def.street ? '0.0' : '1.0'};
        // And a gritty line at the foot of the barrier, where no machine reaches.
        bald = max(bald, 0.6 * verge * smoothstep(vSide.w * 0.01 - 0.7, vSide.w * 0.01 - 0.3, out_ + ragged * 0.3));
        col = mix(col, ${rgb([0.150, 0.118, 0.080].map((v, k) => v * 0.6 + local.grit[0][k] * 0.3))} * (0.50 + 0.9 * mix(blade, stones, 0.5)), bald * 0.86);
        col = mix(col, grit, gv);
        // Where a bed ends its stones are trodden into the wet earth.
        col *= 1.0 - 0.9 * gv * (1.0 - gv);
        float tv = smoothstep(0.40, 0.58, sh.g + (blade - 0.5) * 0.12);
        {
          // Hard standing: old tarmac gone grey, stained in clouds, darker where water lies and dry.
          #ifndef LITE
          float tarred = texture2D(detail, vW.xz * 0.42).r;
          float cloud = texture2D(detail, vW.zx * 0.083).r, old = texture2D(detail, vW.xz * 0.0113).r;
          #else
          float tarred = once.r, cloud = tuft, old = field;
          #endif
          vec3 yard = vec3(0.122, 0.117, 0.110) * (0.62 + 0.42 * tarred + 0.42 * (cloud - 0.5) + 0.6 * (old - 0.5));
          yard *= 1.0 - 0.24 * smoothstep(0.50, 0.64, cloud * 0.6 + old * 0.4);
          col = mix(col, yard, tv);
        }
        // Ground too steep to pave or to mow: a wall of cut stone in a town, bare rock and earth in the country.
        vec3 slope = normalize(cross(dFdx(vW), dFdy(vW)));
        float steep = (1.0 - smoothstep(${def.street === 'riviera' ? '0.60, 0.74' : '0.62, 0.80'}, abs(slope.y)));
        ${def.street ? '// Beside the road a town holds its banks up with masonry.\nsteep = max(steep, (1.0 - smoothstep(0.90, 0.955, abs(slope.y))) * smoothstep(0.02, 0.16, texture2D(gmap, (vW.xz - gbox.xy) * gbox.zw, 5.0).g));' : ''}
        ${def.street === 'riviera' ? /* glsl */ `
        {
          // Flat ground is paved in pale slabs, weathered; whatever tilts is garden: ivy, lavender, dry grass.
          vec2 slab = abs(fract(vW.xz / 1.4) - 0.5);
          float near3 = 1.0 - smoothstep(14.0, 70.0, vViewPosition.z);
          float lines = smoothstep(0.470, 0.492, max(slab.x, slab.y)) * near3;
          float worn = texture2D(detail, vW.xz * 0.13).r;
          vec3 paving = vec3(0.225, 0.205, 0.170) * (0.66 + 0.55 * worn + 0.5 * (field - 0.5)) * (1.0 + 0.16 * (hash(floor(vW.xz / 1.4)) - 0.5) * near3) * (1.0 - 0.35 * lines);
          col = mix(col, paving, 0.85 * (1.0 - tv));
          float planted = (1.0 - smoothstep(0.955, 0.990, abs(slope.y) + 0.03 * (tuft - 0.5)));
          float leafy = texture2D(detail, vW.xz * 0.19).g;
          vec3 bed = mix(vec3(0.030, 0.050, 0.017), vec3(0.085, 0.092, 0.036), smoothstep(0.35, 0.65, tuft * 0.6 + leafy * 0.4)) * (0.45 + 1.1 * blade);
          bed = mix(bed, vec3(0.150, 0.122, 0.078) * (0.5 + stones), smoothstep(0.55, 0.68, patch_ * 0.6 + leafy * 0.4) * 0.8);
          col = mix(col, bed, planted);
          tv *= 1.0 - planted;
        }` : ''}
        if (steep > 0.0) {
          vec2 su = vec2(abs(slope.x) > abs(slope.z) ? vW.z : vW.x, vW.y);
          float rough1 = texture2D(detail, su * vec2(0.11, 0.16)).b;
          float rough2 = texture2D(detail, su * vec2(0.021, 0.034) + 0.37).b;
          ${def.street ? /* glsl */ `
          // Courses are cut for the slope they lie on, by halves, or a gentle bank would be faced with slabs the size of a car.
          su.y *= exp2(clamp(floor(0.5 - log2(max(0.1, sqrt(1.0 - min(1.0, slope.y * slope.y))))), 0.0, 3.0));
          vec2 course = su / vec2(1.15, 0.55);
          course.x += 0.5 * mod(floor(course.y), 2.0) + 0.3 * hash(vec2(floor(course.y), 3.0));
          vec2 f = abs(fract(course) - 0.5);
          float fade = 1.0 - smoothstep(30.0, 120.0, vViewPosition.z);
          float mortar = max(smoothstep(0.45, 0.49, f.x), smoothstep(0.42, 0.48, f.y)) * fade;
          vec3 stone = vec3(0.34, 0.30, 0.235) * (0.62 + 0.62 * rough1 + 0.7 * (rough2 - 0.5)) * (1.0 + 0.34 * (hash(floor(course)) - 0.5) * fade);
          stone *= 1.0 - 0.5 * mortar;
          stone = mix(stone, vec3(0.10, 0.105, 0.05) * (0.5 + rough1), smoothstep(${def.street === 'riviera' ? '0.36, 0.78' : '0.60, 0.74'}, rough2) * 0.85);` : /* glsl */ `
          vec3 stone = mix(${rgb(def.soil.map((v, k) => (v + [0.2, 0.165, 0.115][k]) / 2))}, turf * 1.1, smoothstep(0.42, 0.6, rough2)) * (0.55 + 0.9 * rough1);`}
          col = mix(col, stone, steep);
          tv *= 1.0 - steep;
        }
        float lapped = 0.0;
        {
          // Down by the water: a dark wet line, and above it mud and stones where no grass holds.
          float over_ = vW.y - texelFetch(shore, clamp(ivec2(floor((vW.xz - shoreBox.xy) * shoreBox.z + 0.5)), ivec2(0), textureSize(shore, 0) - 1), 0).g + (blade - 0.5) * 0.30 + (tuft - 0.5) * 0.5;
          float strand = (1.0 - smoothstep(0.40, 0.75, over_)) * step(over_, 50.0) * (1.0 - tv);
          col = mix(col, vec3(0.150, 0.124, 0.086) * (0.45 + 1.1 * stones) * (0.7 + 0.6 * tuft), strand);
          lapped = (1.0 - smoothstep(0.10, 0.32, over_));
          col *= 1.0 - 0.58 * lapped;
        }
        float pool = 0.0, isPaint = 0.0, indoors = 0.0;
        #if ${wet}
          // Paving takes the rain as the road does; earth and gravel only go dark with it.
          pool = tv * smoothstep(0.42, 0.62, texture2D(detail, vW.xz * 0.0113).r * 0.5 + texture2D(detail, vW.zx * 0.083).r * 0.5);
          col *= mix(mix(0.62, 0.48, gv), 0.40 - 0.12 * pool, tv);
        #endif
        diffuseColor.rgb = col;`
      )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${def.wet ? 'mix(0.62, mix(0.30, 0.06, pool), tv)' : 'mix(0.97, 0.34, lapped)'};`)
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #ifndef LITE
        float near = 1.0 / (1.0 + vViewPosition.z * vViewPosition.z * 0.0016) * (1.0 - tv);
        vec2 e = vec2(0.004, 0.0);
        vec2 guv = vW.xz * mix(0.36, 0.5, step(0.5, gv));
        vec3 pick = mix(vec3(0.0, 1.0, 0.0), vec3(0.0, 0.0, 1.0), step(0.5, gv));
        float h0 = dot(texture2D(detail, guv).rgb, pick);
        vec2 dh = vec2(dot(texture2D(detail, guv + e.xy).rgb, pick), dot(texture2D(detail, guv + e.yx).rgb, pick)) - h0;
        normal = normalize(normal - (viewMatrix * vec4(dh.x, 0.0, dh.y, 0.0)).xyz * 1.6 * near);
        #endif`
      );
    mirrored(s);
    if (wet) s.fragmentShader = s.fragmentShader.replace('float shows = shineOn *', 'float shows = tv * shineOn *');
    // Its blades point every way at once: shining as one sheet, a wet field under a grey sky looks like snow.
    if (wet) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(0.22, 1.0, tv); reflectedLight.indirectSpecular *= mix(0.45, 1.0, tv);');
    shaded(s);
  });

  /** Vertex-coloured concrete, steel and paint: aFin is roughness and metalness. */
  const [props, propsMany] = [0, 1].map(() => dress(new THREE.MeshStandardMaterial({ name: 'props', vertexColors: true, side: THREE.DoubleSide }), s => {
    worldPos(s, 'attribute vec2 aFin; varying vec2 vFin; centroid varying float vLit;', 'vFin = vec2(aFin.x, aFin.y > 7.5 ? 0.8 : aFin.y > 3.5 ? 0.05 : aFin.y); vLit = aFin.y > 7.5 ? aFin.y - 8.0 : aFin.y > 3.5 ? aFin.y - 4.0 : 0.0;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFin; centroid varying float vLit;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        // Under a garage's lamps (underLamps in build.ts): dry, out of most of the daylight, and lit by them.
        float roofed = step(0.05, vLit);
        vec3 gn = abs(normalize(cross(dFdx(vW), dFdy(vW))));
        vec2 puv = gn.y > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y);
        float grime = texture2D(detailN, puv * 0.24).b;
        float stain = texture2D(detailN, vec2(puv.x * 0.11, puv.y * 0.02)).b;
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.5 * grime + 0.26 * stain, clamp(1.0 - vFin.y, 0.0, 1.0))${wet ? ' * mix(1.0, 0.58 + 0.24 * smoothstep(0.35, 0.65, stain), step(vFin.y, 0.5) * (1.0 - roofed))' : ''};
        vec3 sh = texture2D(gmap, (vW.xz - gbox.xy) * gbox.zw, 2.5).rgb; float indoors = smoothstep(0.5, 0.9, sh.r * sh.g); float gShade = 1.0; float gDark = (1.0 - 0.8 * indoors) * (1.0 - 0.55 * roofed);`
      )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vFin.x${wet ? ' * mix(0.6, 1.0, roofed)' : ''};`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y > 1.5 ? 0.0 : vFin.y;')
      // Far enough off for its folds to be thinner than a pixel, a rail is one dull strip: its lit edges on their own break up into dashes that run along it.
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        float fine_ = smoothstep(0.02, 0.08, abs(dFdy(vViewPosition.y))) * step(vFin.y, 1.5);
        vec3 stood = (vec4(normal, 0.0) * viewMatrix).xyz;
        // Bare metal, that is, and not what is painted: that is 0.3, which a half float makes a hair more of.
        if (vFin.y > 0.35 && abs(stood.y) < 0.995) normal = normalize((viewMatrix * vec4(stood.x, stood.y * (1.0 - fine_), stood.z, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 / max(1.0, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) / mix(60.0, 1.1, fine_));\n#include <opaque_fragment>')
      // A metalness of two is the mark of a lamp.
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * vec3(0.40, 0.32, 0.21) * indoors + diffuseColor.rgb * ${LAMPLIGHT} * max(0.0, vLit - 0.1); if (vFin.y > 1.5) { totalEmissiveRadiance = vColor.rgb; diffuseColor.rgb = vec3(0.0); }`);
    // The sun is no more seen in a floor under a roof than it is through the roof.
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 1.0 - roofed;');
    shaded(s);
  }));
  const wall = props;

  const rail = dress(new THREE.MeshStandardMaterial({ name: 'rail', vertexColors: true, side: THREE.DoubleSide, metalness: 0.7 }), s => {
    worldPos(s, 'varying vec2 vRail; centroid varying vec3 vFace;', 'vRail = uv; vFace = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vRail; centroid varying vec3 vFace;${RAILS}`)
      .replace('#include <map_fragment>', /* glsl */ `
        // Which side of it is seen goes by where the eye is: a mirror turns the triangles round.
        float front = dot(vFace, cameraPosition - vW) > 0.0 ? 1.0 : -1.0;
        vec2 px = max(fwidth(vRail), 1e-4);
        vec3 fold = rail(vRail, px, front);
        // Galvanized, each length weathered in its own way, dull at the foot and scuffed black where cars have been along it.
        float dull = texture2D(detailN, vec2(vRail.x * 0.11, vRail.y * 0.31)).b, run = texture2D(detailN, vec2(vRail.x * 0.021, vRail.y * 0.8)).b;
        float sheet_ = 0.90 + 0.20 * hash(vec2(floor(vRail.x / 4.0), floor(vRail.y * 3.0612)) + 3.0);
        diffuseColor.rgb *= vec3(0.36, 0.375, 0.39) * mix(sheet_, 1.0, smoothstep(0.5, 2.0, px.x)) * (0.70 + 0.6 * dull) * fold.y * (0.70 + 0.30 * smoothstep(0.0, 0.16, vRail.y));
        float scuff = smoothstep(0.55, 0.70, run) * front;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), 0.55 * max(scuff, 0.0));
        ${wet ? 'diffuseColor.rgb *= 0.82;' : ''}
        vec3 sh = texture2D(gmap, (vW.xz - gbox.xy) * gbox.zw, 2.5).rgb; float indoors = smoothstep(0.5, 0.9, sh.r * sh.g); float gShade = 1.0; float gDark = (1.0 - 0.8 * indoors) * fold.y;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.72, ${wet ? '0.34' : '0.48'} + 0.2 * dull, fold.z);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vFace) * front + vec3(0.0, fold.x, 0.0), 0.0)).xyz);')
      // A sun low behind the car would light the crests as lamps, and where they are a pixel high that is a row of sparks.
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 / max(1.0, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) / mix(1.0, 6.0, fold.z));\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vec3(0.40, 0.32, 0.21) * indoors;');
    shaded(s);
  });

  const painted = (map: THREE.Texture): THREE.MeshStandardMaterial => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return dress(new THREE.MeshStandardMaterial({ name: 'boards', map, roughness: def.wet ? 0.3 : 0.55, side: THREE.DoubleSide, color: 0xdddddd }), s => {
      // Seen from behind, a board is a dull steel sheet on two uprights, not its own mirror image.
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) { float rib_ = fract(vMapUv.x * 8.0), ribPx = fwidth(vMapUv.x) * 8.0; diffuseColor.rgb = vec3(0.200, 0.205, 0.212) * (1.0 - 0.45 * smoothstep(0.40 - ribPx, 0.40 + ribPx, abs(rib_ - 0.5)) * (1.0 - smoothstep(0.1, 0.4, ribPx))); }');
    });
  };
  const boardsMat = painted(boards);
  const signsMat = painted(signs);

  const mood = createMood(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, homeOf(def.country), id => TEAM_IDS.indexOf(id as (typeof TEAM_IDS)[number]));
  /** What a club wears: its team's two colours, one team after another. */
  const strips = TEAM_IDS.slice(0, TEAMS_CHEERED).flatMap(id => [TEAMS[id].base, TEAMS[id].second]).map(hex => {
    const c = new THREE.Color(hex);
    // Cloth is never as white or as bright as paint.
    return `vec3(${[c.r, c.g, c.b].map(v => (0.02 + v * 0.7).toFixed(3)).join(', ')})`;
  });
  const crew = audience(def);
  const crowd = dress(new THREE.MeshStandardMaterial({ name: 'crowd', map: assets.crowd, roughness: 0.95 }), s => {
    Object.assign(s.uniforms, moodOf(mood));
    // `seating` hands over seats along and height up in the uv, the colour of the seats, and in aFin the row and what it is and how full (`sat` in `seats.ts`), less than nought where the seats run the other way.
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color; attribute vec2 aFin;\nvarying vec2 vSeat; varying vec3 vPaint; varying vec2 vRow; varying vec4 vFrom;')
      .replace('#include <uv_vertex>', /* glsl */ `#include <uv_vertex>
        vSeat = uv; vPaint = color; vRow = aFin;
        // Where on the map the row's first seat would be, and which way is to the right of whoever looks at it: every seat then knows its own place.
        vec2 right = normalize(vec2(normal.z, -normal.x));
        vFrom = vec4(position.xz - right * (aFin.y < 0.0 ? -uv.x : uv.x) * ${PITCH.toFixed(2)}, right);`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vSeat; varying vec3 vPaint; varying vec2 vRow; varying vec4 vFrom;
        vec4 draw(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxyz + q.yzzx) * q.zyxy); }
        vec3 shirt(float k) {
          int n = int(k * 24.0);
          return n < 3 ? vec3(0.42, 0.04, 0.035) : n < 8 ? vec3(0.72, 0.71, 0.68) : n < 9 ? vec3(0.62, 0.4, 0.06) : n < 11 ? vec3(0.03, 0.06, 0.2) : n < 12 ? vec3(0.05, 0.17, 0.1)
            : n < 16 ? vec3(0.035, 0.036, 0.045) : n < 17 ? vec3(0.5, 0.17, 0.06) : n < 19 ? vec3(0.27, 0.4, 0.55) : n < 21 ? vec3(0.2, 0.2, 0.22) : n < 22 ? vec3(0.45, 0.38, 0.28) : n < 23 ? vec3(0.2, 0.04, 0.09) : vec3(0.5, 0.3, 0.33);
        }
        ${BLOCKS}
        const vec3 CLUB[${strips.length}] = vec3[${strips.length}](${strips.join(', ')});
        const vec3 HOME = vec3(${crew.home}), AWAY = vec3(${crew.away});
        /** What whoever has that place wears, \`k\` their luck. Friends come together, so the home colours come in knots of two dozen seats. */
        vec3 worn_(vec2 p, float k) {
          ${wet ? 'if (fract(k * 31.7) < 0.55) { float c = fract(k * 91.3); return c < 0.4 ? vec3(0.42, 0.45, 0.47) : c < 0.62 ? vec3(0.55, 0.42, 0.05) : c < 0.8 ? vec3(0.04, 0.1, 0.3) : c < 0.92 ? vec3(0.05, 0.13, 0.08) : vec3(0.4, 0.05, 0.05); }' : ''}
          vec4 c = draw(floor(vec2(p.x / 7.0 + p.y * 0.37, p.y / 4.0)) + 211.0);
          float own = fract(k * 13.7), club = clubOf(blockOf(p));
          if (club >= 0.0 && own < 0.8) return CLUB[int(club) * 2 + (own < 0.45 ? 0 : 1)];
          if (c.x < ${(crew.share / 0.75).toFixed(3)} && own < 0.75) return own < 0.48 ? HOME : AWAY;
          ${crew.warm > 0 ? 'if (own > 0.82) return vec3(0.68, 0.66, 0.61);' : ''}
          return shirt(k);
        }
        ${BAR}
        ${NEAR}
        ${ACTS}`
      )
      .replace(
        '#include <map_pars_fragment>',
        /* glsl */ `#include <map_pars_fragment>
        // Picture \`n\` of the sheet, sitting ones first, at \`x\` metres to the right of its middle and \`h\` up; \`flip\` is less than nought for the other way round.
        vec4 picture(float n, float up, float flip, float x, float h, vec2 gx, vec2 gy) {
          float tall = mix(${SHEET.low}.0, ${SHEET.tall}.0, up);
          vec2 dot_ = vec2(${SHEET.wide / 2}.0 + x * flip * ${(SHEET.wide / SHEET.span).toFixed(3)}, h * ${(SHEET.tall / SHEET.high).toFixed(3)});
          // Never nearer to the edge of the picture than one look takes in, or the next one shows through.
          vec2 rim = clamp(0.5 * vec2(${SHEET.w}.0, ${SHEET.h}.0) * max(abs(gx), abs(gy)), 1.0, 24.0);
          if (h < 0.0 || abs(dot_.x - ${SHEET.wide / 2}.0) > ${SHEET.wide / 2}.0 || dot_.y > tall) return vec4(0.0);
          dot_ = clamp(dot_, rim, vec2(${SHEET.wide}.0, tall) - rim);
          float row = floor(n / ${SHEET.across}.0);
          return textureGrad(map, vec2(n - row * ${SHEET.across}.0 + dot_.x / ${SHEET.wide}.0, ${SHEET.h}.0 - row * ${SHEET.low + SHEET.tall}.0 - ${SHEET.low}.0 - up * ${SHEET.tall}.0 + dot_.y) / vec2(${SHEET.across}.0, ${SHEET.h}.0), gx * vec2(flip, 1.0), gy * vec2(flip, 1.0));
        }
        // Only what is to be dyed has more green in it than anything else. It is a middle grey by its light, which leaves its folds to put on the cloth.
        vec3 dyed(vec3 body, vec3 cloth) {
          float dye = max(0.0, body.g - max(body.r, body.b));
          return vec3(body.r, body.g - dye, body.b) + cloth * min(1.5, dye * 2.2);
        }
        // Whoever has that seat, \`x\` metres to the right of its middle and \`h\` up: their colour, and how much of them there is. One look at the sheet.
        vec4 person(vec2 id, vec4 lot, float full, float x, float h, float to, vec2 gx, vec2 gy, float calm) {
          vec4 block = blockOf(id);
          vec2 in_ = vec2(mod(id.x, ${AISLE}.0), mod(mod(id.y, ${ROWS}.0), ${BLOCK}.0));
          // The three with their drums sit down at the front of their club.
          bool drums = clubOf(block) >= 0.0 && in_.y == 2.0 && (in_.x == 9.0 || in_.x == 11.0 || in_.x == 13.0) && full > 0.1;
          if (lot.z > full && !drums) return vec4(0.0);
          vec4 more = draw(id.yx * 1.7 + 91.0), four = draw(vec2(floor((id.x + 2.0 * mod(id.y, 2.0)) / 4.0), id.y * 1.3 + 57.0));
          vec2 at = vFrom.xy + vFrom.zw * to * (id.x + 0.5) * ${PITCH.toFixed(2)};
          vec3 go = near(at, vFrom.zw);
          vec2 by = waved(at), jolt = shaken(at, lot.w);
          float flip = more.y > 0.5 ? 1.0 : -1.0, base = mood.x + 0.6 * go.z;
          vec4 now = acts(base, go.x, go.y * flip, go.z, by.x, by.y, jolt.x, jolt.y, more.x, lot.w, lot.x, more.w, four.x, four.y, block.x, block.y, length((in_ - vec2(11.5, 3.5)) * vec2(0.6, 0.85)), calm);
          float who = floor(lot.x * ${SHEET.people}.0);
          // Not everybody has brought a child.
          if (who == 9.0 && more.z > 0.45) who = 1.0;
          ${wet ? 'bool caped = fract(lot.y * 31.7) < 0.55; /* Nobody sits in the rain with bare arms. */ if (more.w < 0.75 || caped) who = more.z < 0.5 ? 2.0 : 6.0;'
    : crew.warm > 0 ? `if (more.z > ${(1 - crew.warm).toFixed(2)}) who = more.z * 97.0 - floor(more.z * 97.0) < 0.5 ? 4.0 : 10.0;`
      : crew.warm < 0 ? `if (more.z > ${(1 + crew.warm).toFixed(2)}) who = more.z * 97.0 - floor(more.z * 97.0) < 0.5 ? 2.0 : 6.0;` : ''}
          // And those who have come for something else: one in three hundred sleeps through all of it but the end, some read, and one or two have an air horn.
          float odd = fract(lot.y * 487.3);
          if (drums) now = vec4(calm < 0.5 && base + go.x > 0.2 && turn(clock * (1.75 + 0.45 * block.x)) < 0.5 ? ${EXTRA.beat}.0 : ${EXTRA.drum}.0, 0.0, 0.0, 0.0);
          else if (odd < 0.0035) { if (go.z < 0.85) now = vec4(${EXTRA.asleep}.0, 0.0, 0.0, 0.0); }
          else if (now.x < 3.5 && odd < 0.013) now.x = odd < 0.008 ? ${EXTRA.read}.0 : ${EXTRA.bored}.0;
          else if (now.x < 9.5 && odd > 0.98 && base + go.x > 0.3 && now.x != 6.0) now.x = ${EXTRA.horn}.0;
          // Hands to their heads, for whoever has a picture of it; from far off anybody has.
          if (now.x > 35.5 && calm < 0.5) now.x = who == 7.0 ? ${EXTRA.despair}.0 : who == 1.0 ? ${EXTRA.woe}.0 : 10.0;
          if (now.x > 19.5) who = ${SHEET.people}.0;
          float up = now.x > 19.5 ? step(29.5, now.x) : step(9.5, now.x);
          h = now.z < 0.0 ? h / (1.0 + now.z) : h - now.z;
          vec4 body = picture(who * ${SHEET.poses}.0 / 2.0 + mod(now.x, 10.0), up, flip, x - flip * (now.y * max(0.0, h - 0.45 * (1.0 - up)) + now.w * up * smoothstep(1.30, 2.10, h)), h, gx, gy);
          vec3 cloth = worn_(id, lot.y);
          body.rgb = dyed(body.rgb, cloth);
          ${wet ? '/* A cape comes down over the knees and up over the hair. */ float brow = up > 0.5 ? 1.62 : 1.18, eyes = up > 0.5 ? 1.5 : 1.07, hem = up > 0.5 ? 0.62 : 0.42; if (caped && h > hem && (h < eyes - 0.09 || h > brow - 0.03)) body.rgb = mix(body.rgb, cloth * (0.75 + 0.6 * dot(body.rgb, vec3(0.33))), 0.85);' : ''}
          return body;
        }
        // Whoever goes up or down a gangway, \`x\` metres from the middle of it: people who come late or are thirsty, and one in twelve selling something. Once it is over they come down to the rail.
        vec4 passing(vec2 id, float x, float h, float to, vec2 gx, vec2 gy, float calm) {
          float gang = floor(id.x / ${AISLE}.0), of = floor(id.y / ${ROWS}.0), row = mod(id.y, ${ROWS}.0);
          vec4 g = draw(vec2(gang * 2.3 + of * 1.7 + 5.0, of * 0.7 + gang + 71.0));
          float fest = max(0.4, near(vFrom.xy + vFrom.zw * to * id.x * ${PITCH.toFixed(2)}, vFrom.zw).z);
          bool sells = g.w < 0.08;
          float c = clock / 9.0 + g.z * 30.0, walks = sells ? step(fract(c) * 1.6, 1.0) : 1.0, on = g.x < 0.45 && !sells ? 1.0 : -1.0;
          // Where they are, in rows, those of one gangway every so many steps apart.
          float p = on * (sells ? (floor(c) + min(1.0, fract(c) * 1.6)) * 5.0 : clock * (0.75 + 0.35 * g.y) + g.z * 90.0);
          float f = mod(p - row, 4.0), slot = floor((row + f - p) / 4.0 + 0.5);
          if (f >= 1.0 || dice(slot + g.z * 57.0, g.y * 31.0) > (sells ? 0.16 : mix(0.11, 0.7, fest * afterwards(vFrom.xy)))) return vec4(0.0);
          float step_ = walks > 0.5 && calm < 0.5 ? step(0.5, turn(f * 2.0)) : 0.0;
          vec4 body = picture((sells ? ${120 + EXTRA.tray - 30}.0 : on > 0.0 ? ${120 + EXTRA.climb - 30}.0 : ${120 + EXTRA.down - 30}.0) + step_, 1.0, 1.0, x + (g.y - 0.5) * 0.3, h - f * 0.42, gx, gy);
          body.rgb = dyed(body.rgb, worn_(vec2(slot * 23.0 + gang * ${AISLE}.0, id.y - row), dice(slot, g.z * 77.0)));
          return body;
        }`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 id = vec2(floor(vSeat.x), floor(vRow.x + 0.5));
        float place = mod(id.x, ${AISLE.toFixed(1)});
        vec2 w = max(fwidth(vSeat), vec2(1e-4));
        // Between the corners of a strip a number comes out a hair under what they all have, and then what is after its point is nearly one: back to the sixteenths that seats.ts gives.
        float told = floor(abs(vRow.y) * 16.0 + 0.5) / 16.0;
        if (told > ${STEPS.toFixed(1)} - 1.0 && told < ${GRASS.toFixed(1)} - 1.0) {
          if (told < ${ROOFING.toFixed(1)} - 1.0) {
            // The steps: a dark face and a pale tread with a yellow edge, two to a row in the gangways. Too fine to be drawn, they are of one tone.
            float px = max(w.y, 1e-3), up_ = fract(vSeat.y * 2.0), gang = bar(place, 0.15, ${GAP.toFixed(1)} - 0.15, max(w.x * 0.5, 1e-3));
            float dark = bar(up_, 0.0, 0.42, px), edge = bar(up_, 0.42, 0.55, px);
            vec3 stair = mix(mix(vPaint, vPaint * 0.42, dark), vec3(0.62, 0.5, 0.08), edge * 0.85);
            stair = mix(stair, vPaint * 0.76, smoothstep(0.5, 1.0, px));
            diffuseColor.rgb = mix(vPaint * 0.3, stair, gang);
          } else {
            // A roof from below, or the wall behind the last row: folded sheets on purlins, which fade out before they are finer than a dot.
            float fold = abs(fract(vSeat.x) - 0.5) * 2.0;
            diffuseColor.rgb = vPaint * (1.0 + 0.10 * (fold - 0.5) * (1.0 - smoothstep(0.15, 0.4, w.x)) - 0.35 * bar(fract(vSeat.y / 2.6), 0.0, 0.07, max(w.y / 5.2, 1e-3)));
          }
        } else {
        float bank = step(${GRASS.toFixed(1)} - 1.0, told), row = mod(id.y, ${ROWS.toFixed(1)}), dim = fract(told), full = (floor(told) - ${GRASS.toFixed(1)} * bank) / 100.0;
        if (bank > 0.5) {
          // On the grass they sit in parties, with room between one and the next.
          vec4 lot_ = draw(vec2(floor((id.x + id.y * 3.0) / 6.0), id.y * 1.7 + 19.0));
          full = lot_.x < full * 1.35 ? 0.35 + 0.6 * lot_.y : 0.0;
        } else {
          // Seats are sold a block at a time: one in eight has hardly gone, and one in three is packed.
          float deal = draw(vec2(floor(id.x / ${AISLE.toFixed(1)}), floor(id.y / ${ROWS.toFixed(1)}) + 3.0)).w;
          full = deal < 0.12 ? full * (full > 0.8 ? 0.7 : 0.3) : deal > 0.67 ? min(1.0, full * 1.12) : full;
        }
        // What goes on over the whole of this strip, and what its block is at: from too far off for more, heads that go up and down a little and a tone that comes and goes.
        vec3 goes = near(vFrom.xy + vFrom.zw * (vRow.y < 0.0 ? -1.0 : 1.0) * vSeat.x * ${PITCH.toFixed(2)}, vFrom.zw);
        float stirred = mood.x + goes.x + 0.6 * goes.z;
        vec4 block = blockOf(id);
        float tide = astir(stirred, goes.z, block.x, block.y) * sin(clock * (1.3 + 0.5 * block.x) + block.y * 6.28);
        // They press to the front once it is over, those who have come down the steps.
        if (bank < 0.5 && row < 3.5) full = mix(full, 1.0, afterwards(vFrom.xy));
        vec4 lot = draw(id + 7.0);
        // Two colours of seat, a block of one beside a block of the other, and the last two rows all of a kind.
        vec3 paint = mix(vPaint, vec3(${crew.second}), step(0.5, fract(floor(id.x / ${AISLE.toFixed(1)}) * 0.5 + floor(row / 9.0) * 0.5)));
        // Too far off to tell one from the next, they run together rather than sparkle: begun while each still has a few dots, or they swim as a car goes by.
        float far = smoothstep(${lite ? '0.045, 0.24' : '0.13, 0.46'}, w.x);
        // On grass they stay themselves for as long as there is a dot to each: run together there they would be so many boxes.
        if (bank > 0.5) far = smoothstep(0.35, 0.9, w.x);
        // And farther still a row is one colour, and then the stand is.
        float one = smoothstep(${lite ? '0.10, 0.34' : '0.45, 1.1'}, w.x), flat_ = smoothstep(${lite ? '0.07, 0.24' : '0.15, 0.5'}, w.y) * far;
        // Half of what one dot takes in, up a row and along it, in metres and in seats: every edge is as soft as that.
        float soft = clamp(w.y * ${(TALL / 2).toFixed(2)}, 0.004, 0.5), side = clamp(w.x * 0.5, 0.004, 0.4);
        float x = fract(vSeat.x), h = vSeat.y * ${TALL.toFixed(1)}, to = vRow.y < 0.0 ? -1.0 : 1.0;
        vec2 scale = vec2(${(PITCH / SHEET.span / SHEET.across).toFixed(5)}, ${((TALL / SHEET.high) * SHEET.tall / SHEET.h).toFixed(5)});
        vec2 gx = clamp(dFdx(vSeat) * scale${lite ? ' * 1.5' : ''}, vec2(-0.006, -0.008), vec2(0.006, 0.008));
        vec2 gy = clamp(dFdy(vSeat) * scale${lite ? ' * 1.5' : ''}, vec2(-0.006, -0.008), vec2(0.006, 0.008));
        gx.x *= to; gy.x *= to;
        float here = step(lot.z, full), aisle = max(bank, step(${GAP.toFixed(1)}, place));
        // Their arms reach over the next seat, so whoever sits there, on the nearer side, may be in this one's picture as well, or behind them.
        float shown = 0.0;
        vec3 body = vec3(0.0);
        if (far < 1.0) {
          float next = x < 0.5 ? -1.0 : 1.0, place_ = mod(place + next, ${AISLE.toFixed(1)});
          // Hands that open and shut faster than they can be made out would only twinkle.
          float calm = step(${lite ? '0.10' : '0.16'}, w.x);
          vec4 lot_ = draw(id + vec2(next, 0.0) + 7.0);
          vec4 mine = aisle < 0.5 ? (far < 0.5 ? passing(id, (place + x - 1.0) * ${PITCH.toFixed(2)} * to, h, to, gx, gy, calm) : vec4(0.0)) : person(id, lot, full, (x - 0.5) * ${PITCH.toFixed(2)} * to, h, to, gx, gy, calm);
          vec4 theirs = place_ < ${GAP.toFixed(1)} && bank < 0.5 ? vec4(0.0) : person(id + vec2(next, 0.0), lot_, full, (x - 0.5 - next) * ${PITCH.toFixed(2)} * to, h, to, gx, gy, calm);
          mine.a = smoothstep(0.42 - side, 0.42 + side, mine.a);
          theirs.a = smoothstep(0.42 - side, 0.42 + side, theirs.a);
          vec4 front = lot.w > lot_.w ? mine : theirs, behind = lot.w > lot_.w ? theirs : mine;
          shown = max(front.a, behind.a);
          body = mix(behind.rgb * step(0.001, behind.a) + front.rgb * step(behind.a, 0.001), front.rgb, front.a);
        }
        if (aisle < 0.5 && (far >= 1.0 || shown < 0.5)) discard;
        // How far up the heads come, where they are only a mass: higher while the half of them stand.
        float heads = 0.98 + 0.42 * smoothstep(0.25, 0.8, stirred) + 0.05 * tide;
        float seat = (1.0 - bank) * aisle * smoothstep(0.36 - soft, 0.36 + soft, h) * (1.0 - smoothstep(0.84 - soft, 0.84 + soft, h)) * (1.0 - smoothstep(-side, side, abs(x - 0.5) - 0.41 + 0.1 * smoothstep(0.74, 0.84, h)));
        // Under the seats it is dark, and closed: the step in the sun behind it came through between their legs as a hundred white sparks.
        float under = (1.0 - bank) * aisle * (1.0 - smoothstep(0.36 - soft, 0.36 + soft, h));
        float some = max(shown, max(seat, under));
        // Where the rows are too fine to draw the gaps between them close, or they make rings all over the stand. What fills them is the dark that is seen through them.
        float mass = max(step(h, heads + 0.14) * mix(0.75, 1.0, here), step(0.4, flat_));
        // On grass there is no dark behind them, only grass.
        if (bank > 0.5) mass = step(h, heads) * mix(here * step(abs(x - 0.5), 0.4), step(draw(vec2(floor(id.x / 4.0), id.y)).x, min(1.0, full * 1.3)), step(0.9, w.x));
        if (mix(some, max(some, mass), smoothstep(0.0, 0.6, far)) < 0.5) discard;
        vec3 chair = mix(paint * (0.55 + 0.45 * smoothstep(0.4, 0.8, h)), vec3(0.05, 0.05, 0.055), under);
        vec3 people = mix(vec3(0.075, 0.073, 0.07), mix(chair, body, shown), mix(1.0, some, smoothstep(0.0, 0.3, far)));
        ${lite ? /* glsl */ `
        // On a phone they run together this much sooner, and what they run into is a crowd all the same: spots of one shirt and another, each as many seats and rows
        // wide as make a few dots of the picture, so that there is always one to be seen and never one so small that it sparkles. As the stand comes nearer one size
        // of them goes over into the next, along the rows and up them by themselves.
        vec2 much = log2(max(w * vec2(4.5, 5.0), 1.0)), size_ = floor(much), over = much - size_;
        vec2 seatAt = vec2(vSeat.x, vRow.x + min(vSeat.y, 0.999));
        vec3 many = vec3(0.0);
        if (far > 0.0) for (int k = 0; k < 4; k++) {
          vec2 up_ = vec2(k & 1, k >> 1), wide = exp2(size_ + up_), spot = seatAt / wide;
          // No two rows of them begin at the same place.
          spot.x += fract(floor(spot.y) * 0.618);
          vec2 at_ = floor(spot), in_ = spot - at_, edge = min(in_, 1.0 - in_);
          vec2 share = mix(1.0 - over, over, up_);
          vec4 whose = draw(at_ + (size_ + up_) * 37.0 + 5.0);
          vec3 worn = worn_(vec2((at_.x + 0.5) * wide.x, (at_.y + 0.5) * wide.y), whose.y);
          // Fuller colours than theirs are, and cooler ones: many together in a low sun are the colour of brick.
          worn = max(mix(vec3(dot(worn, vec3(0.3, 0.55, 0.15))), worn, 1.2), 0.0) * vec3(0.95, 1.0, 1.1) * (0.9 + 0.5 * whose.z);
          many += share.x * share.y * mix(mix(vec3(0.085, 0.10, 0.135), vec3(0.24, 0.20, 0.20), one), worn, smoothstep(0.0, 0.3, edge.x) * smoothstep(0.0, 0.3, edge.y));
        }
        // As light as the same stand is with all its people drawn, to the last row of it.
        many = mix(many, vec3(0.155, 0.142, 0.152), 0.4 * one) * 0.86;
        vec3 blur = mix(paint * 0.6, mix(vec3(0.18, 0.16, 0.16), mix(many, worn_(id, lot.y), 0.5 * (1.0 - one)), max(1.0 - smoothstep(heads - soft, heads + soft, h), smoothstep(0.02, 0.25, flat_))), mix(here, full, one));
        ` : /* glsl */ `
        // Where nobody can be told from the next there are still knots of one colour and another, running into each other along a row, for as long as those are several dots wide.
        float knot = vSeat.x / 3.0, from = floor(knot);
        vec3 some_ = mix(worn_(vec2(from * 3.0, id.y), draw(vec2(from, id.y + 31.0)).y), worn_(vec2(from * 3.0 + 3.0, id.y), draw(vec2(from + 1.0, id.y + 31.0)).y), smoothstep(0.0, 1.0, knot - from));
        vec3 many = mix(vec3(0.25, 0.235, 0.24), some_, 0.5 * (1.0 - smoothstep(0.5, 1.3, w.x)) * (1.0 - flat_));
        // And all over a stand it is a little lighter here and darker there, or from far off it is a bare wall.
        vec2 spot = vec2(vSeat.x / 4.0, (vRow.x + vSeat.y) / 1.6), base = floor(spot), in_ = smoothstep(0.0, 1.0, spot - base);
        #define DOT(o) draw(base + o)
        vec4 patch_ = mix(mix(DOT(vec2(3.0, 9.0)), DOT(vec2(4.0, 9.0)), in_.x), mix(DOT(vec2(3.0, 10.0)), DOT(vec2(4.0, 10.0)), in_.x), in_.y) - 0.5;
        many *= 1.0 + 0.7 * patch_.z * (1.0 - smoothstep(1.0, 2.2, w.x)) * (1.0 - smoothstep(0.5, 1.1, w.y));
        vec3 blur = mix(paint * 0.6, mix(vec3(0.24, 0.17, 0.15), mix(many, worn_(id, lot.y), 0.5 * (1.0 - one)), mix(1.0 - smoothstep(heads - soft, heads + soft, h), 0.8, flat_)), mix(here, full, one));
        `}
        // Down between two rows it is dark.
        diffuseColor.rgb *= mix(people, blur, far) * mix(mix(mix(0.4, 1.0, smoothstep(0.1, 0.8, h)), 0.62, flat_), 0.8, bank * 0.5) * (1.0 - 0.6 * dim) * (1.0 + 0.05 * tide * far);
        }`
      );
  });
  const cloth = flagSheet(def.country);
  const flags = dress(new THREE.MeshStandardMaterial({ name: 'flags', map: cloth, roughness: 0.9, side: THREE.DoubleSide }), s => flown(s, mood));

  const facade = dress(new THREE.MeshStandardMaterial({ name: 'facade', map: assets.facades, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), s => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat glass = (1.0 - smoothstep(0.06, 0.16, sampledDiffuseColor.r)) * step(sampledDiffuseColor.r, sampledDiffuseColor.b * 1.05);\ndiffuseColor.rgb *= 0.66;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.12, glass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = glass * 0.35;');
  });

  // Wire mesh, worked out and not painted: diamonds this fine jump from one to the next as a car goes by, and shimmer. Each pixel is given what the wires
  // cover of all that it sees, and all that goes past it in a frame, which comes to an even veil at speed and to clean wires beside a car that stands.
  // In one go: seen from both sides and see-through, three draws it twice over and looks its shader up again each time.
  const fenceMat = dress(new THREE.MeshStandardMaterial({ name: 'fence', transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, metalness: 0.6, roughness: 0.5 }), s => {
    worldPos(s);
    Object.assign(s.uniforms, { went });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 went;${MESH}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 pattern = vec2(vUv.x + vUv.y, vUv.x - vUv.y) * ${CELLS}.0;
        // The place on the fence that a pixel looks at goes along it with the camera, and further the more it is looked along.
        vec3 ray = vW - cameraPosition, face = normalize(cross(dFdx(vW), dFdy(vW)));
        float into = dot(ray, face);
        vec3 slip = went - ray * dot(went, face) / (abs(into) < 0.05 ? 0.05 : into);
        float gone = min((length(slip.xz) + abs(slip.y)) * ${CELLS / 2}.0, 40.0);
        vec2 over = fwidth(pattern) * 1.4 + gone;${lite ? '\n        // With one dot to a pixel the diamonds run into an even veil while they are still some dots wide.\n        over += 6.0 * smoothstep(0.1, 0.3, over);' : ''}
        float wires = 1.0 - (1.0 - wire(pattern.x, over.x)) * (1.0 - wire(pattern.y, over.y));
        // A cable every two metres up, which the wires are tied to.
        float high = vUv.y + 0.0332, tall = max(fwidth(vUv.y) * 1.4, 1e-4), cable = clamp((min(fract(high) + tall * 0.5, 0.0196) - max(fract(high) - tall * 0.5, 0.0)) / tall, 0.0, 1.0);
        diffuseColor = vec4(mix(vec3(0.445, 0.479, 0.515), vec3(0.58, 0.60, 0.63), cable), mix(wires * 0.85, 1.0, cable));`);
  });
  fenceMat.defines = { ...fenceMat.defines, USE_UV: '' };

  // One card of blades, stood facing the camera; aTuft is where and how tall.
  const blades = tuftTexture();
  const focus = new THREE.Vector4(0, 0, 1, 0);
  /** `close`: the short grass round the camera, which takes its colour from the turf it stands in. */
  const standing = (close: boolean): THREE.MeshStandardMaterial => dress(new THREE.MeshStandardMaterial({ name: close ? 'sward' : 'tufts', map: blades, alphaToCoverage: true, alphaTest: close ? 0.36 : 0.4, roughness: 0.95, side: THREE.DoubleSide }), s => {
    Object.assign(s.uniforms, shared, { focus: { value: focus } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTuft; varying float vTone; varying vec3 vAt; varying vec3 vTurf; uniform float time; uniform vec4 focus; uniform sampler2D detail;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 cam = cameraPosition - aTuft.xyz;
        float away = length(cam);
        // They shrink into the turf before they are too small to draw cleanly.
        ${close ? 'vec2 out_ = abs(aTuft.xz - focus.xy) / focus.z; float tall = aTuft.w * (1.0 - smoothstep(0.62, 1.0, max(out_.x, out_.y)));' : 'float tall = aTuft.w * (1.0 - smoothstep(40.0, 75.0, away / (1.0 + 2.5 * max(0.0, aTuft.w - 0.35))));'}
        vec3 right = normalize(vec3(-cam.z, 0.0, cam.x) + 1e-5);
        float sway = sin(time * 2.3 + aTuft.x * 0.7 + aTuft.z * 0.9) * 0.12 * position.y;
        vec3 transformed = aTuft.xyz + right * (position.x * ${close ? '3.4' : '2.1'} + sway) * tall + vec3(0.0, position.y * tall, 0.0);
        vTone = fract(aTuft.x * 3.7 + aTuft.z * 5.3); vAt = aTuft.xyz;
        float tuft = textureLod(detail, aTuft.zx * 0.071 + 0.3, 2.0).g;
        float field = textureLod(detail, aTuft.xz * 0.0091, 0.0).g;
        float patch_ = textureLod(detail, aTuft.zx * 0.0237 + 0.17, 0.0).g;
        vTurf = mix(vec3(0.050, 0.066, 0.020), vec3(0.122, 0.128, 0.046), clamp(field * 0.7 + tuft * 0.35 + patch_ * 0.5 - 0.30, 0.0, 1.0));
        vTurf = mix(vTurf, vec3(0.190, 0.158, 0.082), smoothstep(0.50, 0.78, tuft * 0.45 + patch_ * 0.65) * 0.62);
        vTurf *= 0.86 + 0.5 * (tuft - 0.5) + 0.7 * (field - 0.5);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTone; varying vec3 vAt; varying vec3 vTurf; uniform sampler2D gmap; uniform vec4 gbox;')
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 leaf = texture2D(map, vMapUv);
        float gDark = 1.0; float gShade = texture2D(gmap, (vAt.xz - gbox.xy) * gbox.zw).b;
        vec3 turf = mix(vTurf, ${close ? 'vec3(0.215, 0.185, 0.090), vTone * vTone * vTone * 0.2' : 'vec3(0.205, 0.178, 0.084), vTone * vTone * 0.8'}) * vec3(${g.map(v => v.toFixed(3)).join(', ')});
        diffuseColor = vec4(turf * ${close ? '(0.76 + 0.42 * vMapUv.y)' : '(0.45 + 0.9 * vMapUv.y)'} * (0.7 + 0.6 * leaf.r), leaf.a);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
    shaded(s);
  });
  const tufts = standing(false);
  const sward = standing(true);

  const water = dress(new THREE.MeshStandardMaterial({ name: 'water', roughness: 0.11, metalness: 0 }), s => {
    worldPos(s);
    Object.assign(s.uniforms, pond, banks);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D shineMap; uniform mat4 shineMat; uniform vec4 shinePlane; uniform float shineOn;' + BANK)
      .replace('#include <map_fragment>', /* glsl */ `
        // What comes back up out of it: blue over sand by the sea, brown green in a lake or a river; paler in the shallows and where wind has roughened it.
        float swell = texture2D(detail, vW.xz * 0.0031 + time * 0.0009).g;
        float squall = smoothstep(0.42, 0.62, texture2D(detail, vW.zx * 0.0052 - time * 0.0012).g);
        vec4 bank = bankAt(vW.xz);
        float deep = max(0.0, vW.y - bank.x), out_ = deep / max(length(bank.yz), 0.02);
        ${def.street ? `{
          vec2 q = (vW.xz - quayBox.xy) * quayBox.zw; vec2 e = quayBox.zw * 2.0;
          float at_ = texture2D(quay, q).r - 0.5;
          vec2 up_ = vec2(texture2D(quay, q + vec2(e.x, 0.0)).r - texture2D(quay, q - vec2(e.x, 0.0)).r, texture2D(quay, q + vec2(0.0, e.y)).r - texture2D(quay, q - vec2(0.0, e.y)).r) / 4.0;
          if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0))) && quayBox.z > 0.0) out_ = min(out_, max(at_, 0.0) / max(length(up_), 0.004));
        }` : ''}
        diffuseColor.rgb = mix(${salt ? 'vec3(0.010, 0.034, 0.046), vec3(0.018, 0.056, 0.064)' : 'vec3(0.020, 0.030, 0.018), vec3(0.034, 0.046, 0.030)'}, swell);
        // The bottom shows through where it is shallow.
        float bottom = texture2D(detail, vW.xz * 0.21).b;
        diffuseColor.rgb = mix(${salt ? 'vec3(0.075, 0.095, 0.078)' : 'vec3(0.070, 0.058, 0.034)'} * (0.5 + bottom), diffuseColor.rgb, 1.0 - exp(-deep * 2.6));
        // It laps at the edge, in and out, and leaves a broken line of froth there; a little of it drifts off.
        float lace = texture2D(detail, vW.xz * 0.47 + vec2(time * 0.012, 0.0)).b * 0.6 + texture2D(detail, vW.zx * 1.3 - vec2(0.0, time * 0.017)).b * 0.4;
        float reach_ = 0.22 + 0.16 * sin(time * 1.1 + texture2D(detail, vW.xz * 0.013).g * 40.0) + 0.5 * texture2D(detail, vW.zx * 0.041).g;
        float farOff = smoothstep(0.02, 0.35, fwidth(vW.x) + fwidth(vW.z));
        float froth = (1.0 - smoothstep(reach_ * 0.35, reach_ + 0.22, out_)) * mix(smoothstep(0.36, 0.56, lace), 0.45, farOff);
        froth = max(froth, (1.0 - smoothstep(0.4, 3.2, out_)) * smoothstep(0.60, 0.70, lace) * 0.55 * (1.0 - farOff)) * ${salt ? '0.85' : '0.5'};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.53, 0.51), froth);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        // Waves run before the wind in trains of their own length and pace, crossing one another at a narrow angle; the broken
        // light between them is noise. Each dies out where it is too small to be seen, and the wind comes in patches.
        vec2 wv = vec2(0.0); float wide = max(length(dFdx(vW.xz)), length(dFdy(vW.xz)));
        vec2 bend = vec2(texture2D(detail, vW.xz * 0.019).g, texture2D(detail, vW.zx * 0.023 + 0.4).g) - 0.5;
        float calm = 0.16 + 0.95 * squall, len = 11.0;
        for (int k = 0; k < 9; k++) {
          float kk = 6.2832 / len, spread = 0.7 + sin(float(k) * 2.4 + 0.6) * 0.62 + bend.x * 0.8;
          vec2 go = vec2(cos(spread), sin(spread));
          float phase = dot(go, vW.xz + bend * len * 2.4) * kk - time * sqrt(9.8 * kk) + float(k) * 1.9;
          // Steeper before the crest than behind it.
          float lean = cos(phase) - 0.35 * cos(2.0 * phase);
          wv += go * lean * 0.030 * calm * (0.55 + 1.5 * texture2D(detail, vW.xz * (0.009 + 0.004 * float(k)) + float(k) * 0.31 - go * time * 0.004).g) * (1.0 - smoothstep(0.12, 0.45, wide / len));
          len *= 0.70;
        }
        for (int k = 0; k < 2; k++) {
          float f = k == 0 ? 0.137 : 0.43;
          vec2 at = (k == 1 ? vW.zx : vW.xz) * f + vec2(time, -time * 0.7) * 0.045 * (1.2 + float(k) * 0.42);
          float h = texture2D(detail, at).g;
          vec2 dh = vec2(texture2D(detail, at + vec2(0.012, 0.0)).g, texture2D(detail, at + vec2(0.0, 0.012)).g) - h;
          wv += (k == 1 ? dh.yx : dh) * 0.20 * calm * (1.0 - smoothstep(0.04, 0.30, wide * f));
        }
        normal = normalize((viewMatrix * vec4(wv.x, 1.0, wv.y, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 flatN = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        float cosE = clamp(dot(normalize(vViewPosition), normalize(mix(normal, flatN, 0.4))), 0.0, 1.0);
        float fres = 0.02 + 0.80 * pow(1.0 - cosE, 4.6);
        // Without a mirror of its own it has the sky's, darkened low down by whatever stands on the far bank.
        vec3 back_ = reflectedLight.indirectSpecular * vec3(0.72, 0.78, 0.82);
        float level = abs(dot(shinePlane.xyz, vW) + shinePlane.w);
        float seen = shineOn * (1.0 - smoothstep(0.5, 1.2, level));
        if (seen > 0.0) {
          vec4 sp = shineMat * vec4(vW, 1.0);
          vec2 at = sp.xy / sp.w + wv * vec2(0.22, 0.55);
          float j = hash(gl_FragCoord.xy * 0.37) - 0.5;
          vec3 up = vec3(0.0);
          // Ripples draw a reflection out up and down, further the further off it is.
          for (int k = -2; k <= 2; k++) up += min(textureLod(shineMap, clamp(at + vec2(0.0, (float(k) + j) * (0.010 + 0.012 * squall)), 0.002, 0.998), 1.0 + squall).rgb, vec3(9.0)) * 0.2;
          back_ = mix(back_, up * fres, seen);
        }
        outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + (reflectedLight.directSpecular + back_) * (1.0 - 0.85 * froth);
        #include <opaque_fragment>`);
  });

  const tube = noTube();
  /** The cars alone have a soft light from the left of the picture and above: without it they are a black shape on black tarmac. It is the sky's, so there is none in the studio, which has lamps. */
  const side = { value: sky.horizon };
  const car: Surfaces['car'] = (m, fin, still) => {
    m.name += `${fin ? '-fin' : ''}${still ? '-still' : ''}`;
    return dress(m, s => {
      const dirt = m.userData.dirt as { value: THREE.Vector4 } | undefined;
      const round = Boolean(m.userData.round);
      // Drawn many at once, each says for itself what it wears, and in `vOwn` how fast it turns, whether it is the player's own, whether it is of the softer set, and how hot it is.
      const many = Boolean(m.userData.many);
      const coat = m.userData.coat as Lacquer | undefined;
      const [declare, set] = dirt || coat ? ['varying vec3 vO;', 'vO = position;'] : ['', ''];
      const own = 'flat varying vec4 vOwn; flat varying vec4 dirt;';
      if (many) {
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aOwn; attribute vec4 aSoil; ${own}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = aOwn; dirt = aSoil;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${own}`)
          // Some of them are turned inside out, as the whole of a crew is that stands on the left.
          .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing', '(gl_FrontFacing == (vOwn.y < 1.5))'));
      }
      s.uniforms.side = side;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 side;');
      worldPos(s, `${declare}${fin ? 'attribute vec2 aFin; varying vec2 vFin;' : ''}`, `${set}${fin ? 'vFin = aFin;' : ''}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 sh = texture2D(gmap, (vW.xz - gbox.xy) * gbox.zw, 2.5).rgb; float indoors = smoothstep(0.5, 0.9, sh.r * sh.g); float gDark = 1.0 - 0.72 * indoors; float gShade = sh.b;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.20, 0.16, 0.10) * indoors;')
        // By the shape and not by what is printed or moulded on it, or it would crawl. Black rubber and carbon get a little of their own.
        .replace('#include <opaque_fragment>', /* glsl */ `{
          float lit = clamp(dot(nonPerturbedNormal, vec3(-0.52, 0.62, 0.59)) * 0.8 + 0.2, 0.0, 1.0);
          outgoingLight += (diffuseColor.rgb * ${SIDE.paint.toFixed(3)} + ${SIDE.black.toFixed(3)}) * side * (lit * lit * (1.0 - indoors));
        }
        #include <opaque_fragment>`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.a = ${many ? 'mod(vOwn.y, 2.0) > 0.5 ? 0.0 : 0.05' : still ? '0.0' : '0.05'};`);
      if (round) {
        // Rubber swallows a low sun: lit square on by a golden one it is a warm black, never brown. The rims are metal and keep theirs.
        s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          float matt = 1.0 - smoothstep(0.05, 0.3, metalnessFactor);
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, mix(vec3(dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722))), reflectedLight.directDiffuse, 0.45) * 0.62, matt);
          reflectedLight.directSpecular = mix(reflectedLight.directSpecular, mix(vec3(dot(reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722))), reflectedLight.directSpecular, 0.45) * 0.62, matt);`);
      }
      if (dirt) {
        // Mud where the wheels threw it: gobs behind each of them on its own side of the car, specks further off, paint in between.
        // `dirt` is how much has been picked up on the left and on the right, the film of the road over everything, and how
        // far a wheel turns while the shutter is open. On a wheel it is the tread, the wall, the film and the same.
        if (!many) Object.assign(s.uniforms, { dirt });
        const where = round ? /* glsl */ `
              float out_ = length(vO.xy), tread = smoothstep(0.285, 0.315, out_);
              // Mud holds to rubber and slides off a rim.
              float amount = mix(dirt.y * mix(0.55, 1.0, smoothstep(0.17, 0.21, out_)), dirt.x, tread);
              // Round and round it goes, too fast to be seen as anything but rings.
              float blur = smoothstep(0.05, 0.5, dirt.w);
              vec3 q = vO * vec3(1.0, 1.0, 0.8);
              // On the tread it lies in slabs; down the wall it was flung outwards and dried in runs.
              vec3 run = vec3(vO.xy / max(out_, 0.02) * 6.5, out_ * 7.0);
              float gobs = mix(lumps(run) * 0.62 + lumps(run * 2.7 + 3.1) * 0.38, lumps(q * 9.0) * 0.55 + lumps(q * 23.0 + 3.7) * 0.45, tread);
              float crumb = lumps(q * 61.0);
              float ragged = gobs * 0.86 + crumb * 0.14;
              // The road scrubs the middle of the tread clean first; the shoulder and the foot of the wall keep theirs longest.
              float on = amount * mix(0.72 + 0.4 * smoothstep(0.26, 0.31, out_), 0.22 + 0.95 * smoothstep(0.03, 0.12, abs(vO.z)), tread);
              float over = 0.74 - 0.30 * on, soft = max(0.018, fwidth(ragged) * 0.8);
              mud = smoothstep(over - soft, over + soft, ragged) * smoothstep(0.02, 0.12, on);
              float rings = lumps(vec3(out_ * 52.0, vO.z * 38.0, 1.5));
              mud = mix(mud, clamp(on * (0.12 + 0.75 * rings), 0.0, 0.6), blur);
              film = min(0.15, dirt.z * 0.2 + on * 0.08);` : /* glsl */ `
              float amount = mix(dirt.x, dirt.y, smoothstep(-0.14, 0.14, vO.z)), wide = abs(vO.z);
              float low = (1.0 - smoothstep(0.08, 0.75, vO.y));
              // Behind the front wheels, along the floor, and up the back of the car behind the rear ones.
              float thrown = 0.95 * (1.0 - smoothstep(1.05, 1.45, vO.x)) * smoothstep(-0.75, 0.75, vO.x) * smoothstep(0.26, 0.62, wide) * (0.25 + 0.75 * low)
                + 0.72 * (1.0 - smoothstep(-1.85, -1.35, vO.x)) * smoothstep(0.05, 0.5, wide) + 0.42 * low * smoothstep(0.2, 0.6, wide) + 0.10;
              // Flung back along the car, so everything is longer than it is high.
              vec3 q = vec3(vO.x * 0.42 + vO.y * 0.12, vO.y, vO.z);
              float gobs = lumps(q * 7.0) * 0.55 + lumps(q * 17.0 + 3.7) * 0.30 + lumps(q * 41.0) * 0.15;
              float crumb = lumps(vO * vec3(58.0, 95.0, 95.0));
              float on = amount * min(thrown, 1.0);
              // Ragged at the edges, where it broke up as it landed.
              float ragged = gobs * 0.90 + crumb * 0.12, over = 0.865 - 0.38 * on, soft = max(0.016, fwidth(ragged) * 0.8);
              mud = smoothstep(over - soft, over + soft, ragged) * smoothstep(0.02, 0.12, on);
              // Spatter, in clusters: some big, most of it small.
              float herd = lumps(vO * vec3(3.1, 5.3, 5.3) + 1.7);
              float big = lumps(vO * vec3(24.0, 46.0, 46.0) + 9.1), small = lumps(vO * vec3(46.0, 92.0, 92.0) + 4.3);
              float shy = sqrt(on) * (0.35 + 0.9 * herd), bigPx = max(0.02, fwidth(big) * 0.7), smallPx = max(0.03, fwidth(small) * 0.7);
              float specks = max(smoothstep(-bigPx, bigPx, big - 1.0 + 0.21 * shy), 0.85 * smoothstep(-smallPx, smallPx, small - 1.0 + 0.17 * shy) * (1.0 - smoothstep(0.2, 0.6, smallPx)));
              mud = max(mud, specks * smoothstep(0.01, 0.06, on));
              // The film goes where air and rubber put it: along the foot of the pods, over the tail, on whatever meets the air first, and in streaks blown back from there. Hardly any lies on top.
              float drawn_ = lumps(vec3(vO.x * 1.6, vO.y * 15.0, vO.z * 15.0) + 5.3) * 0.6 + lumps(vec3(vO.x * 3.7, vO.y * 38.0, vO.z * 38.0)) * 0.4;
              float met = max(smoothstep(1.95, 2.35, vO.x), 0.7 * smoothstep(0.30, 0.42, vO.x) * (1.0 - smoothstep(0.42, 0.50, vO.x)) * smoothstep(0.22, 0.30, wide));
              float back_ = 1.0 - smoothstep(-1.95, -0.95, vO.x), lies_ = 0.05 + 0.60 * low * smoothstep(0.16, 0.34, wide) + 0.55 * back_ + 0.30 * met;
              film = max(dirt.z * lies_ * smoothstep(0.24, 0.80, drawn_ * 0.7 + lies_ * 0.45) * ${def.wet ? '0.8' : '2.0'}, 0.55 * on * smoothstep(0.62 - 0.36 * on, 0.86 - 0.36 * on, gobs));
              // Flies and crumbs of rubber, flattened and drawn out, on the leading edges.
              float fly = lumps(vec3(vO.x * 45.0, vO.y * 130.0, vO.z * 130.0) + 2.9);
              soot = back_ * dirt.z;
              mud = max(mud, 0.8 * smoothstep(0.81, 0.86, fly) * met * min(1.0, dirt.z * 3.0) * (1.0 - smoothstep(0.25, 0.7, fwidth(fly))));
              // Not down in the cockpit.
              float in_ = (1.0 - smoothstep(0.27, 0.34, wide)) * smoothstep(0.35, 0.4, vO.y) * smoothstep(-0.5, -0.35, vO.x) * (1.0 - smoothstep(0.75, 0.95, vO.x));
              mud *= 1.0 - in_; film *= 1.0 - in_;`;
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', /* glsl */ `#include <common>
            varying vec3 vO; ${many ? '' : 'uniform vec4 dirt;'}
            float grit(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
            float lumps(vec3 p) {
              vec3 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f);
              return mix(mix(mix(grit(i), grit(i + vec3(1, 0, 0)), f.x), mix(grit(i + vec3(0, 1, 0)), grit(i + vec3(1, 1, 0)), f.x), f.y),
                mix(mix(grit(i + vec3(0, 0, 1)), grit(i + vec3(1, 0, 1)), f.x), mix(grit(i + vec3(0, 1, 1)), grit(i + vec3(1, 1, 1)), f.x), f.y), f.z);
            }`)
          .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
            float mud = 0.0, film = 0.0, relief = 0.0, soot = 0.0;
            if (dirt.x + dirt.y + dirt.z > 0.004) {${where}
              // Thick in the middle of a splash and dried pale round its edge.
              float thick = clamp(smoothstep(0.3, 1.0, mud) * (1.5 * gobs - 0.1), 0.0, 1.0);
              vec3 earth = mix(${vec3(new THREE.Color(def.wet ? 0x5b4d3e : 0x958875))}, ${vec3(new THREE.Color(def.wet ? 0x2b231b : 0x544a3c))}, thick) * (0.72 + 0.56 * crumb);
              // Here and there a blade of the grass it came out of.
              earth = mix(earth, vec3(0.075, 0.105, 0.028), 0.75 * smoothstep(0.74, 0.80, lumps(q * vec3(26.0, 60.0, 60.0) + 2.2)) * float(${round ? '0.6' : '1.0'}));
              relief = mud * (0.0022 + 0.0030 * gobs + 0.0012 * crumb);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(${vec3(new THREE.Color(def.wet ? 0x3f3a33 : 0x837663))}, vec3(0.030, 0.026, 0.022), clamp(soot * 2.4, 0.0, 0.8)), clamp(film, 0.0, 0.45));
              diffuseColor.rgb = mix(diffuseColor.rgb, earth, mud);
            }`)
          // It stands proud of what it is stuck to.
          .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
            if (mud > 0.01) {
              vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), rx = cross(sy, normal), ry = cross(normal, sx);
              float det = dot(sx, rx), near_ = (1.0 - smoothstep(3.0, 9.0, vViewPosition.z));
              normal = normalize(abs(det) * normal - sign(det) * near_ * (dFdx(relief) * rx + dFdy(relief) * ry));
            }`)
          // What is under it neither shines nor mirrors.
          .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
            material.roughness = mix(material.roughness, ${def.wet ? '0.55' : '0.95'}, max(mud, film));
            #ifdef USE_CLEARCOAT
              material.clearcoat *= 1.0 - max(mud, film * 0.6);
            #endif`);
      }
      s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', rimmed(SHADED));
      // After the dirt, so that the dirt is laid over it.
      if (coat) lacquered(s, coat.of, { wet: wet > 0, lite, tunnel: Boolean(def.tunnel) }, { ...coat.more, tube });
      if (fin) {
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vFin;')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFin.x;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y;');
      }
      shaded(s);
    });
  };

  const far = dress(new THREE.MeshStandardMaterial({ name: 'far', vertexColors: true, roughness: 1 }), s => {
    worldPos(s);
    s.fragmentShader = `#define HILLS\n${s.fragmentShader}`;
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float f1 = texture2D(detail, vW.xz * 0.0043).g, f2 = texture2D(detail, vW.zx * 0.021 + 0.4).g, f3 = texture2D(detail, vW.xz * 0.11).b;
      ${def.street === 'riviera' ? /* glsl */ `
      // Limestone in ledges, with scrub in every fold of it.
      float ledge = texture2D(detail, vec2(vW.y * 0.021 + f1 * 0.5, (vW.x + vW.z) * 0.0016)).b;
      float scrub = smoothstep(0.42, 0.58, f1 * 0.5 + f2 * 0.5 + (0.45 - ledge) * 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.55 + 0.95 * ledge), vec3(0.040, 0.054, 0.026) * (0.6 + 0.8 * f3), scrub * 0.82);` : /* glsl */ `
      diffuseColor.rgb *= (0.62 + 0.76 * f2) * (0.80 + 0.40 * f1) * (0.86 + 0.28 * f3);`}`);
  });

  return {
    road, pits, paintPits, laid: () => laying, kerb, ground, wall, props, propsMany, rail, boards: boardsMat, signs: signsMat, crowd, flags, mood, facade, fence: fenceMat, tufts, sward, focus, water, far, car, tube, shine, pond, dried, lap, time, went, pace, dress,
    dispose() {
      over = true;
      for (const m of made) m.dispose();
      laid.value?.dispose();
      map.texture.dispose();
      map.cover.dispose();
      boards.dispose();
      map.shore.dispose();
      map.quay.value?.dispose();
      signs.dispose();
      cloth.dispose();
      blades.dispose();
    }
  };
}

/** A clump of blades on a transparent card. */
function tuftTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 64; k++) {
    const u = (k * 0.618) % 1;
    const x = 10 + u * 108;
    const tall = (22 + ((k * 0.37) % 1) * 40) * (0.78 + 0.22 * Math.sin(u * Math.PI));
    const lean = (((k * 0.77) % 1) - 0.5) * 30;
    const v = 120 + Math.floor(((k * 0.53) % 1) * 135);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    g.moveTo(x - 1.3, 64);
    g.quadraticCurveTo(x + lean * 0.2, 64 - tall * 0.6, x + lean, 64 - tall);
    g.quadraticCurveTo(x + lean * 0.4 + 1.2, 64 - tall * 0.5, x + 1.3, 64);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
