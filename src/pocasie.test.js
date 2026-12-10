import { describe, it, expect } from "vitest";
import { parseMetForecast, slimMetForecast, symbolText, WIND_WARN_KMH } from "./pocasie.js";

const row = (time, temp, wind, gust, sym = "cloudy") => ({ time, data: { instant: { details: { air_temperature: temp, wind_speed: wind, wind_speed_of_gust: gust } }, next_1_hours: { summary: { symbol_code: sym } }, next_6_hours: { summary: { symbol_code: sym } } } });
// 9. 12. 2026, Bratislava = UTC+1
const series = [
  row("2026-12-09T09:00:00Z", 2.6, 6.9, 9, "cloudy"),        // 10:00 miestne
  row("2026-12-09T12:00:00Z", 3.4, 7, 14.5, "lightrain"),    // 13:00 — nárazy 52 km/h
  row("2026-12-09T15:00:00Z", 3, 6, 11, "rain"),             // 16:00 — 40 km/h
  row("2026-12-09T22:00:00Z", 1, 12, 20, "snow"),            // 23:00 — mimo pracovného času
  row("2026-12-10T11:00:00Z", 1.2, 3, 5, "snow_day"),        // zajtra 12:00
];

describe("počasie (MET Norway)", () => {
  it("aktuálne údaje v °C a km/h", () => {
    const w = parseMetForecast({ properties: { timeseries: series } }, "2026-12-09T09:20:00Z");
    expect(w.temp).toBe(3);
    expect(w.text).toBe("zamračené");
    expect(w.wind).toBe(25);
    expect(w.gust).toBe(32);
    expect(w.tomorrow).toEqual({ max: 1, text: "sneženie" });
  });
  it("varovanie len v pracovnom čase a od hranice 36 km/h", () => {
    const w = parseMetForecast({ properties: { timeseries: series } }, "2026-12-09T09:20:00Z");
    expect(WIND_WARN_KMH).toBe(36);
    expect(w.warning).toEqual({ day: "dnes", from: 13, to: 17, gust: 52 });
  });
  it("bez silného vetra nie je varovanie; prázdna predpoveď = null", () => {
    const calm = series.map((t) => ({ ...t, data: { ...t.data, instant: { details: { ...t.data.instant.details, wind_speed_of_gust: 5 } } } }));
    expect(parseMetForecast({ properties: { timeseries: calm } }, "2026-12-09T09:20:00Z").warning).toBe(null);
    expect(parseMetForecast({}, "2026-12-09T09:20:00Z")).toBe(null);
  });
  it("slovenské názvy počasia", () => {
    expect(symbolText("partlycloudy_night")).toBe("polojasno");
    expect(symbolText("heavyrainandthunder")).toBe("búrka");
    expect(symbolText("lightsnowshowers_day")).toBe("slabé sneženie");
    expect(symbolText("fair_day")).toBe("prevažne jasno");
  });
  it("do pamäte len potrebná časť predpovede, výsledok rovnaký", () => {
    const now = "2026-12-09T09:20:00Z";
    const full = { type: "Feature", geometry: {}, properties: { meta: { units: {} }, timeseries: [row("2026-12-09T07:00:00Z", 0, 1, 1), ...series.map((t) => ({ ...t, data: { ...t.data, instant: { details: { ...t.data.instant.details, cloud_area_fraction: 90 } } } })), row("2026-12-12T09:00:00Z", 9, 1, 1)] } };
    const slim = slimMetForecast(full, now);
    expect(slim.properties.timeseries.map((t) => t.time)).toEqual(series.map((t) => t.time));
    expect(slim.properties.timeseries[0].data.instant.details.cloud_area_fraction).toBe(undefined);
    expect(parseMetForecast(slim, now)).toEqual(parseMetForecast(full, now));
  });
});
