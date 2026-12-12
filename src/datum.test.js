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
