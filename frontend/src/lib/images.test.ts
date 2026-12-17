import { expect, it } from "vitest";
import { imageSrc } from "./images";

it("never points the browser at another site", () => {
  expect(imageSrc("https://books.google.com/a?b=1&c=2")).toBe("/api/v1/images?url=https%3A%2F%2Fbooks.google.com%2Fa%3Fb%3D1%26c%3D2");
  expect(imageSrc("/api/v1/uploads/avatars/x.png")).toBe("/api/v1/uploads/avatars/x.png");
  for (const u of [undefined, null, "", "https://evil.test/a.png", "https://books.google.com.evil.test/a", "http://books.google.com/a"]) expect(imageSrc(u)).toBeUndefined();
});
