// Automatické testy výpočtovej logiky platformy (npm test). Na GitHube bežia pred
// každým nasadením — keď niečo zlyhá, nová verzia sa nenasadí.
import { describe, it, expect } from "vitest";
import { _test, _testK59, _testK60a, _testK61a, _testSofer, _testK132 } from "./App.jsx";

const { isRealISODate, rangesOverlap, jobFrom, jobTo, addDaysISO, parseImportDate, daysBetween, effectiveStatus, mergeOnFresh, mergeNotify, _verNum, passwordProblem, authErrorSk, fmtDate, driverDayLoad, dayLoadText, dayLoadMemo } = _test;

describe("dátumy", () => {
  it("rozpozná neexistujúci dátum", () => {
    expect(isRealISODate("2026-09-30")).toBe(true);
    expect(isRealISODate("2026-09-31")).toBe(false);
    expect(isRealISODate("2026-10-32")).toBe(false);
    expect(isRealISODate("2026-13-01")).toBe(false);
    expect(isRealISODate("2028-02-29")).toBe(true);
    expect(isRealISODate("2027-02-29")).toBe(false);
    expect(isRealISODate("")).toBe(false);
    expect(isRealISODate(null)).toBe(false);
    expect(isRealISODate("31.9.2026")).toBe(false);
  });
  it("pripočíta dni aj cez koniec mesiaca a roka", () => {
    expect(addDaysISO("2026-10-18", 14)).toBe("2026-11-01");
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysISO("2026-10-25", 1)).toBe("2026-10-26"); // zmena času
  });
  it("počet dní medzi dátumami", () => {
    expect(daysBetween("2026-10-18", "2026-10-25")).toBe(7);
    expect(daysBetween("2026-10-25", "2026-10-18")).toBe(-7);
  });
});

describe("import CSV — dátumy", () => {
  it("bežné zápisy", () => {
    expect(parseImportDate("1. 3. 2027")).toBe("2027-03-01");
    expect(parseImportDate("01.03.2027")).toBe("2027-03-01");
    expect(parseImportDate("2027-03-01")).toBe("2027-03-01");
    expect(parseImportDate("03/04/2027")).toBe("2027-04-03");
    expect(parseImportDate("07-04-2027")).toBe("2027-04-07");
  });
  it("neexistujúci alebo prázdny dátum je prázdny", () => {
    expect(parseImportDate("31.09.2027")).toBe("");
    expect(parseImportDate("2027-02-30")).toBe("");
    expect(parseImportDate("")).toBe("");
    expect(parseImportDate(undefined)).toBe("");
  });
  it("čas za dátumom sa ignoruje, neznámy text nie je dátum", () => {
    expect(parseImportDate("3.11.2026 8:00")).toBe("2026-11-03");
    expect(parseImportDate("2026-11-03T08:00")).toBe("2026-11-03");
    expect(parseImportDate("2026-11-03T08:00:00Z")).toBe("2026-11-03");
    expect(parseImportDate("zajtra")).toBe("");
    expect(parseImportDate("2026")).toBe("2026-01-01");
  });
  it("1.1.30: Excel sériové číslo, dvojciferný rok, UTC čas → bratislavský deň", () => {
    expect(parseImportDate("45678")).toBe("2025-01-21"); // =DATE(2025;1;21) v Exceli
    expect(parseImportDate(45658)).toBe("2025-01-01");
    expect(parseImportDate("46022,5")).toBe("2025-12-31");
    expect(parseImportDate("12345")).toBe("");
    expect(parseImportDate("1. 1. 26")).toBe("2026-01-01");
    expect(parseImportDate("31.12.26")).toBe("2026-12-31");
    expect(parseImportDate("30.2.26")).toBe("");
    expect(parseImportDate("2026-11-03T23:30:00Z")).toBe("2026-11-04");
    expect(parseImportDate("2026-07-03T22:30:00.000Z")).toBe("2026-07-04");
    expect(parseImportDate("2026-07-03T21:30:00Z")).toBe("2026-07-03");
    expect(parseImportDate("2026-11-03T23:30:00+01:00")).toBe("2026-11-03");
    // 1.1.30 P-09: medzera namiesto „T“ (export z SQL/Power BI)
    expect(parseImportDate("2026-11-03 23:30Z")).toBe("2026-11-04");
    expect(parseImportDate("2026-11-03 23:30:00+00:00")).toBe("2026-11-04");
    expect(parseImportDate("2026-11-03 8:00")).toBe("2026-11-03");
  });
  it("dvojciferný rok: 70–99 = 19xx, inak 20xx (1.1.30 P-10)", () => {
    expect(parseImportDate("31.12.99")).toBe("1999-12-31");
    expect(parseImportDate("1.5.98")).toBe("1998-05-01");
    expect(parseImportDate("1.1.70")).toBe("1970-01-01");
    expect(parseImportDate("1.1.69")).toBe("2069-01-01");
    expect(parseImportDate("1. 1. 26")).toBe("2026-01-01");
  });
});

describe("kalendár — kolízie zákaziek", () => {
  it("prekryv a nadväzujúci prenájom", () => {
    expect(rangesOverlap("2026-10-01", "2026-10-10", "2026-10-05", "2026-10-15")).toBe(true);
    expect(rangesOverlap("2026-10-01", "2026-10-10", "2026-10-11", "2026-10-15")).toBe(false);
    // koniec jednej = začiatok druhej v ten istý deň (ráno zvoz, poobede vývoz) — nie je kolízia
    expect(rangesOverlap("2026-10-01", "2026-10-10", "2026-10-10", "2026-10-15")).toBe(false);
    expect(rangesOverlap("2026-10-10", "2026-10-15", "2026-10-01", "2026-10-10")).toBe(false);
    // zákazka bez konca koliduje so všetkým neskorším
    expect(rangesOverlap("2026-10-01", null, "2027-05-01", "2027-05-02")).toBe(true);
  });
  it("rozsah zákazky ráta prednávoz aj zvoz", () => {
    const j = { startDate: "2026-10-05", departureDate: "2026-10-04", endDate: "2026-10-10", pickupDate: "2026-10-12" };
    expect(jobFrom(j)).toBe("2026-10-04");
    expect(jobTo(j)).toBe("2026-10-12");
    expect(jobTo({ startDate: "2026-10-05" })).toBe(null);
  });
  it("stav zákazky podľa dňa", () => {
    const j = { startDate: "2026-10-05", endDate: "2026-10-10", status: "active" };
    expect(effectiveStatus(j, "2026-10-04")).toBe("planned");
    expect(effectiveStatus(j, "2026-10-10")).toBe("active");
    expect(effectiveStatus(j, "2026-10-11")).toBe("overdue");
    expect(effectiveStatus({ ...j, status: "completed" }, "2026-10-11")).toBe("completed");
  });
});

