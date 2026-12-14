// 1.1.28 tikety (Rado 11. 12.): jeden stav tiketu — ticketFlowState / mkTicketFlow.
import { describe, it, expect } from "vitest";
import { _testServis } from "./App.jsx";

const { ticketFlowState: fs, mkTicketFlow, ticketCloseReady } = _testServis;
const T = "2026-12-11";
const P = (status, at = "2026-12-10T10:00:00Z", id = "p1") => ({ id, damageId: "d1", status, createdAt: at });
const d0 = { id: "d1", type: "poskodenie", machineId: "m1" };

describe("ticketFlowState", () => {
  it("nový, naplánovaný, meškajúci", () => {
    expect(fs(d0, { today: T }).state).toBe("novy");
    expect(fs(d0, { today: T, tasks: { future: { date: T } } }).state).toBe("naplanovany");
    const l = fs(d0, { today: T, tasks: { late: { date: "2026-12-09" } } });
    expect([l.state, l.late]).toEqual(["naplanovany", true]);
  });
  it("protokol → Na posúdenie s akciou podľa výsledku", () => {
    const a = (st) => fs(d0, { lastP: P(st), today: T });
    expect(a("Dokončené")).toMatchObject({ state: "posudenie", action: "uzavriet", result: "Dokončené" });
    expect(a("")).toMatchObject({ state: "posudenie", action: "uzavriet", result: "Dokončené" });
    expect(a("Nedokončené")).toMatchObject({ state: "posudenie", action: "naplanovat" });
    expect(a("Čaká na diely")).toMatchObject({ state: "posudenie", action: "diely" });
    expect(a("Závažná porucha")).toMatchObject({ state: "posudenie", action: "rozhodnut" });
  });
  it("stav nastavený týmto protokolom (trigger) neskryje posúdenie; ručne zvolený neskôr áno", () => {
    const byProto = { ...d0, stav: "caka_diely", stavAt: "2026-12-10T10:00:01Z", stavFromProtocol: "p1" };
    expect(fs(byProto, { lastP: P("Čaká na diely"), today: T }).action).toBe("diely");
    const manual = { ...d0, stav: "dalsi_zasah", stavAt: "2026-12-10T12:00:00Z" };
    expect(fs(manual, { lastP: P("Nedokončené"), today: T }).state).toBe("novy");
  });
  it("rozhodnutie (decidedAt) → Čaká na diely; diely dodané → Na posúdenie „diely prišli“; nový protokol má prednosť", () => {
    const dec = { ...d0, stav: "caka_diely", stavAt: "2026-12-10T10:00:01Z", stavFromProtocol: "p1", decidedAt: "2026-12-10T11:00:00Z" };
    expect(fs(dec, { lastP: P("Čaká na diely"), today: T })).toMatchObject({ state: "caka", waitFor: "diely" });
    const dod = { ...dec, stav: "diely_dodane", stavAt: "2026-12-11T08:00:00Z", stavFromProtocol: undefined };
    expect(fs(dod, { lastP: P("Čaká na diely"), today: T })).toMatchObject({ state: "posudenie", action: "naplanovat", result: "Diely prišli" });
    expect(fs(dod, { lastP: P("Dokončené", "2026-12-11T09:00:00Z", "p2"), today: T })).toMatchObject({ state: "posudenie", action: "uzavriet" });
  });
  it("nový protokol je na posúdení aj s termínom; po rozhodnutí termín = Naplánovaný, bez termínu Nový", () => {
    expect(fs(d0, { lastP: P("Nedokončené"), tasks: { future: { date: T } }, today: T }).state).toBe("posudenie");
    expect(fs({ ...d0, decidedAt: "2026-12-10T11:00:00Z" }, { lastP: P("Nedokončené"), tasks: { future: { date: T } }, today: T }).state).toBe("naplanovany");
    expect(fs(d0, { lastP: P("Dokončené"), tasks: { future: { date: T } }, today: T }).state).toBe("naplanovany"); // kolega ešte robí (ako Na uzavretie)
    const dec = { ...d0, technicianId: "t1", decidedAt: "2026-12-10T11:00:00Z" };
    expect(fs(dec, { lastP: P("Nedokončené"), today: T })).toMatchObject({ state: "novy", reason: "treba naplánovať ďalší zásah" });
  });
  it("externý servis čaká; uzavretý, vyfakturovaný; zrušená príprava nie je tiket", () => {
    expect(fs({ ...d0, waitFor: "externy", decidedAt: "2026-12-10T11:00:00Z" }, { lastP: P("Závažná porucha"), today: T })).toMatchObject({ state: "caka", waitFor: "externy" });
    expect(fs({ ...d0, resolved: true }, {}).state).toBe("uzavrety");
    expect(fs({ ...d0, type: "externa", resolved: true, invoiced: true }, {}).state).toBe("fakturovany");
    expect(fs({ ...d0, type: "predaj", saleStatus: "ziadost" }, {})).toBe(null);
  });
  it("čiastočne uzavretá revízia: starší protokol sa nepočíta", () => {
    const r = { ...d0, type: "revizia", revPartialAt: "2026-12-10T12:00:00Z" };
    expect(fs(r, { lastP: P("Dokončené"), today: T }).state).toBe("novy");
    expect(fs(r, { lastP: P("Dokončené", "2026-12-10T13:00:00Z"), today: T }).state).toBe("posudenie");
  });
  it("mkTicketFlow: úloha s protokolom nie je termín; najnovší protokol rozhoduje; ticketCloseReady = Na posúdenie", () => {
    const logs = [P("Nedokončené", "2026-12-09T10:00:00Z", "a"), P("Dokončené", "2026-12-10T10:00:00Z", "b")];
    const asg = [{ id: "x", damageId: "d1", date: T, done: true }, { id: "k", kind: "kontrolaStroja", damageId: "d1", date: T }];
    const f = mkTicketFlow(logs, asg, T, (a) => !!a.done);
    expect(f(d0)).toMatchObject({ state: "posudenie", action: "uzavriet" });
    expect(mkTicketFlow([], [{ id: "y", damageId: "d1", date: "2026-12-12" }], T, () => false)(d0).state).toBe("naplanovany");
    expect(ticketCloseReady(asg, logs, T, (a) => !!a.done)(d0)).toBe(true);
    expect(ticketCloseReady(asg, logs, T, (a) => !!a.done)({ ...d0, type: "ina" })).toBe(false);
  });
});

