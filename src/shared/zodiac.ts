// Sun signs (tropical zodiac), worked out by the app from a birth date, never by the model.

export const SIGNS = [
  { name: "Aries", symbol: "♈", from: [3, 21], trait: "a spark that dares to go first" },
  { name: "Taurus", symbol: "♉", from: [4, 20], trait: "a steady heart that builds what lasts" },
  { name: "Gemini", symbol: "♊", from: [5, 21], trait: "a quick mind that loves every conversation" },
  { name: "Cancer", symbol: "♋", from: [6, 21], trait: "a tender soul that guards those it loves" },
  { name: "Leo", symbol: "♌", from: [7, 23], trait: "a heart that shines and leads" },
  { name: "Virgo", symbol: "♍", from: [8, 23], trait: "a careful eye that makes things whole" },
  { name: "Libra", symbol: "♎", from: [9, 23], trait: "a graceful spirit that seeks balance" },
  { name: "Scorpio", symbol: "♏", from: [10, 23], trait: "a deep current that feels everything" },
  { name: "Sagittarius", symbol: "♐", from: [11, 22], trait: "a free arrow aimed at the horizon" },
  { name: "Capricorn", symbol: "♑", from: [12, 22], trait: "a patient climber bound for the summit" },
  { name: "Aquarius", symbol: "♒", from: [1, 20], trait: "an original mind ahead of its time" },
  { name: "Pisces", symbol: "♓", from: [2, 19], trait: "a dreamer who swims in deep waters" },
] as const;

export type Sign = (typeof SIGNS)[number];
export type SignName = Sign["name"];

/** Parses YYYY-MM-DD into [year, month, day], or null when it is not a real calendar date. */
export function parseDate(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return [y, mo, d];
}

/** The sun sign for a birth date (YYYY-MM-DD), or null for an invalid date. */
export function sunSign(birthDate: string): Sign | null {
  const parsed = parseDate(birthDate);
  if (!parsed) return null;
  const [, month, day] = parsed;
  // Walk the signs backwards through the year: the last sign whose start is on or before the date.
  const ordered = [...SIGNS].sort((a, b) => a.from[0] - b.from[0] || a.from[1] - b.from[1]);
  let found: Sign = ordered[ordered.length - 1]!; // before 20 Jan: Capricorn
  for (const s of ordered) {
    if (month > s.from[0] || (month === s.from[0] && day >= s.from[1])) found = s;
  }
  return found;
}

export function signByName(name: string): Sign | undefined {
  return SIGNS.find((s) => s.name.toLowerCase() === name.toLowerCase());
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14 Aug 1996" for "1996-08-14". */
export function formatDate(iso: string): string {
  const p = parseDate(iso);
  return p ? `${p[2]} ${MONTHS[p[1] - 1]} ${p[0]}` : iso;
}
