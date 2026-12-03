// Written by conduit setup (runtime 1.0.0-alpha.1). Do not edit: setup rewrites it.
// Runs this project's intents with the conduit runtime: start one client, run intents, answer local tools and questions,
// close it when the app stops. It starts `conduit serve` as a child process and speaks protocol v1 (JSON lines on
// stdin/stdout); if the runtime stops it is started again with backoff (1 s up to 30 s; after 5 failures in a row the
// client gives up). Node only, no dependencies.
//
// Written by `conduit setup` and versioned with the runtime: do not edit it, setup rewrites it.

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";

const PROTOCOL = 1;
const MAX_FRAME = 16 * 1024 * 1024;
const MAX_RESTARTS = 5;
const HEALTHY_AFTER_MS = 60_000;
const TOOL_TIMEOUT_MS = 110_000; // the runtime gives up on a local tool after 120 s

/**
 * A refusal the runtime sent (code: intent_not_found, invalid_seed, model_unavailable, …), or the client's own. `message` is
 * for the developer's log, not the app's own people (show them a short line in the app's words, with a way to try again).
 */
export class ConduitError extends Error {
  readonly code: string;
  /**
   * Why, where a code has several causes. model_unavailable: `no_key` (no key saved for the model's provider),
   * `keychain_unreachable` (Intent Workspace's keychain did not answer), `workspace_not_found` (Intent Workspace was never
   * opened on this computer, or moved since), `provider_unsupported` (not an OpenAI or Anthropic model). Absent from older
   * runtimes.
   */
  readonly reason?: string;
  constructor(code: string, message: string, reason?: string) {
    super(message);
    this.name = "ConduitError";
    this.code = code;
    if (reason !== undefined) this.reason = reason;
  }
}

/** The runtime stopped while the run was going; its in-memory state is gone. Run it again. */
export const STOPPED = "stopped";
/** The client was closed. */
export const CLOSED = "closed";

export interface Options {
  /** The folder holding conduit/runtime.lock. Default: the nearest such folder at or above the working directory. */
  project?: string;
  /** Starts the runtime (the binary, then any leading arguments). Default: findRuntime(project). */
  command?: string[];
  /** Added after `serve --project <dir>`. */
  args?: string[];
  /** The runtime's environment (model keys come from here). Default: this process's environment. */
  env?: Record<string, string | undefined>;
  /** The runtime's log lines (its stderr). Default: dropped. */
  log?: (line: string) => void;
}

export interface Intent {
  id: string;
  version: number;
  /** "ready", "draft" (a local draft) or "disabled" (reason says why). */
  status: "ready" | "draft" | "disabled";
  reason?: string[];
}

/** A widget a run emitted. A pending one (mode "collect") is a question: draw it from conduit/widgets/<ui>.json, answer with resume. */
export interface Widget {
  invocationId: string;
  ui: string;
  mode: "collect" | "view";
  payload: unknown;
}

export interface Outcome {
  /** Names the run for resume and abort. */
  runId: string;
  completed: boolean;
  gapStatus: string;
  /** Claim ref → value once completed, else null. */
  data: Record<string, unknown> | null;
  committed: { ref: string; revision: number }[];
  ui: Widget[];
  pending: Widget | null;
  raised: { intentId: string; reason: string }[];
  /** The sentence to show when the run did not complete (absent when it did, or when it waits for an answer). */
  failure?: { code: string; message: string };
  usage?: unknown;
}

/** Answers a local tool (`FROM tools.local IMPORT …`). A thrown error is told to the model as the tool's error. */
export type ToolHandler = (args: unknown, signal: AbortSignal) => unknown;

export interface RunOptions {
  tools?: Record<string, ToolHandler>;
  onEvent?: (event: { kind: string } & Record<string, unknown>) => void;
  /** Never pause to ask (there is nobody to answer). */
  noUserResponse?: boolean;
  /** Override the run's model ("provider/model"). */
  model?: string;
  /** Aborts the run. */
  signal?: AbortSignal;
}

