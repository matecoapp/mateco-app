import { describe, it, expect } from "vitest";
import { _testK71c } from "./App.jsx";

// 1.1.30.2 (Rado 15. 12.): ERP podklady — číslo protokolu dopísané dispečerom v zákazke sa ukáže aj bez nahratého protokolu
describe("ERP podklady: číslo protokolu zo zákazky", () => {
  it("externý stroj bez protokolu (doprava dodávateľa) má číslo zo zákazky", () => {
    const job = { id: "j1", machineId: "m1", supplierPickup: true, supplierReturn: true, startDate: "2026-12-01", endDate: "2026-12-10", status: "completed", erpProtocolNumber: "222510999" };
    const rows = _testK71c.erpRentalRows([], [job]);
    expect(rows.length).toBe(1);
    expect(rows[0].protocolNumber).toBe("222510999");
  });
  it("protokol bez čísla vezme číslo zo zákazky, vlastné číslo protokolu má prednosť", () => {
    const jobs = [{ id: "j2", machineId: "m2", erpProtocolNumber: "111" }, { id: "j3", machineId: "m3", erpProtocolNumber: "333" }];
    const hps = [{ id: "h2", jobId: "j2", handoverDone: true, handoverDate: "2026-12-01" }, { id: "h3", jobId: "j3", handoverDone: true, handoverDate: "2026-12-01", protocolNumber: "999" }];
    const rows = _testK71c.erpRentalRows(hps, jobs);
    expect(rows.find((r) => r.jobId === "j2").protocolNumber).toBe("111");
    expect(rows.find((r) => r.jobId === "j3").protocolNumber).toBe("999");
  });
});
