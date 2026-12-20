// send-push — Edge Function pre skutočné push notifikácie (mateco platforma)
// ============================================================================
// Volá ju automaticky spúšťač v databáze (step28-push-subscriptions.sql) po
// každom novom zázname v tabuľke "notifications".
//
// HISTÓRIA (prečo je šifrovanie napísané ručne, nie cez knižnicu):
// Najprv skúšaná knižnica "web-push" (Node) má zdokumentovanú chybu práve na
// Deno (zlyháva na šifrovaní). Druhá skúšaná "@block65/webcrypto-web-push"
// (Web Crypto natívne, aj cez esm.sh aj cez npm: špecifikátor) po nasadení
// v appke stále produkovala obsah, čo si prehliadač nevedel rozšifrovať —
// napriek tomu, že dokumentácia aj hlavičky vyzerali správne. Namiesto
// ďalšieho hádania je táto verzia napísaná priamo podľa RFC 8291/8292, len
// pomocou Deno vstavaného Web Crypto API (žiadna závislosť tretej strany na
// samotné šifrovanie) — a pred nasadením OVERENÁ bit po bite proti
// oficiálnemu testovaciemu vzoru priamo z RFC 8291 Appendix A (všetkých 8
// medzikrokov aj finálny zašifrovaný text sedeli presne).
//
// NASADENIE:
//   supabase functions deploy send-push
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... INTERNAL_SECRET=...

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY");
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY");
const INTERNAL_SECRET = Deno.env.get("INTERNAL_SECRET");

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
// Fakturanti majú práva "materskej" roly - dostanú aj jej upozornenia (ako App.jsx).
const ROLE_PERM_ALIAS = { fakturant_servis: "dispecer_servisu", fakturant_pozicovna: "obchodnik" };

/* ---------- base64url pomôcky ---------- */
function b64uToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64u(bytes) {
  let bin = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function concatBytes(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}
function rawEcPointToJwk(rawPoint, dBytes) {
  const x = rawPoint.slice(1, 33);
  const y = rawPoint.slice(33, 65);
  const jwk = { kty: "EC", crv: "P-256", x: bytesToB64u(x), y: bytesToB64u(y), ext: true };
  if (dBytes) jwk.d = bytesToB64u(dBytes);
  return jwk;
}
async function hmacSha256(keyBytes, msgBytes) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, msgBytes);
  return new Uint8Array(sig);
}

/* ---------- RFC 8291 — obsah správy (aes128gcm) ---------- */
async function encryptPushPayload(plaintextBytes, subP256dhB64u, subAuthB64u) {
  const ua_public = b64uToBytes(subP256dhB64u); // 65 bajtov, verejný kľúč zariadenia
  const auth_secret = b64uToBytes(subAuthB64u); // 16 bajtov

  // Nový, jednorazový (efemérny) kľúčový pár servera pre TÚTO jednu správu.
  const asKeyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const as_public = new Uint8Array(await crypto.subtle.exportKey("raw", asKeyPair.publicKey));

  const uaPublicKey = await crypto.subtle.importKey("jwk", rawEcPointToJwk(ua_public), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh_secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaPublicKey }, asKeyPair.privateKey, 256));

  const PRK_key = await hmacSha256(auth_secret, ecdh_secret);
  const key_info = concatBytes(new TextEncoder().encode("WebPush: info"), new Uint8Array([0x00]), ua_public, as_public);
  const IKM = (await hmacSha256(PRK_key, concatBytes(key_info, new Uint8Array([0x01])))).slice(0, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const PRK = await hmacSha256(salt, IKM);

  const cek_info = concatBytes(new TextEncoder().encode("Content-Encoding: aes128gcm"), new Uint8Array([0x00]));
  const CEK = (await hmacSha256(PRK, concatBytes(cek_info, new Uint8Array([0x01])))).slice(0, 16);

  const nonce_info = concatBytes(new TextEncoder().encode("Content-Encoding: nonce"), new Uint8Array([0x00]));
  const NONCE = (await hmacSha256(PRK, concatBytes(nonce_info, new Uint8Array([0x01])))).slice(0, 12);

  // Hlavička (86 bajtov): salt(16) + veľkosť záznamu(4, big-endian) + dĺžka keyid(1) + as_public(65)
  const rsBuf = new Uint8Array(4);
  new DataView(rsBuf.buffer).setUint32(0, 4096, false);
  const header = concatBytes(salt, rsBuf, new Uint8Array([65]), as_public);

  // Obsah + oddeľovač vypchávky (0x02), bez ďalšej umelej vypchávky navyše.
  const padded = concatBytes(plaintextBytes, new Uint8Array([0x02]));
  const aesKey = await crypto.subtle.importKey("raw", CEK, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: NONCE, tagLength: 128 }, aesKey, padded));

  return concatBytes(header, ciphertext);
}

