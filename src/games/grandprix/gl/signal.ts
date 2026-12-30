/** The board of `signal.ts` as it is seen: one shape and one small sheet, of which only the letters' places change, and only as it goes up. */
import * as THREE from 'three';
import { GROWS, LETTER, linesOf, SIGNAL, type Word } from '../signal';
import { painted } from './slim';

const SIGNS = 'PL0123456789BOX>';
/** Cells across and down the sheet, and pixels to each. */
const [ACROSS, DOWN, W, H] = [8, 2, 128, 160];
/** How many signs there may be on it, and the back, the rim and the two poles behind them. */
const PLACES = 6;

/** Where each sign goes on the board, as whoever it is meant for sees it: its left and right edge and its foot and top, in halves of the board's width from the middle and in halves of its height. */
export const layOut = (w: Word): { sign: string; at: [number, number, number, number] }[] => linesOf(w).flatMap((line, row) => {
  const wide = [...line].map((_, k): number => (!w.box && !k ? LETTER : 1));
  const all = wide.reduce((a, b) => a + b);
  let to = -1;
  return [...line].map((sign, k) => ({ sign, at: [to, (to += (2 * wide[k]) / all), -row, 1 - row] as [number, number, number, number] }));
});

/** Paint that nothing shines on, `lit` times as bright as on the sheet; with the mark that keeps the blur of the road off it, like the dash. The board grows with the distance (`grown`) and its poles do not. */
const paint = (map: THREE.Texture, lit: number): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, lit: { value: lit } }, side: THREE.DoubleSide,
    vertexShader: `attribute float grows; varying vec2 vQ;
void main(){
  vQ = uv;
  float far = length(modelViewMatrix[3].xyz) / projectionMatrix[1][1] / ${GROWS.from.toFixed(2)};
  float size = clamp(far, 1.0, ${GROWS.most.toFixed(2)});
  float k = mix(1.0, size, grows);
  float foot = ${(-SIGNAL.tall / 2).toFixed(3)};
  float over = position.y < foot - 0.1 ? 0.0 : ${GROWS.over.toFixed(2)} * (size - 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, foot + (position.y - foot) * k, position.z * k - over, 1.0);
}`,
    fragmentShader: 'uniform sampler2D map; uniform float lit; varying vec2 vQ; void main(){ gl_FragColor = vec4(texture2D(map, vQ).rgb * vec3(0.86, 0.9, 0.94) * lit, 0.01); }'
  });

function sheet(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [ACROSS * W, DOWN * H];
  const c = canvas.getContext('2d')!;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  [...SIGNS].forEach((sign, k) => {
    const [x, y] = [(k % ACROSS) * W, Math.floor(k / ACROSS) * H];
    const box = k >= 12;
    c.fillStyle = box ? '#f5c211' : '#08090a';
    c.fillRect(x, y, W, H);
    c.fillStyle = box ? '#08090a' : '#fff36b';
    c.save();
    c.translate(x + W / 2, y + H / 2);
    if (sign === '>') {
      c.beginPath();
      for (const [a, b] of [[-58, -20], [4, -20], [4, -60], [60, 0], [4, 60], [4, 20], [-58, 20]]) c.lineTo(a, b);
      c.fill();
    } else {
      c.font = '900 150px "Arial Black", "Helvetica Neue", Impact, sans-serif';
      const m = c.measureText(sign);
      // Every one as wide and as tall as there is room for: they have a second to be read in.
      c.scale(116 / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight || 100), 142 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 110));
      c.fillText(sign, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    }
    c.restore();
  });
  const t = painted(new THREE.CanvasTexture(canvas));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Its middle at the origin and its face to -x, turned back round where the crew is a mirror image, or it would read backwards; the arrow is
 * left as it is, to the side the pits are on.
 */
export function createSignBoard(side: 1 | -1, lit = 1): { mesh: THREE.Mesh; write(w: Word): void; dispose(): void } {
  const quads = PLACES + 4;
  const [pos, uv] = [new Float32Array(quads * 12), new Float32Array(quads * 8)];
  const index: number[] = [];
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const poles = PLACES + 2;
  shape.setAttribute('grows', new THREE.BufferAttribute(new Float32Array(quads * 4).map((_, k) => Number(k < poles * 4)), 1));
  const { half, tall } = SIGNAL;
  const hands = SIGNAL.up - 1.02;
  /** One flat piece, by what is across and up of it, `deep` metres behind the face, and a cell of the sheet or only the dark of one. */
  const put = (k: number, [a, b, foot, top]: readonly [number, number, number, number], deep: number, sign: string | null): void => {
    for (const [n, [z, y]] of [[a, foot], [b, foot], [b, top], [a, top]].entries()) pos.set([deep, y, z], (k * 4 + n) * 3);
    const i = SIGNS.indexOf(sign ?? 'P');
    const back = side < 0 && sign !== '>';
    const at = (f: number, g: number): [number, number] => [((i % ACROSS) + 0.02 + 0.96 * (back ? 1 - f : f)) / ACROSS, (Math.floor(i / ACROSS) + 0.02 + 0.96 * g) / DOWN];
    [[0, 1], [1, 1], [1, 0], [0, 0]].forEach(([f, g], n) => uv.set(sign ? at(f, g) : at(0.01, 0.01), (k * 4 + n) * 2));
  };
  for (let k = 0; k < quads; k++) index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  shape.setIndex(index);
  const [w, h] = [half, tall / 2];
  put(PLACES, [-w - 0.05, w + 0.05, -h - 0.05, h + 0.05], 0.05, null);
  put(PLACES + 1, [-w - 0.05, w + 0.05, -0.012, 0.012], -0.004, null);
  for (const [k, z] of [-0.24, 0.24].entries()) put(poles + k, [z - 0.022, z + 0.022, -h - hands, -h], 0.03, null);
  const map = sheet();
  const look = paint(map, lit);
  const mesh = new THREE.Mesh(shape, look);
  mesh.name = 'signal';
  mesh.visible = false;
  let has = '';
  const write = (word: Word): void => {
    const id = linesOf(word).join();
    if (id === has) return;
    has = id;
    const all = layOut(word);
    for (let k = 0; k < PLACES; k++) {
      const q = all[k];
      // The pits are at +z, which is right for whoever comes along; and where that is on the left the whole word is turned round, not its letters alone.
      if (q) put(k, [Math.min(q.at[0] * side, q.at[1] * side) * w, Math.max(q.at[0] * side, q.at[1] * side) * w, q.at[2] * h, q.at[3] * h], 0, q.sign);
      else put(k, [0, 0, 0, 0], 0, null);
    }
    shape.getAttribute('position').needsUpdate = true;
    shape.getAttribute('uv').needsUpdate = true;
  };
  write({ box: false, place: 1, togo: 1 });
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, SIGNAL.tall, 0), 2.6 * GROWS.most);
  return {
    mesh, write,
    dispose() {
      shape.dispose();
      look.dispose();
      map.dispose();
    }
  };
}