describe("ukladanie — zlúčenie s čerstvým záznamom", () => {
  it("moja zmena sa zlúči, cudzia ostane", () => {
    const base = { id: "j1", a: 1, b: 1 };
    const fresh = { id: "j1", a: 1, b: 2 }; // kolega zmenil b
    const mine = { id: "j1", a: 5, b: 1 }; // ja som zmenil a
    expect(mergeOnFresh(fresh, mine, base, () => {})).toEqual({ id: "j1", a: 5, b: 2 });
  });
  it("čiastočné dodanie dielu dvoma dispečermi naraz sa sčíta (1.1.29 S-02)", () => {
    const base = { id: "d", pocetKusov: "3", dodaneKs: null };
    const a = mergeOnFresh({ ...base, dodaneKs: 1, dodaneBy: "A" }, { ...base, dodaneKs: 1, dodaneBy: "B" }, base, () => { throw new Error("konflikt"); });
    expect(a.dodaneKs).toBe(2); expect(a.dodaneAt).toBeUndefined();
    const full = mergeOnFresh({ ...base, dodaneKs: 2 }, { ...base, dodaneKs: 1, dodaneBy: "B" }, base, () => {});
    expect(full.dodaneKs).toBe(3); expect(full.dodaneAt).toBeTruthy(); expect(full.dodaneBy).toBe("B");
    const done = mergeOnFresh({ ...base, dodaneKs: 3, dodaneAt: "T1", dodaneBy: "A" }, { ...base, dodaneKs: 1, dodaneBy: "B" }, base, () => {});
    expect([done.dodaneKs, done.dodaneAt, done.dodaneBy]).toEqual([3, "T1", "A"]);
    expect(mergeOnFresh({ ...base, dodaneKs: 1 }, { ...base, dodaneKs: 1 }, { ...base, dodaneKs: 1 }, () => {}).dodaneKs).toBe(1); // bez mojej zmeny
  });
  it("decisions tiketu: platforma a dispečer naraz — oba záznamy, bez konfliktu (1.1.30 kontrola, bod 5)", () => {
    const old = { at: "2026-12-14T08:00:00Z", by: "A", action: "priradit" };
    const base = { id: "t", stav: "", decisions: [old] };
    const auto = { at: "2026-12-14T09:00:01Z", by: "platforma", action: "caka_diely" }, mine = { at: "2026-12-14T09:00:00Z", by: "D", action: "diely" };
    const out = mergeOnFresh({ ...base, stav: "caka_diely", decisions: [old, auto] }, { ...base, stav: "caka_diely", decisions: [old, mine] }, base, () => { throw new Error("konflikt"); });
    expect(out.decisions).toEqual([old, mine, auto]);
    expect(out.stav).toBe("caka_diely");
  });
  it("nový záznam a zmazaný záznam", () => {
    expect(mergeOnFresh(null, { id: "x" }, null, () => {})).toEqual({ id: "x" });
    expect(mergeOnFresh(null, { id: "x", a: 1 }, { id: "x" }, () => {})).toBe(null);
  });
  it("upozornenia k záznamu sa nezdvoja", () => {
    expect(mergeNotify([{ id: "n1" }], [{ id: "n1" }, { id: "n2" }]).map((n) => n.id)).toEqual(["n1", "n2"]);
    expect(mergeNotify(undefined, undefined)).toEqual([]);
  });
});

describe("verzie", () => {
  it("porovnanie čísel verzií", () => {
    expect(_verNum("1.0.817") > _verNum("1.0.816")).toBe(true);
    expect(_verNum("1.1.0") > _verNum("1.0.999")).toBe(true);
  });
});

describe("štatistiky", () => {
  const { statBuckets, techFond, monthEndISO, numMth } = _test;
  it("obdobie na stĺpce: dni / týždne / mesiace", () => {
    expect(statBuckets("2026-10-01", "2026-10-20")).toHaveLength(20);
    const w = statBuckets("2026-08-01", "2026-10-20");
    expect(w[0]).toMatchObject({ s: "2026-08-01", e: "2026-08-02" }); // sobota → koniec týždňa v nedeľu
    expect(w[1]).toMatchObject({ s: "2026-08-03", e: "2026-08-09" });
    expect(w[w.length - 1].e).toBe("2026-10-20");
    expect(statBuckets("2026-01-01", "2026-10-20")).toHaveLength(10);
    expect(monthEndISO("2028-02-10")).toBe("2028-02-29");
  });
  it("fond technika: víkendy, sviatky, dovolenka a neprítomnosť", () => { // 1.1.30.2: PN zrušená
    // október 2026: 22 pracovných dní (28. 10. nie je deň pracovného pokoja)
    expect(techFond("t1", "2026-10-01", "2026-10-31", [])).toEqual({ days: 22, hours: 176 });
    const a = [{ technicianId: "t1", kind: "dovolenka", date: "2026-10-05" }, { technicianId: "t1", kind: "nepritomnost", date: "2026-10-06" },
      { technicianId: "t1", kind: "dovolenka", date: "2026-10-10" }, { technicianId: "t2", kind: "dovolenka", date: "2026-10-07" }, { technicianId: "t1", kind: "pohotovost", date: "2026-10-08" }];
    expect(techFond("t1", "2026-10-01", "2026-10-31", a).hours).toBe(160); // sobota 10. 10. a cudzí/pohotovosť sa neodrátajú
    expect(techFond("t1", "2026-12-21", "2026-12-31", []).days).toBe(7); // 24. a 25. 12. sviatky (26. je sobota)
  });
  it("motohodiny z protokolu", () => {
    expect(numMth("1234,5")).toBe(1234.5);
    expect(numMth("")).toBe(null);
    expect(numMth("abc")).toBe(null);
  });
});