interface Frame {
  type: string;
  id?: string;
  callId?: string;
  name?: string;
  args?: unknown;
  event?: { kind: string } & Record<string, unknown>;
  outcome?: Omit<Outcome, "runId">;
  intents?: Intent[];
  code?: string;
  reason?: string;
  message?: string;
}

interface Proc {
  child: ChildProcessWithoutNullStreams;
  ready: Promise<void>;
  markReady: () => void;
  done: Promise<void>;
  started: number;
}

type Waiter = (f: Frame | ConduitError) => void;

export class Client {
  private readonly project: string;
  private readonly command: string[];
  private readonly opts: Options;
  private cur: Proc | null = null;
  private known: Intent[] = [];
  private readonly runs = new Map<string, Waiter>();
  private closed = false;
  private gaveUp: ConduitError | null = null;
  private failures = 0;
  private seq = 0;
  private waitingForProc: (() => void)[] = [];
  private readonly onExit = () => this.cur?.child.kill();

  private constructor(project: string, command: string[], opts: Options) {
    this.project = project;
    this.command = command;
    this.opts = opts;
    process.once("exit", this.onExit);
  }

  /** Find the runtime, start it and wait until it is ready. */
  static async start(opts: Options = {}): Promise<Client> {
    const project = opts.project ?? findProject(process.cwd());
    const command = opts.command ?? [findRuntime(project)];
    const c = new Client(project, command, opts);
    const p = c.spawn();
    await Promise.race([
      p.ready,
      p.done.then(() => {
        throw new ConduitError("not_ready", "conduit: the runtime stopped before it was ready (see its log)");
      }),
    ]).catch(async (err: unknown) => {
      await c.close();
      throw err;
    });
    return c;
  }

  /** The intents the runtime holds, as it last said. */
  intents(): Intent[] {
    return [...this.known];
  }

  /** Run one intent to its end, or to a question (outcome.pending: answer it with resume). */
  run(intent: string, seed?: Record<string, unknown>, opts: RunOptions = {}): Promise<Outcome> {
    const id = `r${++this.seq}`;
    return this.leg(id, { type: "run", id, intent, ...(seed ? { seed } : {}), ...(opts.noUserResponse ? { noUserResponse: true } : {}), ...(opts.model ? { model: opts.model } : {}) }, opts);
  }

  /** Answer the question a run paused on, and continue it. */
  resume(runId: string, answer: unknown, opts: RunOptions = {}): Promise<Outcome> {
    return this.leg(runId, { type: "resume", id: runId, answer }, opts);
  }

  /** Stop a run (its run or resume then settles). */
  abort(runId: string): void {
    this.send({ type: "abort", id: runId });
  }

