// Runs every case in tests/intents/<intent>/cases.json on a scripted model (no key, no cost)
// and checks that each run completes with the scripted reply.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), "conduit-scripted-"));
let failed = 0;

for (const intent of readdirSync(here, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const cases = JSON.parse(readFileSync(join(here, intent, "cases.json"), "utf8"));
  for (const c of cases) {
    const seed = join(tmp, `${intent}-${c.name}-seed.json`);
    const turns = join(tmp, `${intent}-${c.name}-turns.json`);
    writeFileSync(seed, JSON.stringify(c.seed));
    writeFileSync(turns, JSON.stringify(c.turns));
    let out;
    try {
      out = JSON.parse(execFileSync("conduit", ["run", "--scripted", intent, "--seed", seed, "--script", turns, "--json"], { encoding: "utf8", shell: process.platform === "win32" }));
    } catch (err) {
      out = { ok: false, error: String(err.stdout || err.message) };
    }
    const got = out.outcome?.data?.reply;
    const ok = out.ok && out.outcome?.completed && got === c.turns.claims.reply;
    if (!ok) failed++;
    console.log(`${ok ? "pass" : "FAIL"}  ${intent} / ${c.name}${ok ? "" : `\n      ${JSON.stringify(out).slice(0, 400)}`}`);
  }
}

process.exit(failed ? 1 : 0);