describe("kolo 30", () => {
  const { findMachineConflict, erpHours, erpTechKey } = _test;
  it("zákazka po termíne bez vrátenia drží stroj do dnes", () => {
    const t = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" }); // ako todayISO v platforme — CI beží v UTC
    const late = { id: "a", machineId: "m", startDate: "2020-01-01", endDate: "2020-01-10", status: "active" };
    expect(findMachineConflict([late], [], "m", null, t, t)).toMatch(/po termíne/);
    expect(findMachineConflict([late], [], "m", null, addDaysISO(t, 1), addDaysISO(t, 3))).toBeNull(); // od zajtra nadväzuje
    expect(findMachineConflict([{ ...late, status: "completed" }], [], "m", null, t, t)).toBeNull();
    expect(findMachineConflict([{ ...late, returnDone: true }], [], "m", null, t, t)).toBeNull();
  });
  it("ERP hodiny kontroly: čiarka aj bodka, technik = kto ju urobil", () => {
    expect(erpHours({ workHours: "0,5" }) + erpHours({ workHours: 1.5 })).toBe(2);
    const techs = { t1: { id: "t1", name: "Tomáš" }, t3: { id: "t3", name: "Ivan" } };
    expect(erpTechKey({ technicianId: "t1", checkerBy: "Ivan" }, techs)).toBe("t3");
    expect(erpTechKey({ technicianId: "t1", checkerBy: "Niekto iný" }, techs)).toBe("by:Niekto iný"); // k64 P4: vykonal ne-technik — nie pridelený checker
    expect(erpTechKey({ technicianId: "t1" }, techs)).toBe("t1");
  });
});

describe("rozhodnutia 23. 10.", () => {
  const { jobStillOut, machineRevDueBy, jobMthPair } = _test;
  const today = new Date().toISOString().slice(0, 10);
  it("stroj po termíne nevrátený ostáva vonku", () => {
    expect(jobStillOut({ startDate: addDaysISO(today, -20), endDate: addDaysISO(today, -3), status: "active" })).toBe(true);
    expect(jobStillOut({ startDate: addDaysISO(today, -20), endDate: addDaysISO(today, -3), status: "completed" })).toBe(false);
    expect(jobStillOut({ startDate: addDaysISO(today, -20), endDate: addDaysISO(today, 3), status: "active" })).toBe(false);
  });
  it("revízia, ktorá vyprší počas prenájmu", () => {
    const m = { revizia: addDaysISO(today, 10), trackRevisions: true };
    expect(machineRevDueBy(m, addDaysISO(today, 12))?.lbl).toBe("Revízia ZZ");
    expect(machineRevDueBy(m, addDaysISO(today, 5))).toBe(null);
  });
  it("motohodiny z kontroly checkera, protokol má prednosť", () => {
    const as = [{ kind: "kontrolaStroja", resolved: true, jobId: "j", phase: "vyvoz", mth: 100 }, { kind: "kontrolaStroja", resolved: true, jobId: "j", phase: "vratenie", mth: "110,5" }];
    expect(jobMthPair(as, "j", null)).toEqual([100, 110.5]);
    expect(jobMthPair(as, "j", { handoverMth: 90 })).toEqual([90, 110.5]);
  });
});

describe("audit 23. 10.", () => {
  it("prečítané upozornenie bez signálu sa zlúči s kolegom (bez konfliktu)", () => {
    const base = { id: "n", readBy: [] };
    const fresh = { id: "n", readBy: ["kolega"] };
    const mine = { id: "n", readBy: ["ja"] };
    let conflict = null;
    const out = mergeOnFresh(fresh, mine, base, (f) => { conflict = f; });
    expect(out.readBy.sort()).toEqual(["ja", "kolega"]);
    expect(conflict).toBe(null);
  });
});

describe("rozhodnutia 24. 10.", () => {
  it("IČO sa porovnáva bez medzier a veľkosti písmen", () => {
    expect(_test.icoKey(" 12 345 678 ")).toBe("12345678");
    expect(_test.icoKey("sk 2020")).toBe("SK2020");
    expect(_test.icoKey(null)).toBe("");
  });
  it("„Čo je nové“ — skupiny po verziách, najnovšia prvá, len položky pre rolu", () => {
    const g = _test.whatsNewFor("technik", "1.1.17");
    expect(g.length).toBeGreaterThan(0);
    expect(g.map((x) => _test._verNum(x.v))).toEqual([...g.map((x) => _test._verNum(x.v))].sort((a, b) => b - a));
    expect(g.every((x) => _test._verNum(x.v) > _test._verNum("1.1.17") && x.items.length)).toBe(true);
    // 1.1.32: 1.1.26 („Pripravené na nakládku“) vypadla z posledných 10 verzií — položka technika z 1.1.31
    expect(g.flatMap((x) => x.items).some((t) => /Kontrola stroja s nálezom a nový servisný tiket/.test(t))).toBe(true);
    // 1.1.31: staršie zápisy sú v archíve — test na položke len pre admina z aktuálnych verzií
    expect(g.flatMap((x) => x.items).some((t) => /Nový používateľ/.test(t))).toBe(false);
    expect(_test.whatsNewFor("admin", "1.1.17").flatMap((x) => x.items).some((t) => /Nový používateľ/.test(t))).toBe(true);
  });
  it("„Čo je nové“ — v platforme je posledných 10 verzií (1.1.27)", () => {
    const all = _test.whatsNewFor("admin", "0");
    expect(all.length).toBe(10);
    expect(all[0].v).toBe(_test.APP_VERSION || all[0].v);
  });
  it("„Čo je nové“ — fakturant servisu vidí aj novinky dispečera servisu (alias ako can())", () => {
    const fs = _test.whatsNewFor("fakturant_servis", "0").flatMap((x) => x.items);
    expect(_test.whatsNewFor("dispecer_servisu", "0").flatMap((x) => x.items).every((t) => fs.includes(t))).toBe(true);
  });
  it("„Čo je nové“ — fakturant požičovne nedostane položky len pre obchodníka", () => {
    const fp = _test.whatsNewFor("fakturant_pozicovna", "1.1.17").flatMap((x) => x.items);
    expect(fp.some((t) => /ERP podklady/.test(t))).toBe(true); // 1.1.31: staršie zápisy v archíve
    expect(fp.some((t) => /namiesto Moje \/ Všetky je v lište výber „Obchodník/.test(t))).toBe(false);
  });
});

