import { describe, expect, it } from "vitest";

import { clear, load, loadTheme, save, saveTheme } from "../src/storage";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

describe("storage", () => {
  it("restores what was saved", () => {
    const s = memory();
    const data = { profile: { name: "Asha", birthDate: "1996-08-14" }, messages: [{ role: "astrologer" as const, text: "Welcome" }] };
    save(data, s);
    expect(load(s)).toEqual(data);
  });

  it("is empty after clear", () => {
    const s = memory();
    save({ profile: { name: "Asha", birthDate: "1996-08-14" }, messages: [] }, s);
    clear(s);
    expect(load(s)).toBeNull();
  });

  it("drops unreadable data instead of failing", () => {
    const s = memory();
    s.setItem("astrologer-v2", "{not json");
    expect(load(s)).toBeNull();
    expect(s.raw.size).toBe(0);
    s.setItem("astrologer-v2", JSON.stringify({ profile: { name: "A", birthDate: "1996-02-30" } }));
    expect(load(s)).toBeNull();
  });

  it("remembers the theme and keeps it when the profile is cleared", () => {
    const s = memory();
    expect(loadTheme(s)).toBeNull();
    saveTheme("light", s);
    clear(s);
    expect(loadTheme(s)).toBe("light");
    s.setItem("astrologer-v2-theme", "purple");
    expect(loadTheme(s)).toBeNull();
  });

  it("skips malformed messages", () => {
    const s = memory();
    s.setItem("astrologer-v2", JSON.stringify({ profile: { name: "A", birthDate: "1996-08-14" }, messages: [{ role: "x", text: "a" }, { role: "person", text: "hi" }, null] }));
    expect(load(s)?.messages).toEqual([{ role: "person", text: "hi" }]);
  });
});
