import { describe, expect, it } from "vitest";
import { translations } from "./i18n";

const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();

describe("calendar import texts", () => {
  const keys = (l: "en" | "tr") => Object.keys(translations[l]).filter((k) => k.startsWith("ics.")).sort();
  it("exist in both languages with the same placeholders", () => {
    expect(keys("en").length).toBeGreaterThan(40);
    expect(keys("tr")).toEqual(keys("en"));
    for (const k of keys("en")) expect([k, vars(translations.tr[k])]).toEqual([k, vars(translations.en[k])]);
  });
});
