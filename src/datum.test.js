import { describe, it, expect } from "vitest";
import { _testF3 } from "./App.jsx";
const { parseSkDate } = _testF3;
describe("parseSkDate (1.1.28 F3 — spoločný výber dátumu)", () => {
  it("D. M. RRRR aj bez medzier", () => {
    expect(parseSkDate("9. 12. 2026")).toBe("2026-12-09");
    expect(parseSkDate("9.12.2026")).toBe("2026-12-09");
    expect(parseSkDate(" 1. 1. 2027 ")).toBe("2027-01-01");
  });
  it("ISO ostáva", () => expect(parseSkDate("2026-12-09")).toBe("2026-12-09"));
  it("neplatné dátumy", () => {
    expect(parseSkDate("31. 2. 2026")).toBe(null);
    expect(parseSkDate("12/09/2026")).toBe(null);
    expect(parseSkDate("2026-02-30")).toBe(null);
    expect(parseSkDate("")).toBe(null);
  });
});
describe("parseSkDate 1.1.30 F-05: dvojciferný rok pri odchode z poľa, nezmyselný rok", () => {
  it("dvojciferný rok len so short", () => {
    expect(parseSkDate("24.12.26")).toBe(null); // počas písania sa nič nezapíše
    expect(parseSkDate("24.12.26", true)).toBe("2026-12-24");
    expect(parseSkDate("31. 12. 99", true)).toBe("1999-12-31");
    expect(parseSkDate("24.12.2026.", true)).toBe("2026-12-24");
  });
  it("rok mimo 1900–2100 neplatný", () => {
    expect(parseSkDate("1.1.2207")).toBe(null);
    expect(parseSkDate("1.1.2207", true)).toBe(null);
    expect(parseSkDate("2207-01-01")).toBe(null);
    expect(parseSkDate("31.12.2099")).toBe("2099-12-31");
  });
});