describe("heslo (pravidlo Supabase)", () => {
  it("vyžaduje 10 znakov, malé aj veľké písmeno a číslicu", () => {
    expect(passwordProblem("Abcdefgh12")).toBe("");
    expect(passwordProblem("Abcdefg12")).not.toBe(""); // 9 znakov
    expect(passwordProblem("abcdefgh12")).not.toBe(""); // bez veľkého
    expect(passwordProblem("ABCDEFGH12")).not.toBe(""); // bez malého
    expect(passwordProblem("Abcdefghij")).not.toBe(""); // bez číslice
    expect(passwordProblem("Abcdefgh12 ")).toMatch(/medzerou/); // medzera na konci
    expect(passwordProblem("ábcdefghí1")).toMatch(/diakritikou/); // diakritika sa neráta
  });
  it("anglickú chybu Supabase o slabom hesle preloží", () => {
    const sk = passwordProblem("");
    expect(authErrorSk({ code: "weak_password", message: "Password should be at least 10 characters." })).toBe(sk);
    expect(authErrorSk({ message: "Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789." })).toBe(sk);
    expect(authErrorSk({ message: "Iná chyba" })).toBe("Iná chyba");
  });
});

describe("zobrazenie dátumu", () => {
  it("tvar „2. 11. 2026“ bez núl na začiatku", () => {
    expect(fmtDate("2026-11-02")).toBe("2. 11. 2026");
    expect(fmtDate("2026-10-28")).toBe("28. 10. 2026");
    expect(fmtDate("")).toBe("—");
    expect(fmtDate(20261030)).toBe("—");
  });
});

