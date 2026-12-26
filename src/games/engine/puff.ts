/**
 * Anything that is a heap of round lobes, a cloud, a bush, the crown of a tree,
 * in flat tones: the whole heap in its shade, then smaller and smaller heaps of
 * lighter tone pushed towards the light. Its edges are clean curves and nothing
 * in it is textured, so it sits beside the rest of a cabinet's flat drawing.
 */
export interface PuffLobe {
  x: number;
  y: number;
  r: number;
}

/**
 * @param tones from the shaded side to the lit one; each is laid over the last.
 * @param light which way the light comes from, as a direction (y up is negative).
 */
export function drawPuff(ctx: CanvasRenderingContext2D, lobes: readonly PuffLobe[], tones: readonly string[], light: readonly [number, number] = [-0.5, -0.85]): void {
  tones.forEach((tone, i) => {
    // The first step in leaves only a rim of shade; the last is a cap of light.
    const step = i === 0 ? 0 : 0.1 + (i / tones.length) * 0.42;
    ctx.fillStyle = tone;
    ctx.beginPath();
    for (const { x, y, r } of lobes) {
      const at = r * (1 - step);
      const cx = x + light[0] * r * step;
      const cy = y + light[1] * r * step;
      ctx.moveTo(cx + at, cy);
      ctx.arc(cx, cy, at, 0, Math.PI * 2);
    }
    ctx.fill();
  });
}
