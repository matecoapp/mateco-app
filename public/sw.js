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
  event.waitUntil(
    fetch(self.registration.scope, { cache: "no-cache" }) // nie stará stránka z HTTP cache prehliadača (1.1.30)
      .then(async (res) => {
        const cache = await caches.open(CACHE_VERSION);
        const html = await res.clone().text();
        await cache.put(self.registration.scope, res);
        const urls = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|ico|webmanifest))"/g)]
          .map((m) => new URL(m[1], self.registration.scope).href)
          .filter((u) => u.startsWith(self.location.origin));
        await Promise.all(urls.map((u) => fetch(u).then((r) => (r.ok ? cache.put(u, r) : null)).catch(() => {})));
        // Písmo z platformy (fonts/barlow.css → *.woff2) — aby aj prvý štart bez signálu mal Barlow.
        const fontCss = urls.find((u) => u.endsWith("/fonts/barlow.css"));
        if (fontCss) {
          const css = await (await caches.match(fontCss))?.text() || "";
          const files = [...css.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => new URL(m[1].replace(/['"]/g, ""), fontCss).href);
          await Promise.all(files.map((u) => fetch(u).then((r) => (r.ok ? cache.put(u, r) : null)).catch(() => {})));
        }
      })
      .catch(() => {})
  );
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
      const old = names.filter((n) => n !== CACHE_VERSION);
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