describe("čítanie CSV pri importoch", () => {
  const { decodeImportCsv, parseImportCsvText, importDepo, machineModelKey } = _test;
  const utf8 = (s) => new TextEncoder().encode(s);
  // Windows-1250 ručne (Node TextEncoder vie len UTF-8) — len znaky použité v teste.
  const cp1250 = (s) => Uint8Array.from([...s].map((ch) => ({ Ž: 0x8e, á: 0xe1, Č: 0xc8, í: 0xed, ľ: 0xbe, š: 0x9a, é: 0xe9 })[ch] ?? ch.charCodeAt(0)));
  const text = "Názov firmy;IČO\r\nŽilinská stavebná, a.s.;31456789\r\n";
  it("UTF-8 s BOM, bez BOM aj Windows-1250 dajú ten istý text", () => {
    expect(decodeImportCsv(Uint8Array.from([0xef, 0xbb, 0xbf, ...utf8(text)])).text).toBe(text);
    expect(decodeImportCsv(utf8(text)).text).toBe(text);
    expect(decodeImportCsv(cp1250(text)).text).toBe(text);
  });
  it("poškodený UTF-8 s BOM a .xlsx nenačíta (chyba, nie potichu zlý text)", () => {
    expect(decodeImportCsv(Uint8Array.from([0xef, 0xbb, 0xbf, 0x41, 0xc3, 0x3b, 0x42])).error).toMatch(/diakritiku/);
    expect(decodeImportCsv(Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0, 0])).error).toMatch(/xlsx/);
    expect(decodeImportCsv(utf8("A;B�")).error).toMatch(/diakritiku/);
  });
  it("bodkočiarka aj čiarka, čísla riadkov, prázdne riadky", () => {
    const a = parseImportCsvText("Názov firmy;IČO\r\nA s.r.o.;1\r\n\r\n;\r\nŽilinská stavebná, a.s.;2\r\n");
    expect(a.fields).toEqual(["Názov firmy", "IČO"]);
    expect(a.rows).toEqual([{ __line: 2, "Názov firmy": "A s.r.o.", "IČO": "1" }, { __line: 5, "Názov firmy": "Žilinská stavebná, a.s.", "IČO": "2" }]);
    const b = parseImportCsvText('Názov firmy,IČO\n"Žilinská stavebná, a.s.",2\n');
    expect(b.rows).toEqual([{ __line: 2, "Názov firmy": "Žilinská stavebná, a.s.", "IČO": "2" }]);
  });
  it("spätný import vlastného exportu: apostrof pred = + - @ zloží (N4)", async () => {
    const { default: Papa } = await import("papaparse");
    const csv = Papa.unparse([{ "Sériové číslo": "-123", Model: "=SUM(A1)", Depo: "@x", Pozn: "+421", Iné: "'bez" }], { delimiter: ";", escapeFormulae: true });
    expect(parseImportCsvText(csv).rows[0]).toEqual({ __line: 2, "Sériové číslo": "-123", Model: "=SUM(A1)", Depo: "@x", Pozn: "+421", Iné: "'bez" });
  });
  it("1.1.32 X-1: apostrof aj pri viacriadkovej bunke a po medzerách; spätný import ho zloží", async () => {
    const { default: Papa } = await import("papaparse");
    const { CSV_FORMULA } = _testK132;
    const v = { a: '=HYPERLINK("http://zle","klik")\nďalší riadok', b: "  =1+1", c: "\t@x", d: "+421\n900", e: "text\n=nie", f: "-5", g: "ok" };
    const csv = Papa.unparse([v], { delimiter: ";", escapeFormulae: CSV_FORMULA });
    const row = Papa.parse(csv, { header: true, delimiter: ";" }).data[0];
    expect(row.a.startsWith("'=")).toBe(true);
    expect(row.b).toBe("'  =1+1");
    expect(row.c).toBe("'\t@x");
    expect(row.d).toBe("'+421\n900");
    expect(row.e).toBe("text\n=nie");
    expect(row.f).toBe("'-5");
    expect(row.g).toBe("ok");
    expect(parseImportCsvText(csv).rows[0]).toEqual({ __line: 2, ...v });
  });
  it("návod nad hlavičkou preskočí, čísla riadkov ostanú podľa súboru", () => {
    const r = parseImportCsvText("Import zákazníkov;;\r\nSúbor musí byť CSV;;\r\nNázov firmy;Číslo odberateľa;IČO\r\nA s.r.o.;100;1\r\n");
    expect(r.fields).toEqual(["Názov firmy", "Číslo odberateľa", "IČO"]);
    expect(r.rows).toEqual([{ __line: 4, "Názov firmy": "A s.r.o.", "Číslo odberateľa": "100", "IČO": "1" }]);
    expect(parseImportCsvText("")).toEqual({ fields: [], rows: [] });
  });
  it("oddeľovač podľa hlavičky, nie podľa riadku návodu s čiarkami; UTF-16 odmietne", () => {
    const r = parseImportCsvText("Návod: vyplňte, prosím, stĺpce\nNázov firmy;Číslo odberateľa;IČO\nA, a.s.;1;87654321\n");
    expect(r.fields).toEqual(["Názov firmy", "Číslo odberateľa", "IČO"]);
    expect(r.rows).toEqual([{ __line: 3, "Názov firmy": "A, a.s.", "Číslo odberateľa": "1", "IČO": "87654321" }]);
    expect(decodeImportCsv(Uint8Array.from([0xff, 0xfe, 0x41, 0, 0x3b, 0])).error).toMatch(/UTF-16/);
    expect(decodeImportCsv(Uint8Array.from([0x41, 0, 0x3b, 0, 0x42, 0])).error).toMatch(/UTF-16/);
  });
  it("depo: názov bez ohľadu na písmená/diakritiku a skratky; neznáme prázdne", () => {
    expect(importDepo("zvolen")).toBe("Zvolen");
    expect(importDepo(" ZV ")).toBe("Zvolen");
    expect(importDepo("ba")).toBe("Bratislava");
    expect(importDepo("NR")).toBe("Nitra");
    expect(importDepo("ZA")).toBe("Žilina");
    expect(importDepo("Zilina")).toBe("Žilina");
    expect(importDepo("PO")).toBe("Prešov");
    expect(importDepo("EXT")).toBe("Externé");
    expect(importDepo("Zvolenn")).toBe("");
    expect(importDepo("")).toBe("");
  });
  it("model: rovnaký kľúč ako poistka v DB", () => {
    expect(machineModelKey("Nožnicová 10m")).toBe(machineModelKey("nožnicová 10 m"));
    expect(machineModelKey("GS-1932")).toBe(machineModelKey("gs 19.32"));
    expect(machineModelKey("Z45/25_J")).toBe(machineModelKey("z4525j"));
    expect(machineModelKey("Kĺbová 16 m")).not.toBe(machineModelKey("Kĺbová 18 m"));
  });
});

