// Administratíva: stĺpec „Zmena“ v Audit logu, popis v Koši, rola účtu ≠ karta.
import { describe, it, expect } from "vitest";
import { _testAdmin } from "./App.jsx";

const { auditChange, trashSubline, accountRoleDiffers } = _testAdmin;

describe("audit log — zmena", () => {
  it("stav poškodenia a zmenené pole z old_data (step113)", () => {
    const e = { action: "update", table_name: "damages", old_data: { technicianId: null, technicianIds: [] }, new_data: { popis: "x", technicianId: "e1", technicianIds: ["e1"] } };
    expect(auditChange(e, null, { e1: "Tomáš" })).toBe("stav: Nové → Pridelené · technik: — → Tomáš · technici (zmenené)");
    const done = { action: "update", table_name: "damages", old_data: { resolved: false }, new_data: { technicianId: "e1", resolved: true } };
    expect(auditChange(done, null, {})).toBe("stav: Pridelené → Opravené");
  });
  it("fotky protokolu počtom — aj doplnená base64 fotka (značka „obrázok …“, k60)", () => {
    const e = { action: "update", table_name: "handoverProtocols", old_data: { returnPhotos: ["u1"], returnPhotoShots: ["lava"] }, new_data: { returnPhotos: ["u1", "obrázok 1a2b3c4d"], returnPhotoShots: ["lava", null] } };
    expect(auditChange(e, null, {})).toBe("fotky pri vrátení: 1 fotka pridaná · zábery pri vrátení (zmenené)");
    const m = { action: "update", table_name: "handoverProtocols", old_data: { returnPhotos: ["obrázok 1a2b3c4d"] }, new_data: { returnPhotos: ["https://x/u2"] } };
    expect(auditChange(m, null, {})).toBe("fotky pri vrátení (zmenené)");
  });
  it("bez old_data porovná s predošlým zápisom; čas a interné polia preskočí", () => {
    const e = { action: "update", table_name: "employees", old_data: null, new_data: { role: "sofer", updatedAt: "2", _notify: 1 } };
    expect(auditChange(e, { role: "technik", updatedAt: "1" }, {})).toBe("rola: Technik → Šofér");
    expect(auditChange(e, null, {})).toBe("");
    expect(auditChange({ ...e, action: "insert" }, { role: "technik" }, {})).toBe("");
  });
  it("ID ukáže menom/kódom, úlohu a odkaz len ako pridané/zrušené, neznáme ID ako zmazané", () => {
    const e = { action: "update", table_name: "damages", old_data: { assignmentId: null, machineId: "m4" }, new_data: { type: "x", assignmentId: "r7av5jgauf9x", machineId: "m9" } };
    expect(auditChange(e, null, { m4: "S-105" })).toBe("úloha v pláne: pridaná · stroj: S-105 → (zmazaný záznam)");
    const j = { action: "update", table_name: "jobs", old_data: { publicToken: "6a6d5a3e-7c61-4952-9504-068f6c9f43f0" }, new_data: { publicToken: null } };
    expect(auditChange(j, null, {})).toBe("odkaz pre zákazníka: zrušený");
    const h = { action: "update", table_name: "handoverProtocols", old_data: { handoverCustomerSignature: "podpis 1a2b3c4d" }, new_data: { handoverCustomerSignature: "podpis 9f8e7d6c", handoverDone: true } };
    expect(auditChange(h, null, {})).toBe("podpis nájomcu pri prevzatí: zmenený");
    const k = { action: "update", table_name: "assignments", old_data: { workHours: 1, editedBy: null }, new_data: { kind: "kontrolaStroja", workHours: 1.5, editedBy: "Tomáš" } };
    expect(auditChange(k, null, {})).toBe("hodiny: 1 → 1,5 · opravil: — → Tomáš");
  });
  it("stavy ľudskými slovami aj keď sa popis poškodenia nezmenil (bod 80)", () => {
    const e = { action: "update", table_name: "damages", old_data: { stav: "nove" }, new_data: { stav: "pridelene", technicianId: "e1" } };
    expect(auditChange(e, null, {})).toBe("stav: Nové → Pridelené");
    const ph = { action: "update", table_name: "partHandovers", old_data: { status: "check" }, new_data: { status: "billing" } };
    expect(auditChange(ph, null, {})).toBe("stav: Čaká na kontrolu → Na fakturáciu");
  });
  it("ľudské názvy polí a dátumy v tvare platformy (N18)", () => {
    const m = { action: "update", table_name: "machines", old_data: { trackRevisions: true, revizia: "2026-10-21" }, new_data: { trackRevisions: false, revizia: "2026-10-28" } };
    expect(auditChange(m, null, {})).toBe("sledovať revíziu ZZ: áno → nie · revízia ZZ: 21. 10. 2026 → 28. 10. 2026");
    const j = { action: "update", table_name: "jobs", old_data: { selfReturn: false }, new_data: { selfReturn: true } };
    expect(auditChange(j, null, {})).toBe("vlastná doprava (zvoz): nie → áno");
  });
  it("viac ako 3 zmeny skráti", () => {
    const e = { action: "update", table_name: "jobs", old_data: { a: 1, b: 1, c: 1, d: 1 }, new_data: { a: 2, b: 2, c: 2, d: 2 } };
    expect(auditChange(e, null, {})).toBe("a: 1 → 2 · b: 1 → 2 · c: 1 → 2 · +1");
  });
});

