// Edge Function „pa-odoslat“ (step180, 17. 12. 2026): prepošle servisný protokol z public.pa_outbox do toku Power Automate.
// Dôvod: pg_net v databáze nedokáže poslať väčšie telo (~100 kB+ sa zasekne), protokol má ~150 kB (HTML + podpisy).
// Databáza (private.pa_outbox_send) sem pošle len { id, url } s hlavičkou X-Internal-Secret (rovnaké tajomstvo ako push).
// Odpoveď funkcie = stavový kód Power Automate (202/200 = odoslané), aby databáza vyhodnotila výsledok ako doteraz.
// Chyba nastavenia alebo spojenia = 502/503 → databáza skúsi znova (nič sa nestratí).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SECRET = Deno.env.get("INTERNAL_SECRET");

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Len POST", { status: 405 });
  if (!SECRET || req.headers.get("x-internal-secret") !== SECRET) {
    return new Response("pa-odoslat: chýba alebo nesedí INTERNAL_SECRET", { status: 503 });
  }
  let b: { id?: unknown; url?: unknown } = {};
  try { b = await req.json(); } catch { return new Response("Telo musí byť JSON", { status: 400 }); }
  const { id, url } = b;
  if (typeof id !== "string" || typeof url !== "string" || !/^https?:\/\//.test(url)) {
    return new Response("Chýba id alebo adresa toku", { status: 400 });
  }
  const { data, error } = await db.from("pa_outbox").select("payload").eq("id", id).maybeSingle();
  if (error) return new Response("pa-odoslat: databáza neodpovedá — " + error.message, { status: 503 });
  if (!data) return new Response("Protokol vo fronte nie je", { status: 404 });
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data.payload),
      signal: AbortSignal.timeout(100_000),
    });
    const text = (await r.text()).slice(0, 300);
    const noBody = [204, 205, 304].includes(r.status); // tieto kódy nesmú mať telo
    return new Response(noBody ? null : (text || r.statusText || String(r.status)), { status: r.status });
  } catch (e) {
    return new Response("Power Automate neodpovedal: " + (e instanceof Error ? e.message : String(e)), { status: 502 });
  }
});
