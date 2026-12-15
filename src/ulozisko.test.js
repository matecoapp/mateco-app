import { describe, it, expect } from "vitest";
import { createStorageSigner } from "./ulozisko.js";

const B = "http://sb.test";
const P = `${B}/storage/v1/object/public/`;
function fake(fail = new Set()) {
  const calls = [];
  return {
    calls,
    storage: { from: (bucket) => ({ createSignedUrls: async (paths, ttl) => {
      calls.push({ bucket, paths, ttl });
      return { data: paths.map((p) => ({ path: p, signedUrl: fail.has(p) ? null : `${B}/storage/v1/object/sign/${bucket}/${p}?token=t&x=1` })) };
    } }) },
  };
}

describe("súkromné úložisko — podpísané odkazy", () => {
  it("z verejnej URL odvodí bucket a cestu, cudzie a mimo bucketov nie", () => {
    const s = createStorageSigner(fake(), B + "/");
    expect(s.parse(`${P}inspections/STR_1/Z_2026-12-15/1.jpg`)).toEqual({ bucket: "inspections", path: "STR_1/Z_2026-12-15/1.jpg" });
    expect(s.parse(`${P}supplier-docs/a%20b.pdf`)).toEqual({ bucket: "supplier-docs", path: "a b.pdf" });
    expect(s.parse(`${P}iny/x.jpg`)).toBe(null);
    expect(s.parse(`${P}inspections/../protocols/x.png`)).toBe(null);
    expect(s.parse("https://cudzi.sk/storage/v1/object/public/inspections/x.jpg")).toBe(null);
    expect(s.parse("data:image/png;base64,AAAA")).toBe(null);
  });
  it("dávka: jedna požiadavka na bucket, cache, pri chybe pôvodný odkaz", async () => {
    const f = fake(new Set(["zly.jpg"]));
    const s = createStorageSigner(f, B);
    const [a, b, c, d] = await Promise.all([s.signedUrl(`${P}inspections/a.jpg`), s.signedUrl(`${P}inspections/b.jpg`), s.signedUrl(`${P}protocols/podpisy/c.png`), s.signedUrl(`${P}inspections/zly.jpg`)]);
    expect(a).toContain("/object/sign/inspections/a.jpg?token=");
    expect(b).toContain("/object/sign/inspections/b.jpg?token=");
    expect(c).toContain("/object/sign/protocols/podpisy/c.png");
    expect(d).toBe(`${P}inspections/zly.jpg`);
    expect(f.calls.map((x) => x.bucket).sort()).toEqual(["inspections", "protocols"]);
    expect(f.calls[0].ttl).toBe(3600);
    await s.signedUrl(`${P}inspections/a.jpg`);
    expect(f.calls.length).toBe(2); // z cache
    expect(await s.signedUrl("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
  });
  it("HTML tlače: odkazy do úložiska sa vymenia (& ako &amp;), ostatné ostanú", async () => {
    const s = createStorageSigner(fake(), B);
    const html = `<img src="${P}protocols/podpisy/abc.png" class="sigimg"><img src="data:image/png;base64,AA"><a href="https://iny.sk/x">x</a>`;
    const out = await s.signHtml(html);
    expect(out).toContain(`src="${B}/storage/v1/object/sign/protocols/podpisy/abc.png?token=t&amp;x=1"`);
    expect(out).toContain('src="data:image/png;base64,AA"');
    expect(out).toContain('href="https://iny.sk/x"');
    expect(out).not.toContain("/object/public/");
  });
});