  /** Shut the runtime down and wait up to 5 s before killing it. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    process.removeListener("exit", this.onExit);
    for (const w of this.waitingForProc.splice(0)) w();
    const p = this.cur;
    if (p === null) return;
    this.send({ type: "shutdown" });
    p.child.stdin.end();
    const timer = setTimeout(() => p.child.kill(), 5_000);
    await p.done;
    clearTimeout(timer);
  }

  private async leg(id: string, msg: Record<string, unknown>, opts: RunOptions): Promise<Outcome> {
    await this.current();
    return new Promise<Outcome>((resolve, reject) => {
      const toolAborts = new AbortController();
      const finish = () => {
        this.runs.delete(id);
        toolAborts.abort();
        opts.signal?.removeEventListener("abort", onAbort);
      };
      const onAbort = () => this.abort(id);
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      this.runs.set(id, (f) => {
        if (f instanceof ConduitError) {
          finish();
          return reject(f);
        }
        switch (f.type) {
          case "event":
            if (f.event) opts.onEvent?.(f.event);
            return;
          case "tool.call":
            void this.answerTool(id, f, opts.tools ?? {}, toolAborts.signal);
            return;
          case "result":
            finish();
            return resolve({ ...(f.outcome as Omit<Outcome, "runId">), runId: id });
          case "error":
            finish();
            return reject(new ConduitError(f.code ?? "error", f.message ?? "the run failed", f.reason));
        }
      });
      if (!this.send(msg)) {
        finish();
        reject(new ConduitError(STOPPED, "conduit: the intent runtime stopped and the run was lost"));
      }
    });
  }

  private async answerTool(runId: string, f: Frame, tools: Record<string, ToolHandler>, signal: AbortSignal): Promise<void> {
    const reply: Record<string, unknown> = { type: "tool.result", id: runId, callId: f.callId };
    const handler = f.name !== undefined ? tools[f.name] : undefined;
    if (handler === undefined) {
      reply.error = { message: `this app has no handler for the tool ${f.name ?? "?"}` };
    } else {
      try {
        let timer: NodeJS.Timeout | undefined;
        const timeout = new Promise<never>((_, rej) => (timer = setTimeout(() => rej(new Error(`${f.name} did not answer in time`)), TOOL_TIMEOUT_MS)));
        reply.result = (await Promise.race([Promise.resolve(handler(f.args, signal)), timeout])) ?? null;
        clearTimeout(timer);
      } catch (err) {
        reply.error = { message: err instanceof Error ? err.message : String(err) };
      }
    }
    this.send(reply);
  }

  /** Wait for a ready runtime (through a restart), or fail with why there is none. */
  private async current(): Promise<Proc> {
    for (;;) {
      if (this.closed) throw new ConduitError(CLOSED, "conduit: the client is closed");
      if (this.gaveUp) throw this.gaveUp;
      const p = this.cur;
      if (p !== null) {
        let isReady = false;
        await Promise.race([p.ready.then(() => (isReady = true)), p.done]); // a runtime that dies before it is ready wakes us too
        if (isReady && this.cur === p) return p;
        if (this.cur === p) await p.done;
        continue;
      }
      await new Promise<void>((r) => this.waitingForProc.push(r));
    }
  }

  private send(v: unknown): boolean {
    const p = this.cur;
    if (p === null || p.child.stdin.destroyed) return false;
    const line = JSON.stringify(v);
    if (Buffer.byteLength(line) > MAX_FRAME) throw new ConduitError("frame_too_large", "conduit: a frame is larger than 16 MB: pass files as paths");
    p.child.stdin.write(line + "\n");
    return true;
  }

  private spawn(): Proc {
    const [bin, ...lead] = this.command;
    const child = spawn(bin!, [...lead, "serve", "--project", this.project, ...(this.opts.args ?? [])], {
      cwd: this.project,
      env: (this.opts.env ?? process.env) as NodeJS.ProcessEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let markReady!: () => void;
    const ready = new Promise<void>((r) => (markReady = r));
    const done = new Promise<void>((r) => child.once("close", () => r()));
    const p: Proc = { child, ready, markReady, done, started: Date.now() };
    child.on("error", (err) => this.opts.log?.(`conduit: ${err.message}`));
    child.stdin.on("error", () => undefined);
    this.cur = p;
    for (const w of this.waitingForProc.splice(0)) w();

    createInterface({ input: child.stderr, crlfDelay: Infinity }).on("line", (l) => this.opts.log?.(`conduit: ${l}`));
    createInterface({ input: child.stdout, crlfDelay: Infinity }).on("line", (line) => {
      let f: Frame;
      try {
        f = JSON.parse(line) as Frame;
      } catch {
        return;
      }
      if (f.type === "ready") {
        this.known = f.intents ?? [];
        p.markReady();
      } else if (f.id !== undefined) {
        this.runs.get(f.id)?.(f);
      } else if (f.type === "error") {
        this.opts.log?.(`conduit: ${f.code ?? "error"}: ${f.message ?? ""}`);
      }
    });
    void done.then(() => this.stopped(p));
    this.send({ type: "hello", protocol: PROTOCOL, client: "conduit-ts/1" });
    return p;
  }

  /** Fail the runs in flight and start the runtime again, unless the client is closing or has failed too often. */
  private stopped(p: Proc): void {
    if (this.cur !== p) return;
    this.cur = null;
    const lost = new ConduitError(STOPPED, "conduit: the intent runtime stopped and the run was lost");
    for (const w of [...this.runs.values()]) w(lost);
    if (this.closed) return;
    if (Date.now() - p.started >= HEALTHY_AFTER_MS) this.failures = 0;
    this.failures += 1;
    if (this.failures > MAX_RESTARTS) {
      this.gaveUp = new ConduitError("gave_up", `conduit: the runtime stopped ${this.failures} times in a row; giving up (see its log)`);
      for (const w of this.waitingForProc.splice(0)) w();
      return;
    }
    setTimeout(() => {
      if (!this.closed) this.spawn();
    }, backoff(this.failures));
  }
}

/** The wait before restart n: 1 s, 2 s, 4 s, … up to 30 s. */
export function backoff(n: number): number {
  return Math.min(30_000, 1000 * 2 ** (n - 1));
}

/** This machine's key in runtime.lock: windows-x64, linux-arm64, darwin-arm64, … */
export function platform(): string {
  const os = process.platform === "win32" ? "windows" : process.platform;
  return `${os}-${process.arch === "arm64" ? "arm64" : "x64"}`;
}

const exe = (name: string) => (process.platform === "win32" ? `${name}.exe` : name);

function findProject(from: string): string {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, "conduit", "runtime.lock"))) return dir;
    const up = dirname(dir);
    if (up === dir) throw new ConduitError("no_project", "conduit: no conduit/runtime.lock here or above: pass options.project");
    dir = up;
  }
}