describe("kontrola checkera k59", () => {
  const { suggestCheckClass, shotPhotoMap, checkerTicketText, CHECKER_ITEMS, isNewChecklist, checkItemDone, sortShotItems, checkerProblemText } = _testK59;
  const cl = (patch = {}) => CHECKER_ITEMS.map((x) => ({ key: x.key, checkerStatus: "ok", ...(patch[x.key] || {}) }));
  it("54 bodov ako v DB (8, 7, 8, 7, 7, 9, 8)", () => {
    expect(CHECKER_ITEMS.length).toBe(54);
    expect(CHECKER_ITEMS.at(-1).key).toBe("7h");
  });
  it("návrh klasifikácie: nič → A, drobná alebo umytie → B, závažná → C", () => {
    expect(suggestCheckClass(cl(), { level: "bezne", keys: "ok", docs: "ok" })).toBe("A");
    expect(suggestCheckClass(cl({ "2a": { checkerStatus: "problem", severity: "drobna" } }), {})).toBe("B");
    expect(suggestCheckClass(cl(), { level: "umytie" })).toBe("B");
    expect(suggestCheckClass(cl(), { keys: "chyba" })).toBe("B");
    expect(suggestCheckClass(cl({ "2a": { checkerStatus: "problem", severity: "drobna" }, "5c": { checkerStatus: "problem", severity: "zavazna" } }), {})).toBe("C");
    expect(suggestCheckClass(cl({ "3c": { checkerStatus: "na" } }), {})).toBe("A");
  });
  it("bod: Problém len so závažnosťou a poznámkou", () => {
    expect(checkItemDone({ checkerStatus: "na" })).toBe(true);
    expect(checkItemDone({ checkerStatus: "problem", severity: "drobna", checkerNote: " " })).toBe(false);
    expect(checkItemDone({ checkerStatus: "problem", checkerNote: "x" })).toBe(false);
    expect(checkItemDone({ checkerStatus: "problem", severity: "zavazna", checkerNote: "x" })).toBe(true);
  });
  it("zábery: paralelné pole kľúčov, fotky navyše a staré bez kľúčov", () => {
    const keys = ["lava", "prava", "predna", "zadna", "kos", "mth", "nosna", "valce", "zdvih"];
    const urls = keys.map((k) => k + ".jpg");
    const n = (p, s) => Object.keys(shotPhotoMap(p, s).map).length;
    expect(n(urls, keys)).toBe(9);
    expect(n(urls, [...keys.slice(0, 8), "lava"])).toBe(8);
    expect(n(urls, undefined)).toBe(0);
    const m = shotPhotoMap(["x.jpg", ...urls], [null, ...keys]);
    expect(m.map.predna).toBe("predna.jpg");
    expect(m.extra).toEqual(["x.jpg"]);
    expect(shotPhotoMap(["a", "b"], undefined).extra).toEqual(["a", "b"]);
  });
  it("tiket z kontroly: klasifikácia a body s problémom", () => {
    const t = checkerTicketText({ phase: "vratenie", classification: "D", classificationNote: "Odstaviť", checklist: cl({ "1b": { checkerStatus: "problem", severity: "zavazna", checkerNote: "Prasklina" } }) });
    expect(t).toMatch(/^Kontrola po vrátení: D — Odstavené z prevádzky \(Odstaviť\)\. 1b Vizuálny stav pred umytím — Rám.*\(Závažná\): Prasklina$/);
    expect(isNewChecklist([{ checkerStatus: "ok" }])).toBe(false);
  });
  it("uloženie: zábery v poradí MACHINE_SHOTS, fotky navyše na koniec (poradie medzi sebou ostáva)", () => {
    const r = sortShotItems([{ url: "p", shot: null }, { url: "z", shot: "zdvih" }, { url: "l", shot: "lava" }, { url: "q", shot: null }, { url: "pr", shot: "prava" }]);
    expect(r.map((x) => x.url)).toEqual(["l", "pr", "z", "p", "q"]);
  });
  it("šofér: pri C/D varovanie s klasifikáciou aj bez bodu s problémom", () => {
    const job = { id: "j", machineId: "m" };
    const insp = (classification, checklist = cl()) => [{ jobId: "j", kind: "kontrolaStroja", classification, classificationNote: "Nevydávať", damageId: "d1", checklist }];
    expect(checkerProblemText(job, insp("A"), [])).toBe(null);
    expect(checkerProblemText(job, insp("D"), [{ id: "d1", machineId: "m", type: "poskodenie" }])).toMatch(/^Checker našiel problém: klasifikácia D — Odstavené z prevádzky \(Nevydávať\) — pred odovzdaním/);
    expect(checkerProblemText(job, insp("C", cl({ "1a": { checkerStatus: "problem", severity: "zavazna", checkerNote: "Prasklina" } })), [])).toMatch(/^Checker našiel problém: Prasklina; klasifikácia C/);
  });
  it("šofér: pri B len informácia bez volania dispečerovi; otvorené poškodenie ostáva varovaním (k60 D3)", () => {
    const job = { id: "j", machineId: "m" };
    const insp = (classification, checklist = cl()) => [{ jobId: "j", kind: "kontrolaStroja", classification, checklist }];
    const b = checkerProblemText(job, insp("B", cl({ "1a": { checkerStatus: "problem", severity: "drobna", checkerNote: "Škrabanec" } })), []);
    expect(b).toBe("Kontrola checkera — drobné nedostatky: Škrabanec; klasifikácia B — Čistenie / drobné opravy");
    expect(checkerProblemText(job, insp("B"), [])).toMatch(/^Kontrola checkera — drobné nedostatky: klasifikácia B/);
    expect(checkerProblemText(job, insp("B"), [{ id: "x", machineId: "m", type: "poskodenie", popis: "Únik oleja" }])).toBe("Stroj má otvorené poškodenie: Únik oleja — pred odovzdaním zavolajte dispečerovi");
  });
});

describe("kontrola checkera k60 (a)", () => {
  const { fuelFields, fuelText, cleanDone, checkerTicketText, sortShotItems, shotPhotoMap } = _testK60a;
  it("pohon: litre, batéria, hybrid, staré % (1.0.867)", () => {
    expect(fuelText({ fuelType: "palivo", fuelL: 45 })).toBe("Palivo: 45 L");
    expect(fuelText({ fuelType: "bateria", batteryPct: 80 })).toBe("Batéria: 80 %");
    expect(fuelFields({ fuelType: "hybrid", fuelL: 12.5, batteryPct: 0 })).toEqual([["Palivo", "12,5 L"], ["Batéria", "0 %"]]);
    expect(fuelText({ fuel: 60 })).toBe("Palivo / batéria: 60 %");
  });
  it("dotankovaná nafta pri vrátení (1.0.879)", () => {
    expect(fuelFields({})).toEqual([]);
    expect(fuelText({ refuelL: 0 })).toBe("Dotankovaná nafta: 0 L");
    expect(fuelText({ fuelType: "palivo", fuelL: 45, refuelL: 12.5 })).toBe("Palivo: 45 L · Dotankovaná nafta: 12,5 L");
  });
  it("druh znečistenia len pri umytí a nadmernom", () => {
    const base = { keys: "ok", docs: "ok" };
    expect(cleanDone({ ...base, level: "cisty" })).toBe(true);
    expect(cleanDone({ ...base, level: "bezne" })).toBe(true);
    expect(cleanDone({ ...base, level: "umytie" })).toBe(false);
    expect(cleanDone({ ...base, level: "nadmerne", kinds: ["olej"] })).toBe(true);
  });
  it("fotka poškodenia naviazaná na bod: v tikete „foto“, v poli fotiek navyše na koniec", () => {
    const a = { phase: "vyvoz", classification: "C", checklist: [{ key: "1b", checkerStatus: "problem", severity: "zavazna", checkerNote: "prasklina" }], checkerPhotoShots: ["lava", "1b"] };
    expect(checkerTicketText(a)).toContain("(Závažná, foto): prasklina");
    expect(sortShotItems([{ url: "d", shot: "1b" }, { url: "l", shot: "lava" }]).map((x) => x.shot)).toEqual(["lava", "1b"]);
    expect(shotPhotoMap(["l", "d"], ["lava", "1b"])).toEqual({ map: { lava: "l" }, extra: ["d"] });
  });
});

