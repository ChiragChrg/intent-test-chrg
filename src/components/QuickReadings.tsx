import type { Kind } from "../api";

export const QUICK: { kind: Exclude<Kind, "chat">; label: string }[] = [
  { kind: "daily", label: "Daily horoscope" },
  { kind: "weekly", label: "Weekly horoscope" },
  { kind: "compatibility", label: "Love compatibility" },
  { kind: "personality", label: "My personality" },
];

export function QuickReadings({ disabled, onPick }: { disabled: boolean; onPick: (q: (typeof QUICK)[number]) => void }) {
  return (
    <div className="chips">
      {QUICK.map((q) => (
        <button key={q.kind} className="chip" disabled={disabled} onClick={() => onPick(q)}>
          {q.label}
        </button>
      ))}
    </div>
  );
}
