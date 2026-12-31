/** Photographs every team's car from the side: the page that `scripts/grandprix/portraits.js` opens. */
import * as THREE from 'three';
import { loadAssets } from '../../../src/games/grandprix/gl/assets';
import { createStage } from '../../../src/games/grandprix/gl/stage';
import { createSession } from '../../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../../src/games/grandprix/season';
import { buildTrack } from '../../../src/games/grandprix/track';
import { PLAYER, TEAM_IDS } from '../../../src/games/grandprix/teams';

/** Of one car in the sheet, and how many times over it is drawn before it is made that small. */
const CELL = [560, 160] as const;
const OVER = 3;
/** Metres from side to side, and how high the middle of the picture is. */
const WIDE = 4.95;
const MIDDLE = 0.55;

const page = window as unknown as { made?: string; wrong?: string };
const shoot = async (): Promise<string> => {
  const [w, h] = [CELL[0] * OVER, CELL[1] * OVER];
  const stage = createStage(document.getElementById('c') as HTMLCanvasElement, () => loadAssets(() => {}), 'high');
  stage.resize(w, h);
  const track = buildTrack('montmelo');
  const sheet = new OffscreenCanvas(CELL[0], CELL[1] * TEAM_IDS.length);
  const on = sheet.getContext('2d')!;
  on.imageSmoothingQuality = 'high';
  const lens = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, (WIDE * h) / w / 2, (-WIDE * h) / w / 2, 0.1, 60);
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
  const { renderer } = stage;
  const career = newCareer();
  for (const [n, team] of TEAM_IDS.entries()) {
    const s = createSession(track, { mode: 'race', laps: 3, entries: entriesOf({ ...career, seats: { ...career.seats, [PLAYER.id]: team } }), difficulty: 'pro', seed: 5, toll: 'none' });
    const me = s.cars[s.player];
    if (n) await stage.recast(s.cars.map(c => c.entry), s.player);
    else await stage.load(track, s.cars.map(c => c.entry), s.player);
    for (const c of s.cars) if (c !== me) c.x += 4000;
    stage.rig.still([me.x + 3, me.y + 1, me.z + 3], [me.x, me.y, me.z], 40);
    stage.frame(s.cars, s.player, 1 / 60, { aid: false, rush: 0, flash: 0, fade: 1, blur: 0 });
    const studio = new THREE.Scene();
    const sky = stage.fleet!.group.parent as THREE.Scene;
    studio.environment = sky.environment;
    studio.environmentIntensity = sky.environmentIntensity * 1.5;
    // From its left, so that it drives to the left as everything in the menus does, and lit over the photographer's shoulder.
    const left = new THREE.Vector3(Math.sin(me.a), 0, -Math.cos(me.a));
    const ahead = new THREE.Vector3(Math.cos(me.a), 0, Math.sin(me.a));
    const at = new THREE.Vector3(me.x, me.y + MIDDLE, me.z).addScaledVector(ahead, 0.02);
    const lamp = new THREE.DirectionalLight('#fff4e2', 3.4);
    lamp.position.copy(at).addScaledVector(left, 6).addScaledVector(ahead, 3).add(new THREE.Vector3(0, 8, 0));
    lamp.target.position.copy(at);
    studio.add(stage.fleet!.group, lamp, lamp.target);
    lens.position.copy(at).addScaledVector(left, 20).add(new THREE.Vector3(0, 0.9, 0));
    lens.lookAt(at);
    // The paint writes its own alpha for the blur of the road, so what is car and what is not comes from two backgrounds.
    const shots = [0, 1].map(k => {
      renderer.setRenderTarget(target);
      renderer.setClearColor(new THREE.Color(k, k, k), 1);
      renderer.clear();
      renderer.render(studio, lens);
      const raw = new Uint16Array(w * h * 4);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, raw);
      return raw;
    });
    const out = new ImageData(w, h);
    const half = THREE.DataUtils.fromHalfFloat;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4;
      const o = (y * w + x) * 4;
      const cover = Math.min(1, Math.max(0, 1 - (half(shots[1][i + 1]) - half(shots[0][i + 1]))));
      if (cover < 0.004) continue;
      for (let c = 0; c < 3; c++) {
        // The film curve the game ends with, near enough for a thumbnail, and then to sRGB.
        const v = (half(shots[0][i + c]) / cover) * 0.95;
        const film = Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14));
        out.data[o + c] = 255 * (film < 0.0031308 ? film * 12.92 : 1.055 * film ** (1 / 2.4) - 0.055);
      }
      out.data[o + 3] = cover * 255;
    }
    const whole = new OffscreenCanvas(w, h);
    whole.getContext('2d')!.putImageData(out, 0, 0);
    on.drawImage(whole, 0, n * CELL[1], CELL[0], CELL[1]);
    renderer.setRenderTarget(null);
  }
  const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/webp', quality: 0.6 })).arrayBuffer());
  return btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
};
shoot().then(made => (page.made = made), (e: Error) => (page.wrong = String(e.stack)));
