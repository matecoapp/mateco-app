// GS46D-13953 (10. 12. 2026): vývoz posunutý zo 14. 12. (po) na 11. 12. (pi) — kontrola má byť 10. 12. (deň pred vývozom).
import { it, expect, vi, afterEach } from "vitest";
import { _testFoto } from "./App.jsx";
const { jobInspectionDate } = _testFoto;
afterEach(() => vi.useRealTimers());
it("posun vývozu na zajtra: kontrola dnes (deň pred vývozom)", () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-10T07:35:51+01:00"));
  const job = { id: "j", machineId: "m", fromDepo: "Žilina", startDate: "2026-12-14", departureDate: "2026-12-11", endDate: "2026-12-18", pickupDate: "2026-12-18", status: "planned" };
  expect(jobInspectionDate(job, [job])).toBe("2026-12-10");
});
it("vývoz v pondelok: kontrola v piatok", () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-02T12:45:00+01:00"));
  const job = { id: "j", machineId: "m", fromDepo: "Žilina", startDate: "2026-12-14", endDate: "2026-12-18", status: "planned" };
  expect(jobInspectionDate(job, [job])).toBe("2026-12-11");
});
