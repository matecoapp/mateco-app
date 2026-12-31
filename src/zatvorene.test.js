// Zatvorené dni (1.1.34, Rado 23. 12.): lehota kontroly po vrátení bez zatvorených dní depa (ako DB private.workdays_between s depom, step192).
import { describe, it, expect, afterEach } from "vitest";
import { _testZatvorene, _testDnes, _testServis } from "./App.jsx";

const { setClosedDays, depoClosed, nextWorkdayISO, workdaysAfter, inspectionLehota, fmtDayRange } = _testZatvorene;
const CZ = { id: "c1", from: "2026-12-28", to: "2026-12-31", depos: [], reason: "Celozávodná dovolenka" };
const job = { id: "j1", fromDepo: "Zvolen", returnDepo: "Zvolen" };
const hp = { jobId: "j1", returnDone: true, returnDate: "2026-12-23" };
const a = { id: "k1", kind: "kontrolaStroja", phase: "vratenie", jobId: "j1", date: "2026-12-23", technicianId: "t1" };
afterEach(() => setClosedDays([]));

describe("zatvorené dni — lehota", () => {
  it("bez zatvorenia: 3 pracovné dni (sviatky 24.–26. 12. sa nerátajú)", () => {
    expect(inspectionLehota(a, hp, job).end).toBe("2026-12-30");
    expect(workdaysAfter("2026-12-23", "2027-01-05", "Zvolen")).toBe(6);
  });
  it("celozávodná dovolenka 28.–31. 12. lehotu predĺži za Nový rok a víkend", () => {
    setClosedDays([CZ]);
    const l = inspectionLehota(a, hp, job);
    expect(l.end).toBe("2027-01-07"); // 4., 5., 7. 1. (6. 1. Traja králi)
    expect(l.closes).toBe("2027-01-08");
    expect(l.closedText).toBe("28.–31. 12. zatvorené");
    expect(workdaysAfter("2026-12-23", "2027-01-05", "Zvolen")).toBe(2);
    expect(nextWorkdayISO("2026-12-23", "Zvolen")).toBe("2027-01-04");
    expect(nextWorkdayISO("2026-12-23")).toBe("2026-12-28"); // bez depa ako doteraz
  });
  it("len vybrané depá; deň, keď checker depa pracuje, sa ráta", () => {
    setClosedDays([{ ...CZ, depos: ["Nitra"] }]);
    expect(depoClosed("Zvolen", "2026-12-29")).toBe(false);
    expect(inspectionLehota(a, hp, job).end).toBe("2026-12-30");
    setClosedDays([{ ...CZ, working: [{ technicianId: "t1", date: "2026-12-29", checkerDepos: ["Zvolen"] }] }]);
    expect(depoClosed("Zvolen", "2026-12-29")).toBe(false);
    expect(depoClosed("Nitra", "2026-12-29")).toBe(true);
    expect(inspectionLehota(a, hp, job).end).toBe("2027-01-05"); // 29. 12., 4. 1., 5. 1.
  });
  it("3. kolo: výnimka v jednom z dvoch prekrývajúcich sa zatvorení otvorí deň (R3-4)", () => {
    setClosedDays([{ ...CZ, id: "A", working: [{ technicianId: "t1", date: "2026-12-29", checkerDepos: ["Zvolen"] }] }, { ...CZ, id: "B", depos: ["Zvolen"] }]);
    expect(depoClosed("Zvolen", "2026-12-29")).toBe(false);
    expect(depoClosed("Zvolen", "2026-12-30")).toBe(true);
  });
  it("3. kolo: kontrola presunutá výnimkou na neskorší deň sa uzavrie až po ňom (A3-03)", () => {
    setClosedDays([{ ...CZ, working: [{ technicianId: "t1", date: "2026-12-29", checkerDepos: ["Zvolen"] }] }]);
    const k = { ...a, date: "2026-12-29" }, h = { ...hp, returnDate: "2026-12-18" };
    const l = inspectionLehota(k, h, job);
    expect(l.end).toBe("2026-12-23");
    expect(l.closes).toBe("2027-01-04"); // nie 28./29. 12. — server uzatvára len kontroly s dátumom pred dneškom
  });
  it("Dnes technika: „uzavrie sa po“ podľa lehoty so zatvorenými dňami", () => {
    setClosedDays([CZ]);
    const r = _testDnes.techDayTasks({ assignments: [a], myId: "t1", today: "2026-12-23", tomorrow: "2026-12-24", hasServiceProtocol: () => false, damages: [], jobs: [job], handoverProtocols: [hp] });
    expect(r.lehotaEnd(a)).toBe("2027-01-07");
  });
  it("obdobie textom", () => {
    expect(fmtDayRange("2026-12-28", "2026-12-31")).toBe("28.–31. 12.");
    expect(fmtDayRange("2026-12-30", "2027-01-02")).toBe("30. 12.–2. 1.");
    expect(fmtDayRange("2027-01-05", "2027-01-05")).toBe("5. 1.");
  });
});

