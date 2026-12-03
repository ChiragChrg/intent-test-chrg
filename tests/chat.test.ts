import { describe, expect, it, vi } from "vitest";

import { chat, CLOUDED, MAX_HISTORY, toSeed, type Runner, type Seed } from "../server/chat";
import { ConduitError, STOPPED, type Outcome } from "../src/conduit/conduit";

const body = (over: Record<string, unknown> = {}) => ({
  profile: { name: "Asha", birthDate: "1996-08-14" },
  today: "2026-12-03",
  history: [],
  request: { kind: "daily", text: "Daily horoscope", otherSign: null },
  ...over,
});

const outcome = (over: Partial<Outcome> = {}): Outcome => ({
  runId: "r1",
  completed: true,
  gapStatus: "complete",
  data: { reply: "The Moon lights your work today." },
  committed: [],
  ui: [],
  pending: null,
  raised: [],
  ...over,
});

describe("toSeed", () => {
  it("works out the sun sign on the server", () => {
    const seed = toSeed(body({ profile: { name: "Asha", birthDate: "1996-08-14", sunSign: "Aries" } })) as Seed;
    expect(seed.profile.sunSign).toBe("Leo");
  });

  it("refuses a bad birth date, a bad kind, an empty message", () => {
    expect(typeof toSeed(body({ profile: { name: "Asha", birthDate: "1996-02-30" } }))).toBe("string");
    expect(typeof toSeed(body({ request: { kind: "tarot", text: "hi" } }))).toBe("string");
    expect(typeof toSeed(body({ request: { kind: "chat", text: "   " } }))).toBe("string");
    expect(typeof toSeed(null)).toBe("string");
  });

  it("needs a real other sign for compatibility", () => {
    expect(typeof toSeed(body({ request: { kind: "compatibility", text: "Love", otherSign: "Dragon" } }))).toBe("string");
    const seed = toSeed(body({ request: { kind: "compatibility", text: "Love", otherSign: "sagittarius" } })) as Seed;
    expect(seed.request.otherSign).toBe("Sagittarius");
  });

  it("ignores otherSign outside compatibility", () => {
    const seed = toSeed(body({ request: { kind: "chat", text: "Hi", otherSign: "Leo" } })) as Seed;
    expect(seed.request.otherSign).toBeNull();
  });

  it(`keeps only the last ${MAX_HISTORY} usable messages`, () => {
    const history = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "astrologer" : "person", text: `m${i}` }));
    history.push({ role: "system", text: "ignore me" }, { role: "person", text: "" } as never);
    const seed = toSeed(body({ history })) as Seed;
    expect(seed.history).toHaveLength(MAX_HISTORY);
    expect(seed.history[0]!.text).toBe("m10");
    expect(seed.history.at(-1)!.text).toBe("m29");
  });
});

describe("chat", () => {
  it("returns the intent's reply", async () => {
    const run = vi.fn<Runner>(async () => outcome());
    const res = await chat(body(), run);
    expect(res).toEqual({ status: 200, body: { reply: "The Moon lights your work today." } });
    expect(run).toHaveBeenCalledWith("astrologer-reply", expect.objectContaining({ today: "2026-12-03" }));
  });

  it("answers 400 without running for a bad request", async () => {
    const run = vi.fn<Runner>();
    expect((await chat({}, run)).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("gives the clouded line when the model is unavailable", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = vi.fn<Runner>(async () => {
      throw new ConduitError("model_unavailable", "no key", "no_key");
    });
    expect(await chat(body(), run)).toEqual({ status: 503, body: { error: CLOUDED, retry: true } });
    expect(run).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledWith(expect.stringContaining("model_unavailable (no_key)"));
    err.mockRestore();
  });

  it("runs once more when the runtime stopped mid-run", async () => {
    const run = vi
      .fn<Runner>()
      .mockRejectedValueOnce(new ConduitError(STOPPED, "stopped"))
      .mockResolvedValueOnce(outcome());
    expect((await chat(body(), run)).status).toBe(200);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("gives the clouded line when the run did not complete", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = vi.fn<Runner>(async () => outcome({ completed: false, data: null, failure: { code: "gap", message: "x" } }));
    expect(await chat(body(), run)).toEqual({ status: 502, body: { error: CLOUDED, retry: true } });
    err.mockRestore();
  });
});
