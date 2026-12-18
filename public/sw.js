// Service worker — beží nezávisle od otvorenej appky/karty. Tri úlohy:
// 1) keď príde push správa zo servera, zobrazí ju ako notifikáciu v telefóne/PC
// 2) keď na ňu niekto klikne, otvorí (alebo prepne na už otvorenú) appku a
//    pošle jej presne to miesto, kam má doskočiť (appka si to prevezme sama
//    pri načítaní — cez "?notif=" v URL, appka to sama vyčistí z adresy).
// 3) appshell cache (Fáza 1 offline režimu) — appka sa spustí aj bez signálu,
//    ak ju telefón už predtým aspoň raz načítal online.
//
// skipWaiting/clients.claim — bez tohto by nová verzia service workera (napr.
// keď sa táto logika niekedy nabudúce upraví) čakala, kým človek úplne
// zavrie VŠETKY otvorené karty/appku, než by sa vôbec prevzala — dovtedy by
// ticho bežala tá stará verzia, čo o žiadnych zmenách nevie. Toto zaisťuje,
// že sa nová verzia ujme hneď.
//
// CACHE_VERSION dosadí zostavenie (vite.config.js, swCacheVersion) podľa obsahu
// zostavy — pri každej novej verzii sa zmení sama (1.1.30). Hodnota tu je len pre vývoj.
const CACHE_VERSION = "mateco-appshell-v6";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Appshell (vstupná stránka) sa nacachuje hneď pri inštalácii pod pevným
  // kľúčom (scope appky), nech je k dispozícii aj pri úplne prvom offline
  // štarte cez URL s iným query stringom (napr. "?notif=..." z notifikácie).
  // Spolu s ňou aj jej súbory (JS/CSS) — prvé načítanie prebehne ešte pred
  // service workerom, takže by inak v cache chýbali a offline štart by zlyhal.
  // 1.1.32 (T-1): stránka a jej JS/CSS sa musia stiahnuť celé, inak inštalácia zlyhá — ostane starý service worker aj jeho cache
  // a prehliadač skúsi aktualizáciu neskôr (slabý signál nesmie nechať telefón bez spustiteľnej platformy). Obrázky a písma sú nepovinné.
  event.waitUntil((async () => {
    const res = await fetch(self.registration.scope, { cache: "no-cache" }); // nie stará stránka z HTTP cache prehliadača (1.1.30)
    if (!res.ok) throw new Error(`stránka HTTP ${res.status}`);
    const html = await res.clone().text();
    const cache = await caches.open(CACHE_VERSION);
    const urls = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|ico|webmanifest))"/g)]
      .map((m) => new URL(m[1], self.registration.scope).href)
      .filter((u) => u.startsWith(self.location.origin));
    const must = (u) => /\.(?:js|css)$/.test(u);
    await Promise.all(urls.map((u) => fetch(u).then((r) => {
      if (r.ok) return cache.put(u, r);
      if (must(u)) throw new Error(`${u} HTTP ${r.status}`);
    }, (e) => { if (must(u)) throw e; })));
    await cache.put(self.registration.scope, res); // stránka až po jej súboroch — cache so stránkou = úplná (activate)
    // Písmo z platformy (fonts/barlow.css → *.woff2) — aby aj prvý štart bez signálu mal Barlow.
    const fontCss = urls.find((u) => u.endsWith("/fonts/barlow.css"));
    if (fontCss) {
      const css = await (await caches.match(fontCss))?.text() || "";
      const files = [...css.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => new URL(m[1].replace(/['"]/g, ""), fontCss).href);
      await Promise.all(files.map((u) => fetch(u).then((r) => (r.ok ? cache.put(u, r) : null)).catch(() => {})));
    }
  })().catch(async (e) => { await caches.delete(CACHE_VERSION); throw e; }));
});
// Staré súbory predošlých verzií (/assets/…) — po načítaní novej stránky ostanú len tie, ktoré používa.
async function pruneOldAssets(cache, html) {
  const keep = new Set([...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1], self.registration.scope).href));
  if (!keep.size) return;
  const keys = await cache.keys();
  await Promise.all(keys.filter((r) => r.url.includes("/assets/") && !keep.has(r.url)).map((r) => cache.delete(r)));
}
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      // Stará cache sa zmaže, až keď je nová úplná (má stránku — install ju ukladá až po JS/CSS; 1.1.32 T-1).
      const ready = names.includes(CACHE_VERSION) && !!(await (await caches.open(CACHE_VERSION)).match(self.registration.scope));
      const old = ready ? names.filter((n) => n !== CACHE_VERSION) : [];
      await clients.claim();
      // Stará appshell cache z predošlej verzie sa zahodí — nech sa nehromadí
      // a nech nová appka vždy vie, že jediná platná cache je CACHE_VERSION.
      await Promise.all(old.map((n) => caches.delete(n)));
      // Nový service worker namiesto staršieho (bola stará cache): otvoreným oknám platformy to oznámi.
      // Platforma sa obnoví sama len ak človek nič nerobí (žiadne okno, písanie, neodoslané) — inak žltý pás (1.1.21, Rado).
      if (!old.length) return;
      const wins = await clients.matchAll({ type: "window" });
      wins.forEach((c) => { if (c.url.startsWith(self.registration.scope) && !c.url.includes("portal=")) c.postMessage({ type: "mateco_sw_updated", cache: CACHE_VERSION }); });
    })
  );
});

