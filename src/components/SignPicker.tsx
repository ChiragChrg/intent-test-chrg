import { SIGNS, type SignName } from "../shared/zodiac";

export function SignPicker({ disabled, onPick }: { disabled: boolean; onPick: (sign: SignName) => void }) {
  return (
    <div className="pick">
      {SIGNS.map((s) => (
        <button key={s.name} className="chip" disabled={disabled} onClick={() => onPick(s.name)}>
          {s.symbol} {s.name}
        </button>
      ))}
    </div>
  );
}
