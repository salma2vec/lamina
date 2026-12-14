/** Digital topology for material labels: 4-connected material / 8-connected complement. */
export function validateGrid(labels, width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 262144)
    throw new RangeError('Grid must contain 1..262144 pixels.');
  if (!labels || labels.length !== width * height) throw new RangeError('Grid dimensions differ from labels.');
  for (const value of labels) if (!Number.isInteger(value) || !((value >= 0 && value < 6) || value === 255))
    throw new RangeError('Material labels must be 0..5 or 255 (outside).');
}

export function connectedRegions(mask, width, height, connectivity = 4) {
  if (mask.length !== width * height || ![4, 8].includes(connectivity)) throw new RangeError('Invalid mask or connectivity.');
  const ids = new Int32Array(mask.length).fill(-1), sizes = [], queue = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || ids[start] >= 0) continue;
    const id = sizes.length; let head = 0, tail = 1; queue[0] = start; ids[start] = id;
    while (head < tail) {
      const p = queue[head++], x = p % width, y = Math.floor(p / width);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (connectivity === 4 && Math.abs(dx) + Math.abs(dy) !== 1)) continue;
        const nx = x + dx, ny = y + dy, q = ny * width + nx;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && mask[q] && ids[q] < 0) {
          ids[q] = id; queue[tail++] = q;
        }
      }
    }
    sizes.push(tail);
  }
  return { ids, sizes };
}

export function materialRegions(labels, width, height, label) {
  validateGrid(labels, width, height);
  if (!Number.isInteger(label) || label < 0 || label >= 6) throw new RangeError('Invalid material.');
  const foreground = Uint8Array.from(labels, v => v === label ? 1 : 0);
  const pw = width + 2, ph = height + 2, background = new Uint8Array(pw * ph).fill(1);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    background[(y + 1) * pw + x + 1] = 1 - foreground[y * width + x];
  return { foreground: connectedRegions(foreground, width, height, 4),
           complement: connectedRegions(background, pw, ph, 8) };
}

export function topologySignature(labels, width, height) {
  validateGrid(labels, width, height);
  return [...new Set(labels)].filter(l => l !== 255).sort().map(label => {
    const { foreground, complement } = materialRegions(labels, width, height, label);
    const components = foreground.sizes.length, holes = complement.sizes.length - 1;
    return { label, components, holes, euler: components - holes,
      areaPixels: foreground.sizes.reduce((a, b) => a + b, 0), componentAreas: foreground.sizes };
  });
}
