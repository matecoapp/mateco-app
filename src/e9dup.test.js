// 1.1.28 (E9): varovanie pri duplicitnej žiadosti o zákazku (zákazník + model + začiatok, ten istý obchodník, ešte otvorená).
import { describe, it, expect } from "vitest";
import { dupJobRequest } from "./App.jsx";

const machines = [{ id: "m1", type: "Nožnicová 10 m" }, { id: "m2", type: "Kĺbová 16 m" }];
const base = { requestedAsJob: true, createdBy: "Oto Obchodník", status: "pending", customer: "Stavby SK s.r.o.", expectedStart: "2026-12-14", createdAt: "2026-12-10T09:14:00Z" };

describe("dupJobRequest", () => {
  it("na model aj na stroj — zhoda podľa modelu, veľkosti písmen a medzier v zákazníkovi", () => {
    const res = [{ ...base, id: "r1", model: "Nožnicová 10 m" }];
    expect(dupJobRequest({ requestedAsJob: true, customer: " stavby sk s.r.o.", expectedStart: "2026-12-14", items: [{ model: "Nožnicová 10 m", qty: 1 }] }, res, machines, "Oto Obchodník")?.id).toBe("r1");
    expect(dupJobRequest({ requestedAsJob: true, customer: "Stavby SK s.r.o.", expectedStart: "2026-12-14", machineId: "m1" }, res, machines, "Oto Obchodník")?.id).toBe("r1");
  });
  it("iný model, dátum, obchodník, vybavená alebo bežná rezervácia — bez varovania", () => {
    const res = [{ ...base, id: "r1", model: "Nožnicová 10 m" }];
    const d = { requestedAsJob: true, customer: "Stavby SK s.r.o.", expectedStart: "2026-12-14", items: [{ model: "Nožnicová 10 m", qty: 1 }] };
    expect(dupJobRequest({ ...d, items: [{ model: "Kĺbová 16 m", qty: 1 }] }, res, machines, "Oto Obchodník")).toBeNull();
    expect(dupJobRequest({ ...d, expectedStart: "2026-12-15" }, res, machines, "Oto Obchodník")).toBeNull();
    expect(dupJobRequest(d, res, machines, "Iný Obchodník")).toBeNull();
    expect(dupJobRequest(d, [{ ...res[0], status: "converted" }], machines, "Oto Obchodník")).toBeNull();
    expect(dupJobRequest({ ...d, requestedAsJob: false }, res, machines, "Oto Obchodník")).toBeNull();
  });
  it("viac zhodných — najnovšia", () => {
    const res = [{ ...base, id: "r1", model: "Nožnicová 10 m" }, { ...base, id: "r2", machineId: "m1", createdAt: "2026-12-10T10:14:00Z" }];
    expect(dupJobRequest({ requestedAsJob: true, customer: "Stavby SK s.r.o.", expectedStart: "2026-12-14", machineId: "m1" }, res, machines, "Oto Obchodník").id).toBe("r2");
  });
});
