import type { Message, Profile } from "./storage";

export type Kind = "chat" | "daily" | "weekly" | "compatibility" | "personality";
export type Request = { kind: Kind; text: string; otherSign: string | null };

/** Today in the person's own time zone, YYYY-MM-DD. */
export function today(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The astrologer's reply, or an error with the line to show. */
export async function askAstrologer(profile: Profile, history: Message[], request: Request): Promise<{ reply: string } | { error: string }> {
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile, today: today(), history, request }),
    });
    const body = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
    if (res.ok && typeof body.reply === "string") return { reply: body.reply };
  } catch {
    // network down: same line as any other failure
  }
  return { error: "The stars are clouded right now and I couldn't finish that reading." };
}
