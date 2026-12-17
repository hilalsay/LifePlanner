import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { splitLinks } from "./links";
import { legalTr } from "./tr";
import { legalEn } from "./en";
import { CONTACT_URL, CONTROLLER } from "./meta";
import { LEGAL_IDS, LEGAL_PATHS } from "./types";
import { translations } from "../i18n";

const all = { tr: JSON.stringify(legalTr), en: JSON.stringify(legalEn) };

describe("legal texts", () => {
  it("have no blanks, vague words or claims of compliance", () => {
    for (const s of Object.values(all)) expect(s).not.toMatch(/\[(\.\.\.|…)\]|undefined|TODO|uyumludur|compliant/i);
    expect(all.tr).not.toMatch(/(?<!\p{L})(gibi|vb\.|vs\.)(?!\p{L})|ileride başka/iu);
    expect(all.en).not.toMatch(/\betc\b|such as/i);
  });
  it("say the same things in both languages", () => {
    for (const id of LEGAL_IDS) {
      const shape = (d: typeof legalTr.notice) => d.sections.map((s) => s.body.map((b) =>
        typeof b === "string" ? "text" : "rows" in b ? b.rows.map((r) => r.length) : b.list.length));
      expect(shape(legalEn[id])).toEqual(shape(legalTr[id]));
    }
    for (const d of [legalTr, legalEn]) for (const x of Object.values(d)) for (const s of x.sections) for (const b of s.body) {
      if (typeof b === "object" && "rows" in b) for (const r of b.rows) expect(r.length).toBe(b.head.length);
    }
  });
  it("offer a way to reach the controller", () => {
    for (const s of Object.values(all)) expect(s).toContain(CONTROLLER.email || CONTACT_URL);
  });
  it("only link to pages that exist", () => {
    const paths = Object.values(LEGAL_PATHS);
    for (const s of Object.values(all)) for (const m of s.matchAll(/\]\((\/[^)]*)\)/g)) expect(paths).toContain(m[1]);
  });
  it("name the settings as the app does", () => {
    for (const [doc, lang] of [[all.tr, "tr"], [all.en, "en"]] as const) {
      for (const k of ["settings.account", "settings.exportData", "settings.deleteAccount", "settings.ai", "settings.health", "health.withdraw"]) {
        expect([k, doc.includes(translations[lang][k])]).toEqual([k, true]);
      }
    }
  });
  it("list every storage key the app uses", () => {
    const src = new URL("../../", import.meta.url);
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes("legal/") && existsSync(new URL(f, src)));
    const keys = new Set<string>();
    for (const f of files) {
      const code = readFileSync(new URL(f, src), "utf8");
      for (const m of code.matchAll(/(?:local|session)Storage\.\w+\(\s*"([^"]+)"/g)) keys.add(m[1]);
      for (const m of code.matchAll(/`(lp-[a-z-]+-)\$\{/g)) keys.add(m[1]);
    }
    expect(keys.size).toBeGreaterThan(4);
    for (const k of keys) for (const s of Object.values(all)) expect([k, s.includes(k)]).toEqual([k, true]);
  });
  it("match the texts of the app in both languages", () => {
    const keys = (l: "en" | "tr") => Object.keys(translations[l]).filter((k) => /^(legal|notice|health|ai|settings|auth)\./.test(k)).sort();
    expect(keys("tr")).toEqual(keys("en"));
  });
});

describe("splitLinks", () => {
  it("makes links of app pages, https and mailto only", () => {
    expect(splitLinks("Oku: [metin](/aydinlatma).")).toEqual([{ text: "Oku: " }, { text: "metin", href: "/aydinlatma" }, { text: "." }]);
    for (const bad of ["[x](javascript:alert(1))", "[x](//evil.test)", "[x](http://evil.test)"]) expect(splitLinks(bad)).toEqual([{ text: bad }]);
  });
});
