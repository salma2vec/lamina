/** Draw seam lines on a 2D canvas as a bronze bead: a dark body with a bright ridge. */

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{pts:number[], closed:boolean}[]} lines in grid pixels
 * @param {number} k canvas pixels per grid pixel
 * @param {number} width line width in canvas pixels
 */
export function drawSeams(ctx, lines, k, width) {
  if (!lines.length) return;
  const path = new Path2D();
  for (const l of lines) {
    const p = l.pts;
    path.moveTo(p[0] * k, p[1] * k);
    for (let i = 2; i < p.length; i += 2) path.lineTo(p[i] * k, p[i + 1] * k);
    if (l.closed) path.closePath();
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(32, 22, 10, 0.45)';
  ctx.lineWidth = width + 1.5;
  ctx.stroke(path);
  ctx.strokeStyle = '#7a5426';
  ctx.lineWidth = width;
  ctx.stroke(path);
  ctx.strokeStyle = '#c99a52';
  ctx.lineWidth = Math.max(1, width * 0.38);
  ctx.translate(-width * 0.12, -width * 0.12);
  ctx.stroke(path);
  ctx.restore();
}
