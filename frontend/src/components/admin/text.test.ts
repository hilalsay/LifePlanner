import { describe, expect, it } from "vitest";
import { ADMIN_TEXT } from "./text";

const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();

describe("admin texts", () => {
  it("use the same placeholders in both languages", () => {
    for (const [key, [en, tr]] of Object.entries(ADMIN_TEXT)) {
      expect([key, tr.length > 0, vars(tr)]).toEqual([key, true, vars(en)]);
    }
  });
});