describe("kontrola checkera k61 (a)", () => {
  const { inspectionClosedText, checkerProblemText } = _testK61a;
  it("zrušená (dôvod, kto, kedy) vs. nevykonaná", () => {
    expect(inspectionClosedText({ skipped: true, skippedReason: "stroj vymenený za S-115", cancelledBy: "Dana Dispečerka", cancelledAt: "2026-11-07T09:15:00.000Z" })).toBe("Zrušená — stroj vymenený za S-115 (Dana Dispečerka, 7. 11.)");
    expect(inspectionClosedText({ skipped: true, skippedReason: "Stroj odovzdaný bez kontroly checkera" })).toBe("Nevykonaná — stroj odovzdaný bez kontroly checkera"); // k61 terén D1: malé písmeno uprostred vety
    expect(inspectionClosedText({ skipped: true })).toBe("Nevykonaná — stroj odovzdaný bez kontroly checkera");
  });
  it("šofér: A/B so Závažným bodom (checker znížil C) — poznámka checkera, nie drobné nedostatky", () => {
    const job = { id: "j", machineId: "m" };
    const zav = [{ key: "1b", checkerStatus: "problem", severity: "zavazna", checkerNote: "Prasklina krytu" }];
    const insp = (classification, note) => [{ jobId: "j", kind: "kontrolaStroja", classification, classificationNote: note, checklist: zav }];
    expect(checkerProblemText(job, insp("A", "len kryt"), [])).toBe("Checker klasifikoval stav ako A — poznámka: len kryt");
    expect(checkerProblemText(job, insp("B", " kozmetické "), [])).toBe("Checker klasifikoval stav ako B — poznámka: kozmetické");
    // k61 terén D2: pri inom otvorenom poškodení červené varovanie + poznámka checkera (nestratí sa)
    expect(checkerProblemText(job, insp("A", "x"), [{ id: "d9", machineId: "m", type: "poskodenie", popis: "Únik" }])).toBe("Stroj má otvorené poškodenie: Únik — pred odovzdaním zavolajte dispečerovi. Checker klasifikoval stav ako A — poznámka: x");
    // zrušená kontrola (výmena stroja) sa pre šoféra neberie
    expect(checkerProblemText(job, [{ ...insp("C", "")[0], cancelledAt: "2026-11-07T09:00:00Z" }], [])).toBe(null);
  });
});

describe("externý šofér — ŠPZ z dnešného protokolu (1.1.22)", () => {
  const { lastPlateToday } = _testSofer;
  const jobs = [{ id: "j1", driverId: "e1" }, { id: "j2", returnDriverId: "e1" }, { id: "j3", driverId: "e2" }, { id: "j4", driverId: "e1" }];
  it("posledná dnešná ŠPZ tohto šoféra podľa času uloženia (vývoz aj zvoz)", () => {
    const hps = [
      { jobId: "j1", handoverDone: true, handoverDate: "2026-12-08", handoverDoneAt: "2026-12-08T07:00:00Z", handoverPlate: "ZV 111AA" },
      { jobId: "j2", returnDone: true, returnDate: "2026-12-08", returnDoneAt: "2026-12-08T09:00:00Z", returnPlate: "BB 222BB" },
      { jobId: "j3", handoverDone: true, handoverDate: "2026-12-08", handoverDoneAt: "2026-12-08T10:00:00Z", handoverPlate: "INY 1" },
      { jobId: "j4", handoverDone: true, handoverDate: "2026-12-07", handoverDoneAt: "2026-12-07T15:00:00Z", handoverPlate: "VCERA 1" },
    ];
    expect(lastPlateToday(hps, jobs, "e1", "2026-12-08")).toBe("BB 222BB");
    expect(lastPlateToday(hps, jobs, "e1", "2026-12-09")).toBe("");
    expect(lastPlateToday(hps, jobs, "", "2026-12-08")).toBe("");
  });
});