self.addEventListener("push", (event) => {
  // Podrobný diagnostický výpis — nech vidíme presne, čo service worker
  // skutočne dostal pri OZAJSTNEJ (nie testovacej z DevTools) push správe.
  console.log("[sw] push event prijatý, event.data existuje:", !!event.data);
  // Každý push MUSÍ zobraziť upozornenie — iPhone (aj Chrome) inak berie push ako „tichý“
  // a po niekoľkých takých zariadeniu odber/povolenie zruší (Rado 1. 12.: povolenie sa samo vypína).
  if (!event.data) {
    console.log("[sw] event.data je prázdne — správa prišla bez obsahu.");
    event.waitUntil(self.registration.showNotification("mateco", { body: "Nové upozornenie v platforme.", icon: `${self.registration.scope}icon-192.png`, badge: `${self.registration.scope}icon-192.png`, data: { link: null, notificationId: null } }));
    return;
  }
  let payload;
  try {
    const rawText = event.data.text();
    console.log("[sw] surový text správy (po rozšifrovaní prehliadačom):", rawText);
    payload = JSON.parse(rawText);
    console.log("[sw] JSON rozobraný v poriadku:", payload);
  } catch (e) {
    console.error("[sw] rozobratie správy zlyhalo:", e?.message || e);
    payload = { title: "mateco", body: "Chyba pri čítaní správy — pozri konzolu." };
  }
  const title = payload.title || "mateco";
  const options = {
    body: payload.body || "",
    icon: `${self.registration.scope}icon-192.png`,
    badge: `${self.registration.scope}icon-192.png`,
    data: { link: payload.link || null, notificationId: payload.notificationId || null },
  };
  // Rovnaký druh (podľa názvu) nahradí predošlú neprečítanú push správu
  // a pripočíta počet — namiesto 10 správ jedna „Názov (10)“.
  const tag = payload.kind || title;
  event.waitUntil(
    self.registration.getNotifications({ tag })
      .then((prev) => {
        const count = prev.reduce((sum, n) => sum + (n.data?.count || 1), 0) + 1;
        return self.registration.showNotification(count > 1 ? `${title} (${count})` : title, {
          ...options, tag, renotify: true, data: { ...options.data, count },
        });
      })
      .catch((e) => {
        console.error("[sw] showNotification zlyhalo", e);
        return self.registration.showNotification(title, options); // náhradné — bez zlučovania podľa tagu, ale nikdy nie „tichý“ push
      })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const params = new URLSearchParams();
  if (data.link) params.set("notif", btoa(encodeURIComponent(JSON.stringify(data.link))));
  if (data.notificationId) params.set("notifId", data.notificationId);
  const qs = params.toString();
  const targetUrl = `${self.registration.scope}${qs ? `?${qs}` : ""}`;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        // Otvorený zákaznícky portál (?portal=) správu ignoruje — prepnúť len na platformu.
        if (client.url.startsWith(self.registration.scope) && !client.url.includes("portal=") && "focus" in client) {
          // Appka je už otvorená — pošli jej správu priamo (postMessage),
          // nech si to prepne sama, bez akéhokoľvek načítavania odznova.
          // Meniť adresu (client.navigate) by síce tiež fungovalo, ale vždy
          // by to vynútilo celé opätovné načítanie appky, čo tu netreba.
          client.postMessage({ type: "mateco_notification_click", link: data.link || null, notificationId: data.notificationId || null });
          return client.focus();
        }
      }
      // Appka nie je otvorená vôbec — tu sa novému oknu inak niet ako
      // prihovoriť, kým sa nenačíta, preto ide cez adresu ("?notif=..."),
      // čo appka spracuje sama hneď po svojom (aj tak nutnom) načítaní.
      return clients.openWindow(targetUrl);
    })
  );
});

