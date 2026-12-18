import { useState } from "react";

import { formatDate, sunSign } from "../shared/zodiac";
import { saveTheme, type Profile, type Theme } from "../storage";

const svg = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const SPARKLE = "M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z";

const currentTheme = (): Theme => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");

export function Header({ profile, onChange }: { profile?: Profile; onChange?: () => void }) {
  const sign = profile ? sunSign(profile.birthDate) : null;
  const [theme, setTheme] = useState<Theme>(currentTheme);

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    saveTheme(next);
    setTheme(next);
  };

  return (
    <header>
      <div className="logo" aria-hidden>
        <svg {...svg}>
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
        <svg className="star" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d={SPARKLE} />
        </svg>
      </div>
      <div className="title">
        <b>Astrologer</b>
        <div className="sub">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d={SPARKLE} />
          </svg>
          {profile ? `Reading for ${profile.name}` : "Your personal star guide"}
        </div>
      </div>
      <div className="actions">
        {profile && sign && <span className="sign">{sign.symbol} {sign.name} · {formatDate(profile.birthDate)}</span>}
        <button className="icon-btn" type="button" onClick={toggleTheme} aria-label="Switch light or dark theme" title="Light / dark">
          {theme === "dark" ? (
            <svg {...svg}>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          ) : (
            <svg {...svg}>
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
        <span className="icon-btn" role="img" tabIndex={0} aria-label="Saved only in this browser" title="Saved only in this browser">
          <svg {...svg}>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </span>
        {profile && onChange && (
          <button className="icon-btn" type="button" onClick={onChange} aria-label="Change birth details" title="Change">
            <svg {...svg}>
              <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" />
            </svg>
          </button>
        )}
      </div>
    </header>
  );
}
