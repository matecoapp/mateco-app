// Ostrosť záberu (1.1.30.2): ostrý vs. pohybom rozmazaný vs. rovnomerný / tmavý obraz.
import { describe, it, expect } from "vitest";
import { sharpness, isBlurry, BLUR_LIMIT } from "./ostrost.js";

const W = 320, H = 240;
// „Scéna“: náhodné obdĺžniky (ostré hrany) s jasom 0–255 × k (k = expozícia).
function scene(k = 1) {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const g = new Float32Array(W * H).fill(120);
  for (let n = 0; n < 60; n++) {
    const x0 = Math.floor(rnd() * W), y0 = Math.floor(rnd() * H), w = 5 + Math.floor(rnd() * 60), h = 5 + Math.floor(rnd() * 60), v = rnd() * 255;
    for (let y = y0; y < Math.min(H, y0 + h); y++) for (let x = x0; x < Math.min(W, x0 + w); x++) g[y * W + x] = v;
  }
  return g.map((v) => v * k);
}
// pohybové rozmazanie posunom (priemer L kópií v smere dx, dy)
function motion(g, L, dx, dy) {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let i = 0; i < L; i++) { const xx = Math.min(W - 1, Math.max(0, x + Math.round((i - L / 2) * dx))), yy = Math.min(H - 1, Math.max(0, y + Math.round((i - L / 2) * dy))); s += g[yy * W + xx]; }
    o[y * W + x] = s / L;
  }
  return o;
}
const rgba = (g) => { const d = new Uint8ClampedArray(W * H * 4); g.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }); return d; };
const s = (g) => sharpness(rgba(g), W, H);

describe("sharpness", () => {
  it("ostrá scéna vysoko nad prahom, aj tmavá (8 % jasu)", () => {
    expect(s(scene())).toBeGreaterThan(2 * BLUR_LIMIT);
    expect(isBlurry(s(scene(0.08)))).toBe(false);
  });
  it("pohybové rozmazanie o 1–2 % šírky (vodorovne, zvislo, šikmo) je pod prahom", () => {
    expect(isBlurry(s(motion(scene(), 4, 1, 0)))).toBe(true);
    expect(isBlurry(s(motion(scene(), 6, 0, 1)))).toBe(true);
    expect(isBlurry(s(motion(scene(), 5, 1, 1)))).toBe(true);
    expect(isBlurry(s(motion(scene(0.1), 6, 1, 0)))).toBe(true); // tmavá rozmazaná
  });
  it("rovnomerný obraz (stena, jedna farba, plynulý prechod) sa nehlási", () => {
    expect(s(new Float32Array(W * H).fill(90))).toBe(null);
    let seed = 3; const noise = new Float32Array(W * H).map(() => 100 + ((seed = (seed * 16807) % 2147483647) % 7) - 3);
    expect(isBlurry(s(noise))).toBe(false);
    expect(isBlurry(s(new Float32Array(W * H).map((_, i) => 30 + (i % W) / 2)))).toBe(false);
    expect(isBlurry(null)).toBe(false);
  });
});