// --- Appshell cache (Fáza 1) --------------------------------------------
// Len GET a len vlastná doména — volania na Supabase (iná doména, živé dáta)
// sa NIKDY necachujú, musia byť vždy naživo. Appshell je network-first: kým
// je appka online, vždy dostane najčerstvejšiu verziu (appka má aj vlastnú
// kontrolu novej verzie cez version.json, netreba to tu duplikovať) — cache
// sa len potichu dopĺňa popri tom, a použije sa až keď fetch zlyhá (offline).
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // Kontrola novej verzie (version.json?t=…) vždy naživo a bez ukladania — inak cache rastie pri každom návrate do platformy.
  if (url.pathname.endsWith("/version.json")) return;
  // Navigácia (aj ?notif=…, ?portal=…) sa ukladá pod jeden kľúč (scope), nie pod každú adresu zvlášť.
  const isNav = req.mode === "navigate";
  const key = isNav ? self.registration.scope : req;

  // „Obnoviť teraz“ (?_v=…): čakať na novú verziu zo siete, nie pretekať sa so starou z cache (1.1.0, N-01).
  const wantFresh = isNav && url.searchParams.has("_v");

  event.respondWith(
    caches.match(isNav ? key : req).then((cached) => {
      // Stránka vždy priamo zo servera (revalidácia), nie z HTTP cache prehliadača — inak by do 10 min po nasadení
      // telefón otvoril starú stránku a myslel si, že je aktuálny (1.1.30, T-2).
      const fresh = fetch(req, isNav ? { cache: "no-cache" } : undefined)
        .then((res) => {
          // Len úspešné odpovede (404/503 sa neuložia a neponúknu namiesto živej).
          if (res.ok) {
            const copy = res.clone();
            const htmlCopy = isNav ? res.clone() : null; // klon hneď — neskôr telo už číta stránka
            caches.open(CACHE_VERSION).then(async (cache) => {
              await cache.put(key, copy);
              if (htmlCopy) pruneOldAssets(cache, await htmlCopy.text()).catch(() => {});
            });
          }
          // 404/5xx (napr. súbor staršej verzie už na serveri nie je) nesmie vyhrať nad uloženou kópiou (1.1.30, T-1).
          if (!res.ok && res.type !== "opaqueredirect" && cached) throw new Error(`HTTP ${res.status}`);
          return res;
        });
      const networkFetch = fresh.catch(() => cached || (req.mode === "navigate" ? caches.match(self.registration.scope) : undefined));
      if (wantFresh && cached) {
        // Bez siete (alebo po 60 s) stará kópia bez _v — platforma verziu nezapíše a ponuku obnovenia ukáže znova.
        const noV = new URL(req.url);
        noV.searchParams.delete("_v");
        const tooLong = new Promise((resolve, reject) => setTimeout(reject, 60000));
        return Promise.race([fresh, tooLong]).catch(() => Response.redirect(noV.href, 302));
      }

      // Bez cache (úplne prvé načítanie) sa musí počkať na sieť — niet z čoho
      // vziať náhradu. Ak už cache niečo má, "preteká" sa so sieťou: pomalá
      // firemná sieť (napr. CATO gateway) vie live fetch naťahovať aj
      // minúty bez toho, aby vôbec zlyhal (.catch by sa nespustil) — appka
      // by tak visela na "Načítavam..." zbytočne dlho, hoci mala staršiu,
      // funkčnú verziu appshellu hneď poruke. Appka má vlastnú kontrolu
      // novej verzie (version.json), takže krátkodobé podanie staršej cache
      // nič nepokazí — len sa spustí hneď a novšia verzia sa dotiahne potichu.
      if (!cached) return networkFetch;
      const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 3000));
      return Promise.race([networkFetch, timeout]);
    })
  );
});

