import { useEffect, useRef, useState } from "react";

import { askAstrologer, type Request } from "../api";
import type { SignName } from "../shared/zodiac";
import { save, type Message, type Saved } from "../storage";
import { Header } from "./Header";
import { QuickReadings } from "./QuickReadings";
import { SignPicker } from "./SignPicker";

const PICK_PROMPT = "With whom shall I weigh your stars?";

export function Chat({ initial, onChange }: { initial: Saved; onChange: () => void }) {
  const { profile } = initial;
  const [messages, setMessages] = useState<Message[]>(initial.messages);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  // The request that failed, with the history it was sent with, for Try again.
  const [failed, setFailed] = useState<{ error: string; request: Request; history: Message[] } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => save({ profile, messages }), [profile, messages]);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [messages, busy, failed, picking]);

  async function send(request: Request, history: Message[]) {
    setBusy(true);
    setFailed(null);
    const res = await askAstrologer(profile, history, request);
    setBusy(false);
    if ("reply" in res) setMessages((m) => [...m, { role: "astrologer", text: res.reply }]);
    else setFailed({ error: res.error, request, history });
  }

  function ask(request: Request) {
    const history = messages;
    setMessages([...history, { role: "person", text: request.text }]);
    void send(request, history);
  }

  function submit() {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setPicking(false);
    ask({ kind: "chat", text, otherSign: null });
  }

  function pickSign(sign: SignName) {
    setPicking(false);
    ask({ kind: "compatibility", text: `Love compatibility with ${sign}`, otherSign: sign });
  }

  return (
    <div className="page">
      <div className="app">
        <Header profile={profile} onChange={onChange} />
        <div className="msgs" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`m ${m.role === "person" ? "me" : "ai"}`}>
              {m.text}
            </div>
          ))}
          {picking && <SignPicker disabled={busy} onPick={pickSign} />}
          {busy && <div className="typing">The astrologer is reading the stars…</div>}
          {failed && !busy && (
            <div className="err">
              {failed.error}{" "}
              <button onClick={() => void send(failed.request, failed.history)}>Try again</button>
            </div>
          )}
          <div ref={end} />
        </div>
        {!picking && (
          <QuickReadings
            disabled={busy}
            onPick={(q) => {
              if (q.kind === "compatibility") {
                setFailed(null);
                setMessages((m) => [...m, { role: "astrologer", text: PICK_PROMPT }]);
                setPicking(true);
              } else {
                ask({ kind: q.kind, text: q.label, otherSign: null });
              }
            }}
          />
        )}
        <form
          className="input"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            value={draft}
            maxLength={2000}
            placeholder="Ask the stars anything…"
            aria-label="Your message"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="btn" type="submit" disabled={busy || draft.trim() === ""}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
