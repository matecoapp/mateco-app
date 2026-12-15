// Ostrosť záberu fotoaparátu platformy (1.1.30.2, Rado 15. 12.: pohybom rozmazané fotky checkera).
// Rozptyl Laplaciánu (2. derivácia) po 4 smeroch (—, |, \, /) delený energiou gradientu v tom smere: ≈ 1 / šírka hrany v px
// pri ~320 px, nezávislé od jasu a kontrastu (tmavá fotka vyjde rovnako). Berie sa najhorší smer — pohybové rozmazanie je jednosmerné.
// Kalibrácia v Chrome (3 fotky strojov, JPEG): ostrá 2,1–3,3 (aj stmavená na 5 %); pohyb o 1 % šírky 0,60–0,91, o 2 % 0,32–0,83;
// rozostrenie 0,2–0,3; pohyb 0,5 % šírky 1,5–1,9 (nehlási). Prah 1,0 — radšej nehlásiť zbytočne.
export const BLUR_LIMIT = 1.0;
// null = nedá sa posúdiť (rovnomerný obraz: stena, tma bez detailu, jednofarebná plocha) — nehlási sa.
export function sharpness(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  const r = [1, w, w + 1, w - 1].map((d) => {
    let s2 = 0, s1 = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const a = g[i - d], b = g[i + d], d2 = a + b - 2 * g[i], d1 = (b - a) / 2;
      s2 += d2 * d2; s1 += d1 * d1;
    }
    return [s2, s1];
  });
  const max = Math.max(...r.map((x) => x[1]));
  if (!(max / ((w - 2) * (h - 2)) > 0.02)) return null;
  // smer takmer bez hrán (pruhy, plynulý prechod svetla) nehodnotiť — dal by falošne nízke číslo
  return Math.min(...r.filter((x) => x[1] >= max * 0.1).map(([s2, s1]) => s2 / s1));
}
export const isBlurry = (s) => s != null && s < BLUR_LIMIT;
// Ostrosť JPEG záberu; pri chybe alebo po 1,5 s null (fotenie sa nikdy nezablokuje).
export async function blobSharpness(blob) {
  const t0 = performance.now();
  const calc = async () => {
    const bm = await createImageBitmap(blob);
    const k = 320 / Math.max(bm.width, bm.height), w = Math.max(3, Math.round(bm.width * k)), h = Math.max(3, Math.round(bm.height * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.drawImage(bm, 0, 0, w, h); bm.close?.();
    const s = sharpness(x.getImageData(0, 0, w, h).data, w, h);
    window.__ostrost = { s, ms: Math.round(performance.now() - t0) }; // pre e2e test a ladenie na telefóne
    return s;
  };
  return Promise.race([calc(), new Promise((r) => setTimeout(r, 1500, null))]).catch(() => null);
}