describe("1.1.30: hmotnosť prepráv šoféra v deň", () => {
  const machines = { m1: { id: "m1", type: "GS-1930" }, m2: { id: "m2", type: "Kĺbová 16 m" }, m3: { id: "m3", type: "Bez hmotnosti" } };
  const models = [{ name: "GS 1930", weight: "8200" }, { name: "Kĺbová 16 m", weight: "11200" }, { name: "Bez hmotnosti", weight: "" }];
  const vehicles = [{ id: "v1", assignedEmployeeId: "s1", nosnostKg: 18000 }];
  const jobs = [
    { id: "j1", machineId: "m1", driverId: "s1", departureDate: "2026-12-15" },
    { id: "j2", machineId: "m2", driverId: "s1", startDate: "2026-12-15" },
    { id: "j3", machineId: "m3", driverId: "s1", departureDate: "2026-12-15" },
    { id: "j4", machineId: "m2", driverId: "s1", departureDate: "2026-12-15", selfPickup: true },
    { id: "j5", machineId: "m2", driverId: "s1", departureDate: "2026-12-15", notRealized: true },
    { id: "j6", machineId: "m1", returnDriverId: "s1", endDate: "2026-12-15", pickupDate: "2026-12-15", status: "completed" },
    { id: "j7", machineId: "m2", returnDriverId: "s1", endDate: "2026-12-15", status: "active" }, // neukončená — zvoz ešte nie je v zozname (P-01)
  ];
  it("vývozy a zvozy zvlášť, model bez hmotnosti chýba, preťaženie", () => {
    const v = driverDayLoad(jobs, "s1", "2026-12-15", "vyvoz", machines, models, vehicles);
    expect(v).toEqual({ count: 3, kg: 19400, cap: 18000, over: 1400, missing: ["Bez hmotnosti"], noModel: [] });
    expect(dayLoadText("vyvoz", v)).toBe("Vývozy: 19,4\u00a0t z 18\u00a0t — preťaženie 1,4\u00a0t (chýba hmotnosť: Bez hmotnosti)");
    const z = driverDayLoad(jobs, "s1", "2026-12-15", "zvoz", machines, models, vehicles);
    expect(z).toMatchObject({ count: 1, kg: 8200, cap: 18000, over: 0 });
  });
  it("Prepravy: index + pamäť dávajú to isté; nosnosť z auta s vyplnenou nosnosťou (kontrola 1.1.30)", () => {
    const veh2 = [{ id: "v0", assignedEmployeeId: "s1" }, ...vehicles];
    const f = dayLoadMemo(jobs, machines, models, veh2);
    expect(f("s1", "2026-12-15")).toEqual({ vyvoz: driverDayLoad(jobs, "s1", "2026-12-15", "vyvoz", machines, models, veh2), zvoz: driverDayLoad(jobs, "s1", "2026-12-15", "zvoz", machines, models, veh2) });
    expect(f("s1", "2026-12-15").vyvoz.cap).toBe(18000);
    expect(dayLoadMemo(jobs, machines, models, veh2)).toBe(f);
    expect(f("s1", "2026-12-16").vyvoz.count).toBe(0);
  });
  it("šofér bez auta (externý) — súčet bez nosnosti", () => {
    const l = driverDayLoad([{ id: "x", machineId: "m2", driverId: "e1", departureDate: "2026-12-15" }], "e1", "2026-12-15", "vyvoz", machines, models, vehicles);
    expect(l).toMatchObject({ kg: 11200, cap: null, over: 0 });
    expect(dayLoadText("vyvoz", l)).toBe("Vývozy: 11,2\u00a0t");
  });
  it("stroj bez modelu (externý) — chýba hmotnosť a noModel (P-07)", () => {
    const l = driverDayLoad([{ id: "x", machineId: "ext", machineDisplayName: "Externá plošina XY", driverId: "s1", departureDate: "2026-12-15" }], "s1", "2026-12-15", "vyvoz", machines, models, vehicles);
    expect(l).toMatchObject({ missing: ["Externá plošina XY"], noModel: ["Externá plošina XY"] });
  });
});
describe("1.1.30 F-06: import dátumu z Postgresu a s bodkou na konci", () => {
  it("pásmo +00 / +0100 a koncová bodka", () => {
    expect(parseImportDate("2026-12-09 23:30:00+00")).toBe("2026-12-10"); // 23:30 UTC = 00:30 v Bratislave
    expect(parseImportDate("2026-12-09 10:00:00+00")).toBe("2026-12-09");
    expect(parseImportDate("2026-12-09T23:30:00+0100")).toBe("2026-12-09");
    expect(parseImportDate("2026-12-09T23:30:00+01:00")).toBe("2026-12-09");
    expect(parseImportDate("9.12.2026.")).toBe("2026-12-09");
    expect(parseImportDate("9. 12. 2026.")).toBe("2026-12-09");
    expect(parseImportDate("2026.")).toBe("2026-01-01");
    expect(parseImportDate("31.9.2026.")).toBe("");
  });
});

// 1.1.32 opravy (K-1, K-2): podozrivý dátum práce v protokole, stav kaucie podľa zaplatenej sumy.
describe("1.1.32 opravy", () => {
  const { kauciaState, protoDayOdd } = _testK132;
  it("stav kaucie podľa sumy voči aktuálnej kaucii", () => {
    expect(kauciaState({ kaucia: "3000", kauciaZaplatena: true, kauciaZaplatenaSuma: 2000 })).toBe("ciastocne");
    expect(kauciaState({ kaucia: "400", kauciaZaplatena: false, kauciaZaplatenaSuma: 500 })).toBe("zaplatena");
    expect(kauciaState({ kaucia: "2 000 €", kauciaZaplatena: true })).toBe("zaplatena"); // staré bez sumy
    expect(kauciaState({ kaucia: "podľa dohody", kauciaZaplatena: true, kauciaZaplatenaSuma: 10 })).toBe("zaplatena");
    expect(kauciaState({ kaucia: "500", kauciaZaplatenaSuma: null })).toBe("nezaplatena");
    expect(kauciaState({ kaucia: "" })).toBe("bez");
  });
  it("dátum práce v budúcnosti alebo > 90 dní pred odoslaním", () => {
    const p = (jobDate) => ({ jobDate, createdAt: "2026-12-17T09:00:00Z" });
    expect(protoDayOdd(p("2026-12-17"))).toBe(false);
    expect(protoDayOdd(p("2026-09-18"))).toBe(false); // 90 dní
    expect(protoDayOdd(p("2026-09-17"))).toBe(true);
    expect(protoDayOdd(p("2027-01-16"))).toBe(true);
    expect(protoDayOdd(p("2025-12-15"))).toBe(true);
    expect(protoDayOdd({ createdAt: "2026-12-17T09:00:00Z" })).toBe(false);
  });
});

describe("Doplniť stroj: nezhoda miesta len podľa mesta (1.1.33, 3b)", () => {
  const { inyMesto } = _testK132;
  it("rovnaké mesto, iný zápis adresy — bez upozornenia", () => {
    expect(inyMesto("Bratislava", "Bratislava, Mlynské nivy 5")).toBe(false);
    expect(inyMesto("Mlynské nivy 5, 821 09 Bratislava", "bratislava")).toBe(false);
    expect(inyMesto("Zilina", "Žilina")).toBe(false);
    expect(inyMesto("Bratislava - Ružinov", "Bratislava")).toBe(false);
  });
  it("iné mesto — upozorní", () => {
    expect(inyMesto("Bratislava", "Žilina, Hlinkova 3")).toBe(true);
    expect(inyMesto("Hlavná 1, 040 01 Košice", "Prešov")).toBe(true);
  });
  it("mesto sa nedá zistiť — neupozorní", () => {
    expect(inyMesto("12", "Bratislava")).toBe(false);
  });
});
