// Jedno číslo dňa technika (1.1.28, B2): techDayTasks ráta hlavička Dnes, Môj týždeň aj číslo v menu.
import { describe, it, expect } from "vitest";
import { _testDnes } from "./App.jsx";

const { techDayTasks } = _testDnes;
const T = "2026-12-09", Y = "2026-12-08", N = "2026-12-10"; // streda, utorok, štvrtok
const base = { myId: "t1", today: T, tomorrow: N, hasServiceProtocol: () => false, damages: [], jobs: [], handoverProtocols: [] };
const n = (r) => r.late.length + r.todays.length + r.pairedToday.length + r.events.length;

describe("techDayTasks", () => {
  it("dnešný servis, meškajúci servis, nevykázaná udalosť; cudzia a zajtrajšia úloha nie", () => {
    const a = [{ id: "s1", technicianId: "t1", date: T, damageId: "d1" }, { id: "s2", technicianId: "t1", date: Y, damageId: "d2" },
      { id: "e1", technicianId: "t1", date: Y, kind: "udalost" }, { id: "e2", technicianId: "t1", date: Y, kind: "udalost", workHours: 2 },
      { id: "x", technicianId: "t2", date: T, damageId: "d3" }, { id: "z", technicianId: "t1", date: N, damageId: "d4" }];
    const r = techDayTasks({ ...base, assignments: a });
    expect([r.late.length, r.todays.length, r.events.length, n(r)]).toEqual([1, 1, 1, 3]);
  });
  it("tiket vyriešený alebo čaká na diely sa neráta; kontrola po vrátení mešká až po lehote", () => {
    const a = [{ id: "s1", technicianId: "t1", date: T, damageId: "d1" }, { id: "s2", technicianId: "t1", date: T, damageId: "d2" },
      { id: "k1", technicianId: "t1", date: Y, kind: "kontrolaStroja", phase: "vratenie", jobId: "j1" }];
    const r = techDayTasks({ ...base, assignments: a, damages: [{ id: "d1", resolved: true }, { id: "d2", stav: "caka_diely" }] });
    expect([r.late.length, r.todays.length]).toEqual([0, 1]); // k1 v lehote = dnes
  });
  it("spoločná kontrola za dve zákazky: kontrola pred vývozom sa neráta zvlášť", () => {
    const jobs = [{ id: "jr", machineId: "m" }, { id: "jd", machineId: "m", startDate: N }];
    const a = [{ id: "kr", technicianId: "t1", date: T, kind: "kontrolaStroja", phase: "vratenie", jobId: "jr", machineId: "m" },
      { id: "kd", technicianId: "t1", date: T, kind: "kontrolaStroja", phase: "vyvoz", jobId: "jd", machineId: "m" }];
    const r = techDayTasks({ ...base, assignments: a, jobs, handoverProtocols: [{ jobId: "jr", returnDone: true }] });
    expect(r.pairDepIds.has("kd")).toBe(true);
    expect(n(r)).toBe(1);
  });
});