// --- Odoslanie fronty po zavretí platformy (Background Sync, Chrome Android; 1.1.31) ---
// Platforma pri čakajúcej fronte zaregistruje sync „mateco-outbox“. Prehliadač ho spustí po návrate signálu
// aj keď je platforma zavretá. Posiela sa len to, čo je bezpečné bez platformy:
// nový záznam (v DB ešte nie je) alebo zmena záznamu, ktorý sa medzitým v DB nezmenil (podmienený zápis);
// všetko ostatné (zlúčenie s cudzou zmenou, zmazanie, odmietnutie, zákazky, ostatné druhy) ostáva pre platformu.
// iPhone (Safari) Background Sync nemá — platforma to tam nezaregistruje a fronta odíde po otvorení ako doteraz.
const idb = (store, mode, fn) => new Promise((resolve, reject) => {
  const req = indexedDB.open("mateco_offline", 1);
  req.onupgradeneeded = () => { const db = req.result; ["tables", "outbox"].forEach((s) => db.objectStoreNames.contains(s) || db.createObjectStore(s)); };
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const tx = req.result.transaction(store, mode);
    const out = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(out?.result);
    tx.onerror = () => reject(tx.error);
  };
});
const idbGet = (store, key) => idb(store, "readonly", (s) => s.get(key));
const idbPut = (store, key, v) => idb(store, "readwrite", (s) => s.put(v, key));
const idbDel = (store, key) => idb(store, "readwrite", (s) => s.delete(key));
const idbEntries = (store) => idb(store, "readonly", (s) => {
  const out = { result: [] };
  s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { out.result.push([c.key, c.value]); c.continue(); } };
  return out;
});
const stable = (v) => Array.isArray(v) ? "[" + v.map(stable).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}" : JSON.stringify(v ?? null);
const SIG_FIELDS = { handoverProtocols: ["handoverCustomerSignature", "handoverDriverSignature", "returnCustomerSignature", "returnDriverSignature"], partHandovers: ["customerSignature", "handerSignature"], protocolLogs: ["technicianSignature", "customerSignature"] };

