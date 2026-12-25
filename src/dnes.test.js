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
  it("tiket vyriešený alebo čaká na diely sa neráta (aj dnešná úloha); kontrola po vrátení mešká až po lehote", () => {
    // 1.1.30 (Rado 5b): dnešná aj meškajúca úloha tiketu „Čaká na diely“ zmizne z Dnes technika (upozornenie posiela server)
    const a = [{ id: "s1", technicianId: "t1", date: T, damageId: "d1" }, { id: "s2", technicianId: "t1", date: T, damageId: "d2" }, { id: "s3", technicianId: "t1", date: Y, damageId: "d2" },
      { id: "k1", technicianId: "t1", date: Y, kind: "kontrolaStroja", phase: "vratenie", jobId: "j1" }];
    const r = techDayTasks({ ...base, assignments: a, damages: [{ id: "d1", resolved: true }, { id: "d2", stav: "caka_diely" }] });
    expect([r.late.length, r.todays.map((x) => x.id).sort()]).toEqual([0, ["k1"]]); // k1 v lehote = dnes
  });
  it("čaká na diely: odložené len úlohy zo zoznamu servera; nové / preplánované pridelenie počas čakania ostáva (1.1.30, Rado 5b)", () => {
    const at = "2026-12-09T08:00:00Z";
    const a = [{ id: "o1", technicianId: "t1", date: T, damageId: "d1" }, { id: "o2", technicianId: "t1", date: T, damageId: "d1" },
      { id: "n1", technicianId: "t1", date: T, damageId: "d1", createdAt: "2026-12-09T09:00:00Z" },
      { id: "m1", technicianId: "t1", date: T, damageId: "d2", createdAt: "2026-12-09T07:00:00Z" }, { id: "m2", technicianId: "t1", date: T, damageId: "d2", createdAt: "2026-12-09T09:00:00Z" }];
    const damages = [{ id: "d1", stav: "caka_diely", stavAt: at, dielyOdlozene: [{ id: "o1", date: T, tech: "t1" }, { id: "o2", date: Y, tech: "t1" }] },
      { id: "d2", stav: "caka_diely", stavAt: at }]; // o2 preplánovaná na dnes; d2 bez zoznamu (ručne) → podľa createdAt
    const r = techDayTasks({ ...base, assignments: a, damages });
    expect(r.todays.map((x) => x.id).sort()).toEqual(["m2", "n1", "o2"]);
  });
  it("spoločná kontrola za dve zákazky: kontrola pred vývozom sa neráta zvlášť", () => {
    const jobs = [{ id: "jr", machineId: "m" }, { id: "jd", machineId: "m", startDate: N }];
    const a = [{ id: "kr", technicianId: "t1", date: T, kind: "kontrolaStroja", phase: "vratenie", jobId: "jr", machineId: "m" },
      { id: "kd", technicianId: "t1", date: T, kind: "kontrolaStroja", phase: "vyvoz", jobId: "jd", machineId: "m" }];
    const r = techDayTasks({ ...base, assignments: a, jobs, handoverProtocols: [{ jobId: "jr", returnDone: true }] });
    expect(r.pairDepIds.has("kd")).toBe(true);
    expect(n(r)).toBe(1);
  });
  it("1.1.33.1: lehota kontroly po vrátení od dátumu vrátenia, nie od posunutého dátumu úlohy (sviatky sa nerátajú)", () => {
    // vrátené 21. 12. 2026; ranný presun 22. 12. posunul dátum úlohy na 22. 12. — lehota ostáva 28. 12. (22., 23., 28.)
    const a = [{ id: "k1", technicianId: "t1", kind: "kontrolaStroja", phase: "vratenie", jobId: "j1", date: "2026-12-22" }];
    const r = techDayTasks({ ...base, today: "2026-12-22", tomorrow: "2026-12-23", assignments: a, jobs: [{ id: "j1", endDate: "2026-12-21" }],
      handoverProtocols: [{ jobId: "j1", returnDone: true, returnDate: "2026-12-21" }] });
    expect(r.lehotaEnd(a[0])).toBe("2026-12-28");
    // stroj ešte nevrátený — od dátumu úlohy (DB ju neuzatvára)
    expect(techDayTasks({ ...base, today: "2026-12-22", assignments: a, jobs: [{ id: "j1" }] }).lehotaEnd(a[0])).toBe("2026-12-29");
  });
});
