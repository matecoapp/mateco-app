// 1.1.22 S4: hotový protokol kolegu vybaví úlohu technika na tom istom tikete (colleagueDoneProtocol).
import { describe, it, expect } from "vitest";
import { _testServis } from "./App.jsx";

const { colleagueDoneProtocol } = _testServis;
const tk = { id: "d1", type: "poskodenie", technicianIds: ["t1", "t2"] };
const f = (a, ps, t, n, m, day, d = tk, tt) => colleagueDoneProtocol(a, ps, t, n, m, day, d, tt);
const asgTech = new Map([["a1", "t1"], ["a2", "t2"]]);
const a2 = { id: "a2", technicianId: "t2", damageId: "d1", date: "2026-12-08", createdAt: "2026-12-06T08:00:00Z" };
const p = (o) => ({ id: "p", damageId: "d1", assignmentId: "a1", technicianIds: ["t1"], technicianName: "Tomáš", createdAt: "2026-12-08T10:00:00Z", status: "Dokončené", ...o });

describe("protokol kolegu vybaví úlohu (S4)", () => {
  it("Dokončené aj bez stavu vybaví dnešnú úlohu kolegu", () => {
    expect(f(a2, [p()], "t2", ["Ľubo"], asgTech)?.id).toBe("p");
    expect(f(a2, [p({ status: "" })], "t2", ["Ľubo"], asgTech)?.id).toBe("p");
  });
  it("Nedokončené, Čaká na diely, Závažná porucha nevybavia", () => {
    for (const status of ["Nedokončené", "Čaká na diely", "Závažná porucha"]) expect(f(a2, [p({ status })], "t2", ["Ľubo"], asgTech)).toBe(null);
  });
  it("meškajúca úloha áno, budúca nie", () => {
    expect(f({ ...a2, date: "2026-12-05" }, [p()], "t2", ["Ľubo"], asgTech)?.id).toBe("p");
    expect(f({ ...a2, date: "2026-12-09" }, [p()], "t2", ["Ľubo"], asgTech)).toBe(null);
  });
  it("úloha pridelená po protokole (druhý zásah) ostáva otvorená", () => {
    expect(f({ ...a2, createdAt: "2026-12-08T11:00:00Z" }, [p()], "t2", ["Ľubo"], asgTech)).toBe(null);
    expect(f({ ...a2, createdAt: undefined }, [p()], "t2", ["Ľubo"], asgTech)).toBe(null); // práve vytváraná úloha (pridelenie)
  });
  it("vlastný protokol technika (aj podľa mena) a protokol jeho inej úlohy sem nepatria", () => {
    expect(f(a2, [p({ technicianIds: ["t1", "t2"] })], "t2", ["Ľubo"], asgTech)).toBe(null);
    expect(f(a2, [p({ technicianIds: [], technicianName: "Tomáš, Ľubo" })], "t2", ["Ľubo"], asgTech)).toBe(null);
    expect(f(a2, [p({ assignmentId: "a2" })], "t2", ["Ľubo"], asgTech)).toBe(null);
  });
  it("deň: len protokol z toho dňa; kontrola checkera nikdy", () => {
    expect(f(a2, [p()], "t2", [], asgTech, "2026-12-08")?.id).toBe("p");
    expect(f(a2, [p()], "t2", [], asgTech, "2026-12-09")).toBe(null);
    expect(f({ ...a2, kind: "kontrolaStroja" }, [p()], "t2", [], asgTech)).toBe(null);
  });
  it("step166 V1: zlúčená revízia ZZ+EZ nie, jednoduchá revízia áno", () => {
    expect(f(a2, [p()], "t2", [], asgTech, undefined, { ...tk, type: "revizia", revizeType: "ZZ+EZ" })).toBe(null);
    expect(f(a2, [p()], "t2", [], asgTech, undefined, { ...tk, type: "revizia", revizeType: "EZ" })?.id).toBe("p");
  });
  it("step166 V2: protokol technika bez vzťahu k tiketu nevybaví; vzťah aj cez úlohu k tiketu", () => {
    expect(f(a2, [p({ assignmentId: "x", technicianIds: ["t9"] })], "t2", [], asgTech, undefined, { ...tk, technicianIds: ["t2"] })).toBe(null);
    expect(f(a2, [p({ assignmentId: "x", technicianIds: ["t9"] })], "t2", [], asgTech, undefined, { ...tk, technicianIds: ["t2"] }, ["t2", "t9"])?.id).toBe("p");
    expect(f(a2, [p()], "t2", [], asgTech, undefined, { id: "d1", technicianIds: [] })).toBe(null);
    expect(f(a2, [p({ technicianIds: [] })], "t2", [], asgTech, undefined, { id: "d1", technicianIds: [] }, ["t1", "t2"])?.id).toBe("p"); // úloha protokolu a1 (t1) k tiketu
  });
});

