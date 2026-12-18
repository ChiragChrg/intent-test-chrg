// Profile and chat, kept only in this browser.
import { sunSign } from "./shared/zodiac";

export type Profile = { name: string; birthDate: string };
export type Message = { role: "person" | "astrologer"; text: string };
export type Saved = { profile: Profile; messages: Message[] };

const KEY = "astrologer-v2";
type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const browser = (): KV | null => (typeof localStorage === "undefined" ? null : localStorage);

/** The saved profile and chat, or null when there is none or it is unreadable (then it is cleared). */
export function load(store: KV | null = browser()): Saved | null {
  const raw = store?.getItem(KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Saved>;
    const p = v.profile;
    if (!p || typeof p.name !== "string" || !p.name.trim() || typeof p.birthDate !== "string" || !sunSign(p.birthDate)) throw new Error("bad profile");
    const messages = (Array.isArray(v.messages) ? v.messages : []).filter(
      (m): m is Message => !!m && (m.role === "person" || m.role === "astrologer") && typeof m.text === "string",
    );
    return { profile: { name: p.name, birthDate: p.birthDate }, messages };
  } catch {
    store?.removeItem(KEY);
    return null;
  }
}

export function save(data: Saved, store: KV | null = browser()): void {
  try {
    store?.setItem(KEY, JSON.stringify(data));
  } catch {
    // storage full or blocked: the chat still works for this visit
  }
}

export type Theme = "light" | "dark";
const THEME_KEY = "astrologer-v2-theme";

/** The theme the person chose, or null when they never did (then the device setting applies). */
export function loadTheme(store: KV | null = browser()): Theme | null {
  const v = store?.getItem(THEME_KEY);
  return v === "light" || v === "dark" ? v : null;
}

export function saveTheme(theme: Theme, store: KV | null = browser()): void {
  try {
    store?.setItem(THEME_KEY, theme);
  } catch {
    // blocked storage: the theme still changes for this visit
  }
}

export function clear(store: KV | null = browser()): void {
  store?.removeItem(KEY);
}