// 1.1.34.1 (Rado 28. 12.): „Neprítomný technik bez zástupu“ — celozávodná dovolenka nežiada zástup pri kontrolách checkera
describe("planProblems a celozávodná dovolenka", () => {
  const { planProblems } = _testZatvorene;
  const T = "2026-12-28";
  const k = (id, tech, date) => ({ id, technicianId: tech, date, kind: "kontrolaStroja", machineId: "m1" });
  const noProto = () => false;
  it("kontrola checkera s celozávodnou dovolenkou sa nehlási", () => {
    const a = [{ id: "cz1", technicianId: "t1", date: "2026-12-31", kind: "dovolenka", closureId: "c1" }, k("k1", "t1", "2026-12-31")];
    expect(planProblems(a, {}, [], T, noProto).away.map((x) => x.id)).toEqual([]);
  });
  it("kontrola pri vlastnej dovolenke sa hlási ďalej", () => {
    const a = [{ id: "d1", technicianId: "t1", date: "2026-12-31", kind: "dovolenka" }, k("k1", "t1", "2026-12-31")];
    expect(planProblems(a, {}, [], T, noProto).away.map((x) => x.id)).toEqual(["k1"]);
  });
  it("kontrola pri PN v deň zatvorenia sa hlási", () => {
    const a = [{ id: "cz1", technicianId: "t1", date: "2026-12-31", kind: "dovolenka", closureId: "c1" }, { id: "p1", technicianId: "t1", date: "2026-12-31", kind: "pn" }, k("k1", "t1", "2026-12-31")];
    expect(planProblems(a, {}, [], T, noProto).away.map((x) => x.id)).toEqual(["k1"]);
  });
  it("úloha technika s celozávodnou dovolenkou sa hlási (treba preradiť)", () => {
    const a = [{ id: "cz1", technicianId: "t1", date: "2026-12-31", kind: "dovolenka", closureId: "c1" }, { id: "u1", technicianId: "t1", date: "2026-12-31", machineId: "m1" }];
    expect(planProblems(a, {}, [], T, noProto).away.map((x) => x.id)).toEqual(["u1"]);
  });
});

// 1.1.34.2 (Rado 29. 12.): Kalendár — od 3 servisných úloh (hotové aj nehotové) v bunke jeden štítok, ako kontroly
describe("groupGanttCell", () => {
  const { groupGanttCell } = _testZatvorene;
  const u = (id) => ({ id, machineId: "m" + id });
  const k = (id) => ({ id, kind: "kontrolaStroja" });
  it("1–2 úlohy ostanú jednotlivo", () => {
    expect(groupGanttCell([u("a"), u("b"), { id: "p", kind: "pohotovost" }], "x").map((x) => x.id)).toEqual(["a", "b", "p"]);
  });
  it("3 úlohy → jeden štítok, pohotovosť a dovolenka ostanú", () => {
    const r = groupGanttCell([{ id: "p", kind: "pohotovost" }, u("a"), u("b"), u("c"), { id: "d", kind: "dovolenka", closureId: "c1" }], "x");
    expect(r.map((x) => x.id)).toEqual(["p", "d", "tasks-x"]);
    expect(r[2].__tasks.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("úlohy aj kontroly sa zbalia každé zvlášť", () => {
    const r = groupGanttCell([u("a"), u("b"), u("c"), k("k1"), k("k2"), k("k3")], "x");
    expect(r.map((x) => x.id)).toEqual(["tasks-x", "checks-x"]);
  });
  it("2 kontroly a 3 úlohy: kontroly jednotlivo", () => {
    expect(groupGanttCell([k("k1"), u("a"), u("b"), k("k2"), u("c")], "x").map((x) => x.id)).toEqual(["k1", "k2", "tasks-x"]);
  });
});

// 1.1.34.3 (Rado 30. 12.): ÚS — tiket „Čaká na dokument o ÚS“ (dátum už na stroji), nejde späť na posúdenie
describe("ÚS čaká na dokument", () => {
  const { ticketFlowState } = _testServis;
  it("tiket ÚS s waitFor dokument_us je Čaká: na dokument o ÚS", () => {
    const d = { id: "u1", type: "uradnaSkuska", resolved: false, waitFor: "dokument_us", decidedAt: "2026-12-30T10:00:00Z" };
    const p = { id: "p1", damageId: "u1", createdAt: "2026-12-29T09:00:00Z", status: "Dokončené" };
    const f = ticketFlowState(d, { lastP: p, tasks: {}, today: "2026-12-30" });
    expect(f.state).toBe("caka");
    expect(f.reason).toBe("na dokument o ÚS");
  });
});
