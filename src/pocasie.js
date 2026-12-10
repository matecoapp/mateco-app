// Počasie na Dnes podľa depa (1.1.26, Rado 9. 12. 2026). Zdroj: MET Norway Locationforecast 2.0
// (bezplatné, bez kľúča, licencia CC BY 4.0 — povinný odkaz „Počasie: MET Norway“). Posielajú sa len súradnice depa.
export const WIND_WARN_KMH = 36; // nárazy ≥ 36 km/h (10 m/s); EN 280 počíta s 12,5 m/s vo výške — vietor s výškou silnie
export const DEPO_COORDS = {
  Bratislava: [48.1486, 17.1077],
  Nitra: [48.3069, 18.0864],
  Zvolen: [48.5762, 19.1371],
  Žilina: [49.2231, 18.7394],
  Prešov: [48.9984, 21.2339],
};
const SYMBOLS = [
  ["thunder", "búrka"], ["heavysleet", "dážď so snehom"], ["lightsleet", "dážď so snehom"], ["sleet", "dážď so snehom"],
  ["heavysnow", "silné sneženie"], ["lightsnow", "slabé sneženie"], ["snow", "sneženie"],
  ["heavyrain", "silný dážď"], ["lightrain", "slabý dážď"], ["rain", "dážď"],
  ["fog", "hmla"], ["cloudy", "zamračené"], ["partlycloudy", "polojasno"], ["fair", "prevažne jasno"], ["clearsky", "jasno"],
];
export function symbolText(code) {
  const c = String(code || "").replace(/_(day|night|polartwilight)$/, "");
  if (c === "partlycloudy") return "polojasno";
  if (c === "cloudy") return "zamračené";
  const hit = SYMBOLS.find(([k]) => c.includes(k));
  return hit ? hit[1] : "";
}
const kmh = (ms) => Math.round((Number(ms) || 0) * 3.6);
// Miestny dátum a hodina v Bratislave (predpoveď je v UTC).
function localParts(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
// json = odpoveď /locationforecast/2.0/complete; now = ISO čas. Vracia null, keď predpoveď nič nemá.
export function parseMetForecast(json, now = new Date().toISOString()) {
  const ts = (json?.properties?.timeseries || []).filter((t) => t?.time && t.data?.instant?.details);
  if (!ts.length) return null;
  const nowMs = Date.parse(now);
  const cur = ts.find((t) => Date.parse(t.time) + 3600e3 > nowMs) || ts[0];
  const d = cur.data.instant.details;
  const sym = cur.data.next_1_hours?.summary?.symbol_code || cur.data.next_6_hours?.summary?.symbol_code;
  const today = localParts(now).day;
  const tomorrow = localParts(new Date(nowMs + 86400e3).toISOString()).day;
  // Zajtra: max. teplota a počasie okolo poludnia.
  const tmr = ts.filter((t) => localParts(t.time).day === tomorrow);
  const noon = tmr.find((t) => localParts(t.time).hour >= 12) || tmr[0];
  const tomorrowInfo = tmr.length ? {
    max: Math.round(Math.max(...tmr.map((t) => t.data.instant.details.air_temperature ?? -99))),
    text: symbolText(noon?.data?.next_6_hours?.summary?.symbol_code || noon?.data?.next_1_hours?.summary?.symbol_code),
  } : null;
  // Varovanie: nárazy ≥ hranica v pracovnom čase 6–20 h, dnes (od teraz) alebo zajtra.
  const warnFor = (day) => {
    const hrs = ts.filter((t) => { const p = localParts(t.time); return p.day === day && p.hour >= 6 && p.hour <= 20 && Date.parse(t.time) + 3600e3 > nowMs; })
      .map((t) => ({ hour: localParts(t.time).hour, gust: kmh(t.data.instant.details.wind_speed_of_gust ?? t.data.instant.details.wind_speed) }))
      .filter((h) => h.gust >= WIND_WARN_KMH);
    if (!hrs.length) return null;
    return { day: day === today ? "dnes" : "zajtra", from: hrs[0].hour, to: hrs[hrs.length - 1].hour + 1, gust: Math.max(...hrs.map((h) => h.gust)) };
  };
  return {
    temp: Math.round(d.air_temperature),
    text: symbolText(sym),
    wind: kmh(d.wind_speed),
    gust: d.wind_speed_of_gust != null ? kmh(d.wind_speed_of_gust) : null,
    tomorrow: tomorrowInfo,
    warning: warnFor(today) || warnFor(tomorrow),
  };
}
// Do pamäte prehliadača len to, čo parseMetForecast číta: od poslednej hodiny do konca zajtrajška (najviac 48 h), bez ostatných polí (1.1.27).
export function slimMetForecast(json, now = new Date().toISOString()) {
  const nowMs = Date.parse(now);
  const sym = (n) => (n?.summary?.symbol_code ? { summary: { symbol_code: n.summary.symbol_code } } : undefined);
  const timeseries = (json?.properties?.timeseries || []).filter((t) => t?.time && t.data?.instant?.details && Date.parse(t.time) + 3600e3 > nowMs && Date.parse(t.time) < nowMs + 48 * 3600e3)
    .map((t) => { const d = t.data.instant.details; return { time: t.time, data: { instant: { details: { air_temperature: d.air_temperature, wind_speed: d.wind_speed, wind_speed_of_gust: d.wind_speed_of_gust } }, next_1_hours: sym(t.data.next_1_hours), next_6_hours: sym(t.data.next_6_hours) } }; });
  return { properties: { timeseries } };
}