// Rado 8. 12.: príprava na predaj s hotovým protokolom čaká na uzavretie ako ostatné tikety (Dnes aj číslo v menu).
describe("príprava na predaj na uzavretie", () => {
  const { ticketCloseReady, ticketNavCounts } = _testServis;
  const today = "2026-12-08";
  const sale = { id: "s1", type: "predaj", saleStatus: "aktivny", saleMachineId: "m1", technicianIds: ["t1"], resolved: false };
  const proto = [{ id: "p1", damageId: "s1", status: "Dokončené", createdAt: "2026-12-08T10:00:00Z" }];
  const cr = () => ticketCloseReady([], proto, today, () => false);
  it("hotový protokol → na uzavretie; bez protokolu, zrušená či schválená nie", () => {
    expect(cr()(sale)).toBe(true);
    expect(ticketCloseReady([], [], today, () => false)(sale)).toBe(false);
    expect(cr()({ ...sale, saleStatus: "zrusena" })).toBe(false);
    expect(cr()({ ...sale, saleStatus: "schvalena" })).toBe(false);
    expect(cr()({ ...sale, resolved: true })).toBe(false);
  });
  it("menu: Na uzavretie, nie medzi nepridelenými prípravami; stroj mimo flotily nespadne", () => {
    const user = { role: "dispecer_servisu" };
    const noTech = { ...sale, technicianIds: [] };
    const c = ticketNavCounts(user, [noTech], [noTech], cr, {});
    expect(c.posudenie).toBe(1); // 1.1.28 tikety: Na uzavretie → Na posúdenie
    expect(c.predaj).toBe(0);
    const ext = { ...noTech, saleMachineId: undefined, saleSource: "novy" };
    expect(ticketNavCounts(user, [ext], [ext], cr, {}).posudenie).toBe(1);
  });
});

describe("techsByDepo — okno Prideliť podľa depa (1.1.24)", () => {
  const { techsByDepo } = _testServis;
  it("depo tiketu navrch, ostatné abecedne, bez depa na konci, v depe podľa mena", () => {
    const t = [{ name: "Zuzana", depo: "Zvolen" }, { name: "Adam", depo: "Žilina" }, { name: "Peter", depo: "Bratislava" }, { name: "Ivan", depo: "Zvolen" }, { name: "Bez", depo: "" }, { name: "Andrej", depo: "Bratislava" }];
    const g = techsByDepo(t, "Zvolen");
    expect(g.map(([d]) => d)).toEqual(["Zvolen", "Bratislava", "Žilina", "Bez depa"]);
    expect(g[0][1].map((x) => x.name)).toEqual(["Ivan", "Zuzana"]);
    expect(g[1][1].map((x) => x.name)).toEqual(["Andrej", "Peter"]);
  });
  it("bez depa tiketu len abecedne", () => {
    expect(techsByDepo([{ name: "A", depo: "Nitra" }, { name: "B", depo: "Bratislava" }], null).map(([d]) => d)).toEqual(["Bratislava", "Nitra"]);
  });
});
