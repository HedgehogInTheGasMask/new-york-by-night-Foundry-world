import sharp from 'sharp';
import fs from 'node:fs';

const MAPS = {
  s1: 'C:/Users/user1/Desktop/ai slop/assets for vtm/street 1.webp',
  s2: 'C:/Users/user1/Desktop/ai slop/assets for vtm/street 2.webp',
  s3: 'C:/Users/user1/Desktop/ai slop/assets for vtm/street 3.webp',
  s10: 'C:/Users/user1/Desktop/ai slop/assets for vtm/S10_commercial_ave_v3.webp',
};

export async function detect(name, outPrefix = 'work/' + name) {
  const meta = await sharp(MAPS[name]).metadata();
  const W = 1600, H = Math.round(1600 * meta.height / meta.width);
  const { data } = await sharp(MAPS[name]).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = 0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2];
  // street mask: bright pixels
  const street = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) street[i] = lum[i] > 70 ? 1 : 0;
  // building mask: dark roofs, then remove thin dark lines by box smoothing
  const dark = new Float32Array(W * H);
  const r = 4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
      const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy));
      s += lum[yy * W + xx]; n++;
    }
    dark[y * W + x] = s / n < 92 ? 1 : 0;
  }
  // connected components
  const seen = new Uint8Array(W * H);
  const boxes = [];
  const qx = new Int32Array(W * H), qy = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (seen[y * W + x] || !dark[y * W + x]) continue;
    let head = 0, tail = 0; qx[tail] = x; qy[tail] = y; tail++; seen[y * W + x] = 1;
    let minx = x, maxx = x, miny = y, maxy = y, n = 0;
    while (head < tail) {
      const cx = qx[head], cy = qy[head]; head++; n++;
      if (cx < minx) minx = cx; if (cx > maxx) maxx = cx;
      if (cy < miny) miny = cy; if (cy > maxy) maxy = cy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const idx = ny * W + nx;
        if (seen[idx] || !dark[idx]) continue;
        seen[idx] = 1; qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
    const area = (maxx - minx + 1) * (maxy - miny + 1);
    if (n < W * H * 0.004 || n / area < 0.5) continue;
    const w = maxx - minx + 1, h = maxy - miny + 1;
    if (w / h < 0.22 || w / h > 4.5) continue;
    boxes.push({ x: minx, y: miny, w, h, fill: n / area });
  }
  // merge overlapping boxes
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 0 && oy > 0) {
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        boxes[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
        boxes.splice(j, 1); merged = true; break;
      }
    }
  }
  const k = meta.width / W;
  const full = boxes.map((b) => ({ x: Math.round(b.x * k), y: Math.round(b.y * k), w: Math.round(b.w * k), h: Math.round(b.h * k) }));
  fs.writeFileSync(outPrefix + '.json', JSON.stringify({ width: meta.width, height: meta.height, walls: full, street: { W, H } }, null, 1));
  // preview with boxes
  const pw = 900, ph = Math.round(900 * meta.height / meta.width);
  const svg = `<svg width=\"${pw}\" height=\"${ph}\">${full.map(b => `<rect x=\"${b.x * pw / meta.width}\" y=\"${b.y * ph / meta.height}\" width=\"${b.w * pw / meta.width}\" height=\"${b.h * ph / meta.height}\" fill=\"none\" stroke=\"#ff0044\" stroke-width=\"2\"/>`).join('')}</svg>`;
  await sharp(MAPS[name]).resize(pw, ph).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 72 }).toFile(outPrefix + '-walls.jpg');
  return full;
}
if (process.argv[1].endsWith('detect-walls-103.mjs')) {
  for (const n of Object.keys(MAPS)) {
    const b = await detect(n);
    console.log(n, b.length, 'boxes');
  }
}