/* ---------- RFC 8292 — VAPID hlavička Authorization ---------- */
async function buildVapidAuthHeader(endpointUrl) {
  const aud = new URL(endpointUrl).origin;
  const header = { typ: "JWT", alg: "ES256" };
  const payload = { aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:podpora@mateco.sk" };
  const b64uJson = (obj) => bytesToB64u(new TextEncoder().encode(JSON.stringify(obj)));
  const unsigned = `${b64uJson(header)}.${b64uJson(payload)}`;

  const vapidPublicRaw = b64uToBytes(VAPID_PUBLIC_KEY);
  const vapidPrivateD = b64uToBytes(VAPID_PRIVATE_KEY);
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    rawEcPointToJwk(vapidPublicRaw, vapidPrivateD),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(unsigned)));
  const jwt = `${unsigned}.${bytesToB64u(sig)}`;
  return `vapid t=${jwt}, k=${VAPID_PUBLIC_KEY}`;
}

async function sendPush(subscription, dataObj) {
  const body = await encryptPushPayload(new TextEncoder().encode(JSON.stringify(dataObj)), subscription.p256dh, subscription.auth);
  const authHeader = await buildVapidAuthHeader(subscription.endpoint);
  return fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      TTL: "86400",
      Authorization: authHeader,
    },
    body,
  });
}

Deno.serve(async (req) => {
  const secret = req.headers.get("X-Internal-Secret");
  if (secret !== INTERNAL_SECRET) {
    return new Response(JSON.stringify({ error: "Neautorizované" }), { status: 401 });
  }

  try {
    const { notification_id } = await req.json();
    if (!notification_id) {
      return new Response(JSON.stringify({ error: "Chýba notification_id" }), { status: 400 });
    }

    const { data: notifRow, error: notifErr } = await supabase.from("notifications").select("*").eq("id", notification_id).maybeSingle();
    if (notifErr || !notifRow) {
      return new Response(JSON.stringify({ error: "Notifikácia sa nenašla" }), { status: 404 });
    }
    // DÔLEŽITÉ: appka neukladá title/message/roles/... ako samostatné stĺpce —
    // všetky sú vnútri jedného jsonb stĺpca "data" (rovnako ako väčšina
    // ostatných tabuliek appky). "notif.id" nižšie preto zámerne berie ID z
    // vonkajšieho riadku (notifRow.id), nie z toho, čo je vnútri "data".
    const notif = { ...notifRow.data, id: notifRow.id };

    // Adresáti ako zvonček v platforme (myNotifications v App.jsx): roly (aj fakturanti
    // materskej roly) + osoba podľa účtu (userId), bez neho podľa mena + admini; autor nie.
    const roles = Array.isArray(notif.roles) ? [...notif.roles] : [];
    Object.entries(ROLE_PERM_ALIAS).forEach(([r, parent]) => { if (roles.includes(parent) && !roles.includes(r)) roles.push(r); });
    // Aktívny = nie výslovne deaktivovaný (ako zvonček a DB is_active_employee).
    const activeProfiles = () => supabase.from("profiles").select("id, name, role, active, notificationPrefs").or("active.is.null,active.eq.true");
    const queries = [activeProfiles().eq("role", "admin")];
    if (roles.length > 0) queries.push(activeProfiles().in("role", roles));
    if (notif.userId) queries.push(activeProfiles().eq("id", notif.userId));
    // Podľa mena len staré upozornenia bez userId — meno si človek volí sám (menovec by dostal cudzí push).
    else if (notif.userName) queries.push(activeProfiles().eq("name", notif.userName));
    const targets = [];
    for (const { data } of await Promise.all(queries)) {
      for (const p of data || []) {
        if (p.role === "nezaradeny" || p.id === notif.createdById || targets.some((t) => t.id === p.id)) continue;
        targets.push(p);
      }
    }

    const eligible = targets.filter((p) => !notif.kind || p.notificationPrefs?.[notif.kind] !== false);
    if (eligible.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: "Nikto s aktívnym nastavením pre túto kategóriu" }), { status: 200 });
    }

    const { data: subs } = await supabase.from("push_subscriptions").select("*").in("user_id", eligible.map((p) => p.id));
    if (!subs || subs.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: "Nikto z nich nemá zapnuté upozornenia" }), { status: 200 });
    }

    const dataObj = { title: notif.title, body: notif.message, link: notif.link || null, notificationId: notif.id };

    let sent = 0;
    const expiredIds = [];
    await Promise.all(
      subs.map(async (sub) => {
        try {
          const res = await sendPush(sub, dataObj);
          if (res.ok) {
            sent += 1;
          } else if (res.status === 404 || res.status === 410) {
            expiredIds.push(sub.id);
          } else {
            console.error("Odoslanie push zlyhalo", sub.id, res.status, await res.text());
          }
        } catch (e) {
          console.error("Odoslanie push zlyhalo (výnimka)", sub.id, e?.message || e);
        }
      })
    );
    if (expiredIds.length > 0) {
      await supabase.from("push_subscriptions").delete().in("id", expiredIds);
    }

    return new Response(JSON.stringify({ sent, expired_removed: expiredIds.length }), { status: 200 });
  } catch (e) {
    console.error("send-push zlyhalo", e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 });
  }
});