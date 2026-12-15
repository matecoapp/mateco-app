// Súkromné úložisko (1.1.30.2, GDPR): buckety inspections, protocols a supplier-docs nie sú verejné.
// V zázname ostáva odkaz v tvare …/storage/v1/object/public/<bucket>/<cesta> (staré aj nové rovnako);
// pri zobrazení sa z neho odvodí bucket + cesta a použije sa dočasný podpísaný odkaz (platí 1 h, cache v pamäti).
const BUCKETS = ["inspections", "protocols", "supplier-docs"];
const TTL_S = 3600;
const RENEW_MS = 5 * 60 * 1000; // odkaz sa obnoví 5 min pred vypršaním

export function createStorageSigner(supabase, baseUrl) {
  const pub = `${String(baseUrl || "").replace(/\/+$/, "")}/storage/v1/object/public/`;
  const cache = new Map(); // verejná URL → { url, exp }
  const waiting = new Map(); // verejná URL → [resolve]
  let timer = null;

  // { bucket, path } z odkazu do vlastného úložiska, inak null
  function parse(u) {
    if (typeof u !== "string" || !u.startsWith(pub)) return null;
    const rest = u.slice(pub.length).split(/[?#]/)[0];
    const i = rest.indexOf("/");
    const bucket = rest.slice(0, i);
    if (i < 1 || !BUCKETS.includes(bucket)) return null;
    let path;
    try { path = decodeURI(rest.slice(i + 1)); } catch { return null; }
    return path && !path.split("/").includes("..") ? { bucket, path } : null;
  }
  const cached = (u) => { const c = cache.get(u); return c && c.exp > Date.now() ? c.url : null; };

  async function flush() {
    timer = null;
    const batch = new Map(waiting);
    waiting.clear();
    const byBucket = {};
    for (const u of batch.keys()) { const p = parse(u); (byBucket[p.bucket] ||= []).push([u, p.path]); }
    await Promise.all(Object.entries(byBucket).map(async ([bucket, items]) => {
      for (let k = 0; k < items.length; k += 100) {
        const part = items.slice(k, k + 100);
        let data = null;
        try { ({ data } = await supabase.storage.from(bucket).createSignedUrls(part.map((x) => x[1]), TTL_S)); } catch { /* offline */ }
        part.forEach(([u], j) => {
          const s = data?.[j]?.signedUrl || null;
          if (s) cache.set(u, { url: s, exp: Date.now() + TTL_S * 1000 - RENEW_MS });
          for (const r of batch.get(u)) r(s);
        });
      }
    }));
  }

  // Podpísaný odkaz (alebo null, keď sa nedá — offline, bez práva); iný odkaz sa vráti bez zmeny.
  function signOrNull(u) {
    if (!parse(u)) return Promise.resolve(u);
    const c = cached(u);
    if (c) return Promise.resolve(c);
    return new Promise((resolve) => {
      if (!waiting.has(u)) waiting.set(u, []);
      waiting.get(u).push(resolve);
      if (!timer) timer = setTimeout(flush, 0); // viac odkazov z jedného vykreslenia → jedna požiadavka na bucket
    });
  }
  // Na fetch, Image, window.open — keď sa podpísať nedá, ostane pôvodný odkaz (správa sa ako doteraz pri chybe).
  const signedUrl = async (u) => (await signOrNull(u)) || u;

  // HTML tlače/náhľadu (srcdoc) — všetky odkazy do vlastného úložiska sa vymenia za podpísané.
  async function signHtml(html) {
    if (typeof html !== "string" || !html.includes(pub)) return html;
    const esc = pub.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = [...new Set(html.match(new RegExp(`${esc}[^"'<>\\s)\\\\]+`, "g")) || [])];
    const signed = await Promise.all(found.map(signOrNull));
    const map = new Map(found.map((u, i) => [u, signed[i]]));
    // &amp; v atribúte = & (podpísaný odkaz má ?token=)
    return html.replace(new RegExp(`${esc}[^"'<>\\s)\\\\]+`, "g"), (u) => (map.get(u) ? map.get(u).replace(/&/g, "&amp;") : u));
  }

  // Celá stránka: <img src> a <a href> do úložiska sa prepíšu na podpísaný odkaz, kdekoľvek ich React vykreslí.
  function watchDom(root = document.documentElement) {
    const fix = (el) => {
      const attr = el.tagName === "A" ? "href" : el.tagName === "IMG" ? "src" : null;
      const u = attr && el.getAttribute(attr);
      if (!parse(u)) {
        // React dal prvku iný odkaz (nie náš podpísaný) — prvok už nepatrí k pôvodnému súboru
        if (u && el.dataset.ulozisko && cached(el.dataset.ulozisko) !== u) delete el.dataset.ulozisko;
        return;
      }
      if (el.dataset.uloziskoFail === u) return; // podpísať sa nedalo — ostáva pôvodný odkaz (chyba ako doteraz, onError)
      el.dataset.ulozisko = u;
      const now = cached(u);
      if (now) { el.setAttribute(attr, now); return; }
      // obrázok bez src, kým čaká na odkaz — inak by skúsil verejný (zamietnutý) a spustil onError
      if (attr === "src") el.removeAttribute("src");
      signOrNull(u).then((s) => {
        const cur = el.getAttribute(attr);
        if (el.dataset.ulozisko !== u || (cur !== null && cur !== u)) return;
        if (!s) el.dataset.uloziskoFail = u;
        el.setAttribute(attr, s || u);
      });
    };
    const scan = (n) => {
      if (n.nodeType !== 1) return;
      if (n.tagName === "IMG" || n.tagName === "A") fix(n);
      n.querySelectorAll?.("img[src], a[href]").forEach(fix);
    };
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "attributes") fix(m.target);
        else m.addedNodes.forEach(scan);
      }
    });
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "href"] });
    scan(root);
    // Odkaz (PDF) otvorený po vypršaní platnosti — nový podpísaný odkaz.
    const onClick = (e) => {
      const a = e.target?.closest?.("a[data-ulozisko]");
      const u = a?.dataset.ulozisko;
      if (!u || cached(u) === a.getAttribute("href")) return;
      e.preventDefault();
      const w = a.target === "_blank" ? window.open("", "_blank") : null;
      if (w) w.opener = null;
      signedUrl(u).then((s) => { a.setAttribute("href", s); if (w) w.location.href = s; else window.location.href = s; });
    };
    document.addEventListener("click", onClick, true);
    return () => { mo.disconnect(); document.removeEventListener("click", onClick, true); };
  }

  return { parse, signedUrl, signHtml, watchDom };
}
