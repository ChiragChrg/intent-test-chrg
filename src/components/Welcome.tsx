import { useState } from "react";

import { sunSign } from "../shared/zodiac";
import type { Profile } from "../storage";
import { today } from "../api";
import { Header } from "./Header";

export function Welcome({ onBegin }: { onBegin: (profile: Profile) => void }) {
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const sign = birthDate && birthDate <= today() ? sunSign(birthDate) : null;
  const ready = name.trim() !== "" && sign !== null;

  return (
    <div className="page">
      <div className="app">
        <Header />
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) onBegin({ name: name.trim(), birthDate });
          }}
        >
          <h2>Welcome, traveller of the stars</h2>
          <p>Share your name and birth date, and I will read the sky for you.</p>
          <div>
            <label htmlFor="name">Your name</label>
            <input id="name" className="field" value={name} maxLength={80} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="birth">Birth date</label>
            <input id="birth" className="field" type="date" value={birthDate} max={today()} onChange={(e) => setBirthDate(e.target.value)} />
          </div>
          <div className="found" aria-live="polite">
            {sign ? `Your sun sign: ${sign.symbol} ${sign.name}` : ""}
          </div>
          <button className="btn" type="submit" disabled={!ready}>
            Begin my reading
          </button>
          <p className="note">Saved only in this browser.</p>
        </form>
      </div>
    </div>
  );
}