// Prihlásenie: reláciu ukladá platforma do IndexedDB (tables/session, pri odhlásení sa maže).
// Vypršaný token sa obnoví najviac raz od posledného otvorenia platformy: platforma má v zariadení starší
// obnovovací token a server ho po jednej obnove ešte prijme (rodič aktívneho tokenu) — po dvoch by reláciu zrušil.
async function swSession(cfg) {
  const s = await idbGet("tables", "session");
  if (!s?.access_token) return null;
  if ((s.expires_at || 0) * 1000 > Date.now() + 60000) return s;
  if (s._bySw || !s.refresh_token) return null;
  const r = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: cfg.key, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
  if (!r.ok) return null;
  const n = await r.json();
  const next = { ...s, ...n, expires_at: n.expires_at || Math.floor(Date.now() / 1000) + (n.expires_in || 3600), _bySw: true };
  await idbPut("tables", "session", next);
  return next;
}
let _swFlushRun = null;
async function swFlush() {
  const cfg = await idbGet("tables", "swConfig");
  if (!cfg?.url || !cfg.key) return;
  const sess = await swSession(cfg);
  if (!sess) return;
  const H = { apikey: cfg.key, Authorization: `Bearer ${sess.access_token}` };
  const rest = (path, init = {}) => fetch(`${cfg.url}/rest/v1/${path}`, { ...init, headers: { ...H, "Content-Type": "application/json", ...(init.headers || {}) } });
  const upload = async (bucket, path, blob, type) => {
    const r = await fetch(`${cfg.url}/storage/v1/object/${bucket}/${path}`, { method: "POST", headers: { ...H, "Content-Type": type }, body: blob });
    if (r.ok) return true;
    const t = await r.text().catch(() => "");
    return r.status === 409 || /already exists|Duplicate/i.test(t); // predošlý pokus už prešiel
  };
  const pub = (bucket, path) => `${cfg.url}/storage/v1/object/public/${bucket}/${path}`;
  const toBlob = (dataUrl) => fetch(dataUrl).then((r) => r.blob());
  let netFail = false;
  const swap = new Map(); // base64 → odkaz do úložiska
  const all = await idbEntries("outbox");
  // 1) fotky do úložiska
  for (const [, it] of all) {
    if (it?.kind !== "photoMigration") continue;
    try { if (await upload("inspections", `${it.pathPrefix}/${it.photoId}.jpg`, await toBlob(it.oldValue), "image/jpeg")) swap.set(it.oldValue, pub("inspections", `${it.pathPrefix}/${it.photoId}.jpg`)); } catch { netFail = true; }
  }
  const swapAll = (o) => { let j = JSON.stringify(o); for (const [b, u] of swap) j = j.split(JSON.stringify(b).slice(1, -1)).join(u); return JSON.parse(j); };
  // 2) záznamy: protokoly prvé, čo na niečo čaká, až za tým (ako vo fronte platformy)
  const rank = ([, x]) => (x?.table === "handoverProtocols" ? 0 : x?.item?.afterProtocol ? 2 : 1);
  // len fronta prihláseného účtu (iný účet na zdieľanom zariadení ju pošle sám; kontrola 1.1.31 D3)
  for (const [key, it] of all.filter(([, x]) => x?.table && x.item?.id && !x.kind && !x.deleted && !x.rejectedNotified && x.table !== "jobs" && (!x.uid || x.uid === sess.user?.id)).sort((a, b) => rank(a) - rank(b))) {
    try {
      if (it.item.afterProtocol && (await idbGet("outbox", it.item.afterProtocol))) continue;
      let item = swapAll(it.item);
      for (const f of SIG_FIELDS[it.table] || []) { // podpis do úložiska (ten istý názov ako v platforme — podľa obsahu)
        const v = item[f];
        if (typeof v !== "string" || !v.startsWith("data:image/png;base64,") || it.base?.[f] === v) continue;
        const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))].map((b) => b.toString(16).padStart(2, "0")).join("");
        if (!(await upload("protocols", `podpisy/${hash}.png`, await toBlob(v), "image/png"))) throw new Error("podpis");
        item = { ...item, [f]: pub("protocols", `podpisy/${hash}.png`) };
      }
      if (JSON.stringify(item).includes("data:image/")) continue; // fotka, čo ešte nie je v úložisku — počká na platformu
      const r = await rest(`${it.table}?id=eq.${encodeURIComponent(it.item.id)}&select=id,data,updated_at`);
      if (!r.ok) { netFail = netFail || r.status >= 500; continue; }
      const [row] = await r.json();
      const now = new Date().toISOString();
      let w;
      if (!row && !it.base) w = await rest(it.table, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: it.item.id, data: item, updated_at: now }) });
      else if (row && it.base && stable({ ...row.data, id: row.id, _rev: 0 }) === stable({ ...it.base, _rev: 0 })) {
        w = await rest(`${it.table}?id=eq.${encodeURIComponent(it.item.id)}&updated_at=eq.${encodeURIComponent(row.updated_at)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ data: item, updated_at: now }) });
        if (w.ok && !(await w.clone().json()).length) continue; // medzitým zmenený — rozhodne platforma
      } else continue; // treba zlúčiť s cudzou zmenou — platforma
      if (!w.ok) { netFail = netFail || w.status >= 500; continue; } // odmietnutie rieši platforma (hlásenie človeku)
      const still = await idbGet("outbox", key);
      if (still && JSON.stringify(still.item) === JSON.stringify(it.item)) await idbDel("outbox", key);
      if (it.table === "protocolLogs") await idbDel("outbox", `protocol:${it.item.id}`);
    } catch { netFail = true; }
  }
  // 3) odkazy na fotky v už uložených záznamoch (base64 → odkaz), podmienene ako v platforme
  const byRec = new Map();
  for (const [key, it] of all) if (it?.kind === "photoMigration" && swap.has(it.oldValue)) { const k = `${it.table}:${it.recordId}`; byRec.set(k, [...(byRec.get(k) || []), [key, it]]); }
  for (const [k, list] of byRec) {
    try {
      if (await idbGet("outbox", k)) continue; // záznam ešte čaká vo fronte
      const [, { table, recordId }] = list[0];
      const r = await rest(`${table}?id=eq.${encodeURIComponent(recordId)}&select=id,data,updated_at`);
      if (!r.ok) continue;
      const [row] = await r.json();
      if (!row) continue;
      const data = swapAll(row.data);
      if (JSON.stringify(data) !== JSON.stringify(row.data)) {
        const w = await rest(`${table}?id=eq.${encodeURIComponent(recordId)}&updated_at=eq.${encodeURIComponent(row.updated_at)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ data, updated_at: new Date().toISOString() }) });
        if (!w.ok || !(await w.json()).length) continue;
      }
      for (const [key] of list) await idbDel("outbox", key);
    } catch { netFail = true; }
  }
  if (netFail) throw new Error("fronta: sieť"); // prehliadač skúsi sync znova neskôr
}
self.addEventListener("sync", (event) => {
  if (event.tag !== "mateco-outbox") return;
  event.waitUntil(clients.matchAll({ type: "window" }).then((wins) => {
    // Otvorená platforma (viditeľná) odošle sama — nepretekať sa s ňou.
    if (wins.some((c) => c.visibilityState === "visible" && c.url.startsWith(self.registration.scope) && !c.url.includes("portal="))) return;
    if (!_swFlushRun) _swFlushRun = swFlush().finally(() => { _swFlushRun = null; });
    return _swFlushRun;
  }));
});
