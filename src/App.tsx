import { useState } from "react";

import { Chat } from "./components/Chat";
import { Welcome } from "./components/Welcome";
import { sunSign } from "./shared/zodiac";
import { clear, load, type Profile, type Saved } from "./storage";

function greeting(profile: Profile): string {
  const sign = sunSign(profile.birthDate)!;
  return `Welcome, ${profile.name}. The Sun was in ${sign.name} when you arrived — ${sign.trait}. What would you like the stars to tell you today?`;
}

export function App() {
  const [saved, setSaved] = useState<Saved | null>(() => load());

  if (!saved) {
    return (
      <Welcome
        onBegin={(profile) => setSaved({ profile, messages: [{ role: "astrologer", text: greeting(profile) }] })}
      />
    );
  }
  return (
    <Chat
      key={`${saved.profile.name}|${saved.profile.birthDate}`}
      initial={saved}
      onChange={() => {
        clear();
        setSaved(null);
      }}
    />
  );
}
