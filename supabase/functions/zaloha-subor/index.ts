// Edge Function „zaloha-subor“ (1.1.31): jeden súbor zo súkromného úložiska (fotka, podpis, doklad), zašifrovaný verejným kľúčom zálohy.
// Volá ju mesačný tok Power Automate pre každú položku z rpc/backup_photos_list.
// POST { "token": "…", "bucket": "inspections", "path": "…" }  (hlavičky apikey + Authorization: Bearer <anon kľúč>)
// → 200 application/octet-stream (binárny PGP, rozšifruje sa ako .gpg) · 403 zlý token · 404 súbor nie je.
// Token a existenciu súboru overí databáza (public.backup_file_key); súbor sa stiahne kľúčom služby (SUPABASE_SERVICE_ROLE_KEY má funkcia sama).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
// Prehliadačová verzia OpenPGP (čistý JS) — npm verzia v Supabase Edge Runtime padá pri RSA šifrovaní (node crypto.publicEncrypt: „invalid utf-8 sequence“), 17. 12. 2026.
import * as openpgp from "https://cdn.jsdelivr.net/npm/openpgp@5.11.2/dist/openpgp.min.mjs";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Len POST", { status: 405 });
  let b: { token?: unknown; bucket?: unknown; path?: unknown } = {};
  try { b = await req.json(); } catch { return new Response("Telo musí byť JSON", { status: 400 }); }
  const { token, bucket, path } = b;
  if (typeof token !== "string" || typeof bucket !== "string" || typeof path !== "string") return new Response("Chýba token, bucket alebo path", { status: 400 });
  const { data: key, error } = await db.rpc("backup_file_key", { p_token: token, p_bucket: bucket, p_path: path });
  if (error || typeof key !== "string") return new Response(error?.message || "Zamietnuté", { status: ["P0002", "PT404"].includes(error?.code) ? 404 : 403 });
  const { data: file, error: e2 } = await db.storage.from(bucket).download(path);
  if (e2 || !file) return new Response("Súbor sa nepodarilo stiahnuť", { status: 502 });
  const enc = await openpgp.encrypt({
    message: await openpgp.createMessage({ binary: new Uint8Array(await file.arrayBuffer()) }),
    encryptionKeys: await openpgp.readKey({ armoredKey: key }),
    format: "binary",
  });
  return new Response(enc as Uint8Array, { headers: { "content-type": "application/octet-stream" } });
});
