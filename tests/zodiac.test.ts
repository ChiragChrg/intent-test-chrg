import { describe, expect, it } from "vitest";

import { formatDate, parseDate, sunSign } from "../src/shared/zodiac";

const boundaries: [string, string, string][] = [
  // [last day of sign, first day of next sign, next sign]
  ["2000-01-19", "2000-01-20", "Aquarius"],
  ["2000-02-18", "2000-02-19", "Pisces"],
  ["2000-03-20", "2000-03-21", "Aries"],
  ["2000-04-19", "2000-04-20", "Taurus"],
  ["2000-05-20", "2000-05-21", "Gemini"],
  ["2000-06-20", "2000-06-21", "Cancer"],
  ["2000-07-22", "2000-07-23", "Leo"],
  ["2000-08-22", "2000-08-23", "Virgo"],
  ["2000-09-22", "2000-09-23", "Libra"],
  ["2000-10-22", "2000-10-23", "Scorpio"],
  ["2000-11-21", "2000-11-22", "Sagittarius"],
  ["2000-12-21", "2000-12-22", "Capricorn"],
];

describe("sunSign", () => {
  it.each(boundaries)("changes between %s and %s to %s", (before, after, next) => {
    expect(sunSign(before)?.name).not.toBe(next);
    expect(sunSign(after)?.name).toBe(next);
  });

  it("covers the turn of the year as Capricorn", () => {
    expect(sunSign("1999-12-31")?.name).toBe("Capricorn");
    expect(sunSign("2000-01-01")?.name).toBe("Capricorn");
  });

  it("handles a leap-day birthday", () => {
    expect(sunSign("2000-02-29")?.name).toBe("Pisces");
  });

  it("gives Leo for 14 Aug 1996", () => {
    expect(sunSign("1996-08-14")?.name).toBe("Leo");
  });

  it("rejects dates that do not exist", () => {
    expect(sunSign("2001-02-29")).toBeNull();
    expect(sunSign("2000-13-01")).toBeNull();
    expect(sunSign("not a date")).toBeNull();
    expect(parseDate("")).toBeNull();
  });
});

describe("formatDate", () => {
  it("writes day, short month and year", () => {
    expect(formatDate("1996-08-14")).toBe("14 Aug 1996");
  });
});
