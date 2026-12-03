// POST /api/chat: checks what the browser sent, works out the sun sign itself, trims the history and
// runs the astrologer-reply intent. A failed run becomes a short line in the astrologer's words.
import { ConduitError, STOPPED, type Outcome } from "../src/conduit/conduit.js";
import { parseDate, signByName, sunSign } from "../src/shared/zodiac.js";

export const INTENT = "astrologer-reply";
export const MAX_HISTORY = 20;
const MAX_TEXT = 2000;
const KINDS = ["chat", "daily", "weekly", "compatibility", "personality"] as const;
export type Kind = (typeof KINDS)[number];

export type ChatMessage = { role: "person" | "astrologer"; text: string };

export type Seed = {
  profile: { name: string; birthDate: string; sunSign: string };
  today: string;
  history: ChatMessage[];
  request: { kind: Kind; text: string; otherSign: string | null };
};

/** Runs the intent; the server passes the shared client's run, tests pass a stub. */
export type Runner = (intent: string, seed: Seed) => Promise<Outcome>;

export type Reply = { status: number; body: { reply: string } | { error: string; retry?: boolean } };

export const CLOUDED = "The stars are clouded right now and I couldn't finish that reading.";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = MAX_TEXT): string | null =>
  typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : null;

/** The intent's seed, or the reason the request is not usable. */
export function toSeed(body: unknown): Seed | string {
  if (!isObj(body) || !isObj(body.profile) || !isObj(body.request)) return "profile and request are required";
  const name = str(body.profile.name, 80);
  const birthDate = typeof body.profile.birthDate === "string" ? body.profile.birthDate : "";
  const sign = sunSign(birthDate);
  if (!name || !sign) return "a name and a valid birth date are required";

  const today = typeof body.today === "string" && parseDate(body.today) ? body.today : null;
  if (!today) return "today must be a date, YYYY-MM-DD";

  const kind = body.request.kind;
  if (!KINDS.includes(kind as Kind)) return "unknown request kind";
  const text = str(body.request.text);
  if (!text) return "the message is empty or too long";
  let otherSign: string | null = null;
  if (kind === "compatibility") {
    const other = typeof body.request.otherSign === "string" ? signByName(body.request.otherSign) : undefined;
    if (!other) return "compatibility needs another sign";
    otherSign = other.name;
  }

  const raw = Array.isArray(body.history) ? body.history : [];
  const history: ChatMessage[] = raw
    .filter(isObj)
    .filter((m) => (m.role === "person" || m.role === "astrologer") && typeof m.text === "string" && m.text.trim() !== "")
    .map((m) => ({ role: m.role as ChatMessage["role"], text: String(m.text).slice(0, MAX_TEXT) }))
    .slice(-MAX_HISTORY);

  return {
    profile: { name, birthDate, sunSign: sign.name },
    today,
    history,
    request: { kind: kind as Kind, text, otherSign },
  };
}

function logFailure(err: unknown): void {
  if (err instanceof ConduitError) console.error(`conduit: ${err.code}${err.reason ? ` (${err.reason})` : ""}: ${err.message}`);
  else console.error("conduit:", err);
}

export async function chat(body: unknown, run: Runner): Promise<Reply> {
  const seed = toSeed(body);
  if (typeof seed === "string") return { status: 400, body: { error: seed } };

  let out: Outcome;
  try {
    try {
      out = await run(INTENT, seed);
    } catch (err) {
      // the runtime stopped mid-run and the client started it again: run once more
      if (err instanceof ConduitError && err.code === STOPPED) out = await run(INTENT, seed);
      else throw err;
    }
  } catch (err) {
    logFailure(err);
    return { status: 503, body: { error: CLOUDED, retry: true } };
  }

  const reply = out.completed ? out.data?.["reply"] : undefined;
  if (typeof reply !== "string" || reply.trim() === "") {
    console.error(`conduit: run ${out.runId} did not complete: ${out.failure?.code ?? out.gapStatus}: ${out.failure?.message ?? ""}`);
    return { status: 502, body: { error: CLOUDED, retry: true } };
  }
  return { status: 200, body: { reply: reply.trim() } };
}
