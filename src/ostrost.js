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

// 1.1.34 (bod 13): snímka z videa (iPhone/Safari, záložná cesta) — n snímok po ~gap ms, vráti canvas najostrejšej.
// first = už nakreslená prvá snímka (okamih stlačenia). V pamäti najviac 2 plné snímky; celé najviac ~maxMs.
export async function sharpestFrame(video, first, { n = 4, gap = 120, maxMs = 800 } = {}) {
  const t0 = performance.now();
  const sm = document.createElement("canvas");
  const score = (c) => {
    const k = 320 / Math.max(c.width, c.height); sm.width = Math.max(3, Math.round(c.width * k)); sm.height = Math.max(3, Math.round(c.height * k));
    const x = sm.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0, sm.width, sm.height);
    return sharpness(x.getImageData(0, 0, sm.width, sm.height).data, sm.width, sm.height) ?? -1; // bez detailu = najhoršia, ale stále použiteľná
  };
  const nextFrame = () => new Promise((r) => { const to = setTimeout(r, gap + 80); video.requestVideoFrameCallback?.(() => { clearTimeout(to); r(); }); });
  let best = first, bestS = score(first), cur = document.createElement("canvas");
  const scores = [bestS];
  for (let i = 1; i < n && performance.now() - t0 < maxMs; i++) {
    await new Promise((r) => setTimeout(r, gap));
    await nextFrame();
    cur.width = video.videoWidth || first.width; cur.height = video.videoHeight || first.height;
    cur.getContext("2d").drawImage(video, 0, 0, cur.width, cur.height);
    const s = score(cur); scores.push(s);
    if (s > bestS) [best, cur, bestS] = [cur, best, s]; // horšia sa prepíše ďalšou snímkou (aj first — volajúci berie vrátený canvas)
  }
  window.__burst = { n: scores.length, scores, best: scores.indexOf(bestS), ms: Math.round(performance.now() - t0) }; // pre e2e test a ladenie na telefóne
  for (const c of [cur, sm]) c.width = c.height = 0; // Safari: pamäť canvasov (4K) uvoľniť hneď, nie až pri GC (R-6)
  return best;
}
