import { formatDate, sunSign } from "../shared/zodiac";
import type { Profile } from "../storage";

export function Header({ profile, onChange }: { profile?: Profile; onChange?: () => void }) {
  const sign = profile ? sunSign(profile.birthDate) : null;
  return (
    <header>
      <div className="logo" aria-hidden>☾</div>
      <div>
        <b>Astrologer</b>
        <div className="sub">{profile ? `Reading for ${profile.name}` : "Your personal star guide"}</div>
      </div>
      {profile && sign && (
        <>
          <span className="sign">
            {sign.symbol} {sign.name} · {formatDate(profile.birthDate)}
          </span>
          {onChange && (
            <button className="reset" onClick={onChange}>
              Change
            </button>
          )}
        </>
      )}
    </header>
  );
}