import { dnesCoveredRoles } from "./App.jsx";
describe("zvonček: servisné protokoly len na Dnes (1.1.28 tikety)", () => {
  it("servis aj vedúci technik BA; požičovňa a ostatné bez zmeny", () => {
    for (const t of ["Protokol odoslaný — servis pravdepodobne ukončený", "Protokol k revízii odoslaný", "Protokol k úradnej skúške odoslaný", "Protokol vypísaný mimo zákazky — pravdepodobne ju rieši", "Protokol: potrebný ďalší zásah (Nedokončené)"]) {
      const c = dnesCoveredRoles(t);
      expect([...c].sort()).toEqual(["admin", "dispecer_servisu", "fakturant_servis", "veduci_servisu", "veduci_technik_ba"]);
    }
    expect(dnesCoveredRoles("Protokol o prevzatí vypísaný")).toBe(null); // šofér → dispečing požičovne do zvončeka
    expect(dnesCoveredRoles("Protokol o vrátení vypísaný")).toBe(null);
    expect(dnesCoveredRoles("Stroj opravený")).toBe(null);
    expect([...dnesCoveredRoles("Zákazník žiada o predĺženie")].sort()).toEqual(["admin", "dispecer_pozicovne", "veduci_pozicovne"]);
    expect(dnesCoveredRoles("Nové poškodenie")).toBe(null); // 1.1.29.2 (Rado 14. 12.): nové poškodenie znova do zvončeka aj push
  });
});
