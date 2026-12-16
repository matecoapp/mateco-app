// 1.1.31: brána po prihlásení (overovacia aplikácia, dočasné heslo) a záznam v Audit logu.
import { describe, it, expect } from "vitest";
import { _testPrihlasenie, _testAdmin } from "./App.jsx";

const { gateFromStatus, jwtAal } = _testPrihlasenie;
const st = (o) => ({ offer: false, required: false, hasFactor: false, mustChangePassword: false, ...o });

describe("brána po prihlásení", () => {
  it("pred zavedením nič, počas ponuky ponuka (Neskôr platí do konca dňa)", () => {
    expect(gateFromStatus(st({}), false, false)).toBe("ok");
    expect(gateFromStatus(st({ offer: true }), false, false)).toBe("offer");
    expect(gateFromStatus(st({ offer: true }), false, true)).toBe("ok");
  });
  it("po termíne povinné nastavenie, Neskôr neplatí", () => {
    expect(gateFromStatus(st({ offer: true, required: true }), false, true)).toBe("enroll");
  });
  it("s aplikáciou: aal1 → kód, aal2 → platforma", () => {
    expect(gateFromStatus(st({ hasFactor: true }), false, false)).toBe("verify");
    expect(gateFromStatus(st({ hasFactor: true, required: true }), true, false)).toBe("ok");
  });
  it("dočasné heslo: s aplikáciou najprv kód, inak hneď zmena hesla; potom nastavenie", () => {
    expect(gateFromStatus(st({ hasFactor: true, mustChangePassword: true }), false, false)).toBe("verify");
    expect(gateFromStatus(st({ hasFactor: true, mustChangePassword: true }), true, false)).toBe("password");
    expect(gateFromStatus(st({ mustChangePassword: true, required: true }), false, false)).toBe("password");
    expect(gateFromStatus(st({ required: true }), false, false)).toBe("enroll");
  });
  it("aal z tokenu (base64url)", () => {
    const tok = (o) => "x." + btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + ".y";
    expect(jwtAal(tok({ aal: "aal2", n: "??>" }))).toBe("aal2");
    expect(jwtAal(tok({ sub: "a" }))).toBe(null);
    expect(jwtAal("zly")).toBe(null);
  });
});

describe("audit log — prihlásenie", () => {
  it("dočasné heslo / zrušená aplikácia ako poznámka", () => {
    const e = { action: "update", table_name: "prihlasenie", new_data: { _note: "Zrušená overovacia aplikácia", name: "Tomáš" } };
    expect(_testAdmin.auditChange(e, null, {})).toBe("Zrušená overovacia aplikácia");
  });
});