function userCacheDir(): string {
  if (process.platform === "win32") return process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
  if (process.platform === "darwin") return join(homedir(), "Library", "Caches");
  return process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache");
}

/**
 * The runtime binary for project: $CONDUIT_RUNTIME, else conduit/bin/, else the machine cache Intent Workspace fills
 * (<user cache>/oriv/conduit/<version>/<first 12 of its sha256>/, or <version>/ itself), checked against the sha256
 * runtime.lock pins for this platform.
 */
export function findRuntime(project: string): string {
  if (process.env.CONDUIT_RUNTIME) return process.env.CONDUIT_RUNTIME;
  const lock = JSON.parse(readFileSync(join(project, "conduit", "runtime.lock"), "utf-8")) as { runtime?: string; binaries?: Record<string, { sha256?: string }> };
  const want = (lock.binaries?.[platform()]?.sha256 ?? "").toLowerCase();
  const own = [join(project, "conduit", "bin", exe(`conduit-${platform()}`)), join(project, "conduit", "bin", exe("conduit"))];
  const cache: string[] = [];
  if (lock.runtime) {
    const dir = join(userCacheDir(), "oriv", "conduit", lock.runtime);
    if (want.length >= 12) cache.push(join(dir, want.slice(0, 12), exe("conduit")));
    cache.push(join(dir, exe("conduit")));
    // other builds of this version (the app was rebuilt or updated since the lock was written): used when one matches
    try {
      for (const d of readdirSync(dir)) if (want.length < 12 || d !== want.slice(0, 12)) cache.push(join(dir, d, exe("conduit")));
    } catch {
      // no cache for this version
    }
  }
  const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
  for (const path of own) {
    if (!existsSync(path) || !statSync(path).isFile()) continue;
    if (want !== "" && sha(path) !== want) throw new ConduitError("integrity", `conduit: ${path} does not match the sha256 conduit/runtime.lock pins for ${platform()}`);
    return path;
  }
  let otherBuild = "";
  for (const path of cache) {
    if (!existsSync(path) || !statSync(path).isFile()) continue;
    if (want === "" || sha(path) === want) return path;
    otherBuild = path;
  }
  if (otherBuild !== "") {
    throw new ConduitError(
      "integrity",
      `conduit: this computer has a different build of runtime ${lock.runtime} than conduit/runtime.lock pins for ${platform()}: open the project in Intent Workspace and press Update on its Intents page (or run \`conduit setup\`), then start again`,
    );
  }
  throw new ConduitError(
    "no_runtime",
    `conduit: runtime ${lock.runtime ?? "?"} for ${platform()} not found (looked in conduit/bin/ and the machine cache): open Intent Workspace once on this computer (it puts the runtime there), or set CONDUIT_RUNTIME to its path`,
  );
}

/** Start a client (Client.start). */
export const start = (opts?: Options): Promise<Client> => Client.start(opts);
