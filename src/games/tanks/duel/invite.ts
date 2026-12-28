/**
 * The invite as a link and as a square code to scan. The fragment is read
 * without the rest of the duel, which stays unloaded for everybody else.
 */
import type { Invite } from './link';
import type { ArenaType } from '../terrain';
import type { Difficulty } from '../ai';

const FRAGMENT = /^#duel=([0-9a-f]{32})\.(hills|canyon|mesa|ridges|bunker)\.(rookie|gunner|veteran)$/;

export function readInvite(hash: string): Invite | null {
  const found = FRAGMENT.exec(hash);
  return found ? { key: found[1], arena: found[2] as ArenaType, level: found[3] as Difficulty } : null;
}

export const fragment = ({ key, arena, level }: Invite): string => `#duel=${key}.${arena}.${level}`;

/** Draws `text` as a QR code, one canvas pixel to a module, with the quiet border scanners need. */
export async function drawCode(canvas: HTMLCanvasElement, text: string): Promise<void> {
  const { default: qrcode } = await import('qrcode-generator');
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  canvas.width = canvas.height = n + 8;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, n + 8, n + 8);
  ctx.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) ctx.fillRect(x + 4, y + 4, 1, 1);
}