describe("kôš a roly", () => {
  it("popis pod kódom", () => {
    expect(trashSubline({ label: "S-105", originalData: { model: "Genie", location: "Prešov", popis: "a".repeat(45) } })).toBe(`Genie · Prešov · ${"a".repeat(40)}…`);
    expect(trashSubline({ label: "X", originalData: {} })).toBe("");
    expect(trashSubline({ label: "S-105", note: "zlúčený do tiketu z 15. 10. 2026", originalData: { location: "Prešov" } })).toBe("zlúčený do tiketu z 15. 10. 2026 · Prešov");
  });
  it("zlúčenie tiketov v audite (k61 B1)", () => {
    expect(auditChange({ action: "merge", table_name: "damages", new_data: { _note: "Zlúčené tikety: S-105 z 20. 10. 2026 → do tiketu z 15. 10. 2026" } }, null, {})).toBe("Zlúčené tikety: S-105 z 20. 10. 2026 → do tiketu z 15. 10. 2026");
  });
  it("rola účtu ≠ karta (admin a chýbajúca karta sa nerátajú)", () => {
    expect(accountRoleDiffers({ role: "dispecer_pozicovne" }, { role: "sofer" })).toBe(true);
    expect(accountRoleDiffers({ role: "sofer" }, { role: "sofer" })).toBe(false);
    expect(accountRoleDiffers({ role: "admin" }, { role: "sofer" })).toBe(false);
    expect(accountRoleDiffers({ role: "sofer" }, undefined)).toBe(false);
  });
});

describe("Stav platformy — čas nočných úloh (1.1.21, K7)", () => {
  const { cronHuman } = _testAdmin;
  const zima = new Date("2026-12-07T12:00:00Z"), leto = new Date("2026-07-07T12:00:00Z");
  it("UTC → čas v Bratislave, aj letný", () => {
    expect(cronHuman("0 3 * * *", zima)).toBe("denne o 4:00");
    expect(cronHuman("0 3 * * *", leto)).toBe("denne o 5:00");
    expect(cronHuman("30 4 * * 1-5", zima)).toBe("v pracovné dni o 5:30");
    expect(cronHuman("0 4,5 * * 1-5", zima)).toBe("v pracovné dni o 5:00 a 6:00");
  });
  it("hodinové, minútové a neznáme zápisy", () => {
    expect(cronHuman("* * * * *", zima)).toBe("každú minútu");
    expect(cronHuman("7 * * * *", zima)).toBe("každú hodinu (7. minúta)");
    expect(cronHuman("*/5 * * * *", zima)).toBe("každých 5 minút"); // 1.1.31 (prieskum K6)
    expect(cronHuman("0 23 * * 1-5", zima)).toBe("0 23 * * 1-5"); // v Bratislave už ďalší deň
    expect(cronHuman("0 3 1 * *", zima)).toBe("0 3 1 * *");
  });
});
